"use strict";

const wonderTrails=[
  ["Keeping the land dry",["899","818","867","739"]],
  ["Building a new way of life",["1349","1555","965","1441"]],
  ["Watching the horizon",["1631","759","1314","1683"]]
];
const wonderClues={
  "899":"Look for the straight lines of fields laid out on a former lake bed.",
  "818":"Follow the water through the network of windmills that drained the polders.",
  "867":"At Lemmer, steam took on the job of moving water out of Friesland.",
  "739":"Trace the outline of an island now surrounded by farmland.",
  "1349":"Follow the arcs of the canals around Amsterdam’s old centre.",
  "1555":"Look for the planned farm settlements of the Colonies of Benevolence.",
  "965":"In Utrecht, a single house puts the geometric ideas of De Stijl into practice.",
  "1441":"At Rotterdam’s Van Nelle factory, broad windows let daylight reach the production floors.",
  "1631":"Follow the Rhine along what was once the northern frontier of the Roman Empire here.",
  "759":"Trace a defence line designed to hold off armies by flooding low ground.",
  "1314":"Look seaward for tidal flats that appear and disappear with the tide.",
  "1683":"In Franeker, the planets travel across the ceiling of a living room."
};
const finds={
  "Súdwest-Fryslân":[10000,"Animal disc brooch","Middle Ages","PAN identifies an early medieval animal disc brooch."],
  "Noardeast-Fryslân":[20000,"Cross-motif disc brooch","Middle Ages","The cross motif belongs to an early medieval group of disc brooches."],
  Goes:[45000,"Belt loop","Middle Ages","PAN places this strap loop in a late medieval group."],
  Zaltbommel:[15000,"Glass bracelet","Iron Age","PAN classifies it as a late Iron Age La Tène bracelet."],
  "Schouwen-Duiveland":[70000,"Shoe buckle","Modern period","PAN places this anchor-plate shoe buckle in its Middle Modern Period."],
  "Land van Cuijk":[120000,"Domed button","Modern period","PAN dates this button type to the early through middle modern period."],
  Beesel:[30000,"Glass bracelet fragment","Iron Age","PAN dates this glass La Tène bracelet fragment to 170–16 BCE."],
  Culemborg:[90000,"Aucissa brooch","Roman period","PAN identifies an Aucissa brooch, a type spanning the early to middle Roman period."],
  "De Bilt":[60000,"Lichte groot coin","Middle Ages","This lichte groot was struck under Jan van Arkel. PAN dates the coin to 1351–1355."]
};
const journalKey="nederland-civ.wonders.v1";
const findsKey="nederland-civ.found-quizzes.v1";
let foundFinds=new Map(), renderedFindCount=-1;
let discovered=new Set(),activeWonders=[],journalVersion="",findTown="",wonderVersion="";
const wonderPaths=new WeakMap();
function discoveryButton(label,action){
  const button=document.createElement("button");
  button.type="button";button.textContent=label;button.onclick=action;return button;
}
const wonderPhotos={
  "899":["An inlet sluice beside the Volgerweg in Beemster", "A. J. van der Wal / Rijksdienst voor het Cultureel Erfgoed", "https://commons.wikimedia.org/wiki/File:Inlaatsluis_nabij_Volgerweg_20_-_Beemster_-_20335090_-_RCE.jpg", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0", 596, 600],
  "818":["Windmills along the water at Kinderdijk", "Willard84", "https://commons.wikimedia.org/wiki/File:KinderdijkWindmills.jpg", "CC BY 3.0", "https://creativecommons.org/licenses/by/3.0", 602, 600],
  "867":["The Wouda pumping station and its inlet channel, seen from above", "Unknown photographer", "https://commons.wikimedia.org/wiki/File:Woudagemaal.jpg", "CC0", "https://creativecommons.org/publicdomain/zero/1.0/deed.en", 450, 300],
  "739":["The former island of Schokland surrounded by fields", "Jan Willem Schoonhoven", "https://commons.wikimedia.org/wiki/File:Schokland_luchtfoto.jpg", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0", 800, 534],
  "1349":["Canal houses along the Herengracht in Amsterdam", "Владимир Шеляпин", "https://commons.wikimedia.org/wiki/File:Herengracht_2010.JPG", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0", 800, 600],
  "1555":["Colony cottage number 71 in Frederiksoord", "Baykedevries", "https://commons.wikimedia.org/wiki/File:Kolonie_huisje_nummer_71_Frederiksoord.JPG", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0", 800, 600],
  "965":["The projecting balconies of the Rietveld Schröder House in Utrecht", "Hay Kranen / Husky", "https://commons.wikimedia.org/wiki/File:Rietveld_Schr%C3%B6derhuis_HayKranen-20.JPG", "CC BY 3.0", "https://creativecommons.org/licenses/by/3.0", 800, 533],
  "1441":["The glass-fronted Van Nelle factory in Rotterdam", "F.Eveleens", "https://commons.wikimedia.org/wiki/File:Rotterdam_van_nelle_fabriek.jpg", "CC BY 3.0", "https://creativecommons.org/licenses/by/3.0", 800, 513],
  "1631":["A reconstructed Roman watchtower near the site of Fectio", "Niels Bosboom", "https://commons.wikimedia.org/wiki/File:Romeinse_wachttoren_fort_vechten_netherlands.jpg", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0", 400, 600],
  "759":["The brick stronghold at Fort bij Vechten, seen across the moat", "HenkvD", "https://commons.wikimedia.org/wiki/File:Reduit_Fort_bij_Vechten_(2).JPG", "CC BY-SA 3.0 nl", "https://creativecommons.org/licenses/by-sa/3.0/nl/deed.en", 800, 600],
  "1314":["Walkers crossing the Wadden Sea mudflats near Pieterburen", "Attributed to Michielvd", "https://commons.wikimedia.org/wiki/File:Wadlopen_bij_Pieterburen_02a.jpg", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0", 800, 512],
  "1683":["The mechanical solar system on the ceiling of the Eisinga Planetarium", "Erik Zachte", "https://commons.wikimedia.org/wiki/File:Planetarium_Eise_Eisinga_in_Franeker.jpg", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0", 800, 600]
};
function wonderPhoto(id){
  const [caption,credit,source,license,terms,width,height]=wonderPhotos[id];
  const figure=document.createElement("figure"),image=document.createElement("img");
  figure.className="wonderPhoto";
  image.src="data/topo/wonder-photos/"+id+".webp";
  image.width=width;image.height=height;image.alt=caption;image.loading="lazy";image.decoding="async";
  const legend=document.createElement("figcaption"),byline=document.createElement("small");
  const sourceLink=document.createElement("a"),licenseLink=document.createElement("a");
  sourceLink.textContent=credit;sourceLink.href=source;
  licenseLink.textContent=license;licenseLink.href=terms;
  for(const link of [sourceLink,licenseLink]){link.target="_blank";link.rel="noopener";}
  byline.append(sourceLink," · ",licenseLink," · resized");
  legend.append(caption,byline);figure.append(image,legend);
  return figure;
}
function visitWonder(site){choose(...site.point,null,true);}
function updateDiscoveries(){
  const data=asset("data/topo/wonders.json");
  const visible=selection && !$("inspector").hidden && !$("inspector").classList.contains("finding");
  const city=visible && settlementByPlace.get(selection.place);
  const local=visible && !selection.windStation && !selection.province && !selection.train;
  const ids=data && local ? (city?data.cities[city.boardKey]:data.cells[hexIndex(selection.x,selection.y).join(",")]) || [] : [];
  activeWonders=ids.map(id=>data.sites[id]);
  let changed=false;
  for(const id of ids)if(!discovered.has(id)){discovered.add(id);changed=true;}
  if(changed)try{localStorage.setItem(journalKey,JSON.stringify([...discovered]));}catch{}
  const version=ids.join(",");
  if(version!==wonderVersion){
    wonderVersion=version;
    $("wonderDetails").replaceChildren();
    for(const id of ids){
      const site=data.sites[id],p=document.createElement("p"),a=document.createElement("a");
      a.href=site.url;a.target="_blank";a.rel="noopener";a.textContent=site.name+" ↗";p.append(a);
      $("wonderDetails").append(p,wonderPhoto(id));
      const clue=document.createElement("p");clue.textContent=wonderClues[id];$("wonderDetails").append(clue);
      const trail=wonderTrails.find(([,stops])=>stops.includes(id));
      if(trail){
        const [name,stops]=trail,index=stops.indexOf(id);
        const next=[...stops.slice(index+1),...stops.slice(0,index)].find(key=>!discovered.has(key));
        const progress=document.createElement("small");
        progress.textContent=name+" · "+stops.filter(key=>discovered.has(key)).length+"/"+stops.length+" visited";
        $("wonderDetails").append(progress);
        if(next){
          const label=id==="899" && next==="818"?"Follow the waterworks to Kinderdijk":"Continue to "+data.sites[next].name;
          $("wonderDetails").append(discoveryButton(label,()=>visitWonder(data.sites[next])));
        }
      }
    }
  }
  $("wonderCard").hidden=!ids.length;
  if(data){
    const sites=Object.entries(data.sites);
    const count=sites.filter(([id])=>discovered.has(id)).length;
    const signature=count+"/"+sites.length;
    if(journalVersion!==signature){
      journalVersion=signature;$("wonderJournal").hidden=count===0;$("journalTitle").textContent="Wonder journal · "+signature;
      $("journalSites").replaceChildren(...wonderTrails.filter(([,stops])=>stops.some(id=>discovered.has(id))).map(([title,stops])=>{
        const group=document.createElement("section"),heading=document.createElement("h4"),actions=document.createElement("div");
        heading.textContent=title+" · "+stops.filter(id=>discovered.has(id)).length+"/"+stops.length;
        actions.className="cityActions";
        for(const id of stops.filter(id=>discovered.has(id))){
          const site=data.sites[id];
          actions.append(discoveryButton(site.name,()=>visitWonder(site)));
        }
        group.append(heading,actions);return group;
      }));
    }
  }
  updateFind(city);
  if(renderedFindCount!==foundFinds.size && settlementByPlace.size){
    const cities=[...settlementByPlace.values()];
    const buttons=[];
    for(const [municipality,key] of foundFinds){
      const firstVisit=cities.find(c=>c.boardKey===key && c.municipality===municipality);
      if(firstVisit)buttons.push(discoveryButton(municipality,()=>visitPlace(firstVisit.p)));
    }
    $("foundFinds").replaceChildren(...buttons);$("findJournal").hidden=!buttons.length;
    renderedFindCount=foundFinds.size;
  }
}
function drawWonderFootprints(){
  if(!activeWonders.length)return;
  ctx.save();ctx.translate(...point(0,0));ctx.scale(scale,-scale);
  ctx.strokeStyle="#9f6523";ctx.fillStyle="rgba(236,177,71,.28)";ctx.lineWidth=2/scale;
  for(const site of activeWonders){
    let path=wonderPaths.get(site);
    if(!path){
      path=new Path2D();
      for(const ring of site.rings){
        ring.forEach(([x,y],i)=>i?path.lineTo(x,y):path.moveTo(x,y));path.closePath();
      }
      wonderPaths.set(site,path);
    }
    ctx.fill(path,"evenodd");ctx.stroke(path);
  }
  ctx.restore();
}
function updateFind(city){
  const municipality=city?.municipality;
  const town=Object.hasOwn(finds,municipality)?municipality:"";
  if(findTown===town)return;
  findTown=town;$("findCard").hidden=!town;
  if(!town)return;
  if(!foundFinds.has(town)){
    foundFinds.set(town,city.boardKey);
    try{localStorage.setItem(findsKey,JSON.stringify([...foundFinds]));}catch{}
  }
  const [id,name,period,description]=finds[town];
  $("findName").textContent=name+" · "+period;
  $("findDetails").textContent=town+" municipality. "+description;
  $("findSource").href="https://www.portable-antiquities.nl/pan/#/object/public/"+id;
}
function initDiscoveries(){
  try{const saved=JSON.parse(localStorage.getItem(journalKey));if(Array.isArray(saved))discovered=new Set(saved);}catch{}
  try{const saved=JSON.parse(localStorage.getItem(findsKey));if(Array.isArray(saved))foundFinds=new Map(saved.filter(row=>Array.isArray(row) && Object.hasOwn(finds,row[0]) && typeof row[1]==="string"));}catch{}
}
