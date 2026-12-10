"use strict";
const $ = id => document.getElementById(id);
const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");
const bounds = [0,300000,285000,625000];
const coast = [55000,426000,98000,464000];
const tileSize = 20000;
const hexRadius = 2000 / Math.sqrt(3);
const regionalScale = .009;
const national = [
  ["Almere",147654,490550,"Flevoland","The city spreads across reclaimed polder land east of Amsterdam."],
  ["Breda",111220,399238,"North Brabant","Waterways trace the outline of the old centre in western Brabant."],
  ["Tilburg",131297,398258,"North Brabant","The railway runs through the city centre, between Breda and Eindhoven."],
  ["Nijmegen",185741,427453,"River city","The city rises on the south bank of the Waal, opposite the floodplain at Lent."],
  ["Enschede",256852,471350,"Twente","In the eastern Netherlands, Enschede sits close to the German border."],
  ["Apeldoorn",195088,469355,"Veluwe","Forest gives way to city blocks on the eastern flank of the Veluwe."],
  ["Amsterdam",121348,487348,"Dam Square","The Dam marks the old crossing of the Amstel, with the canal belt wrapping around the city centre."],
  ["Texel",113285,567819,"Wadden island","At De Koog, the village meets a strip of dunes that shelters it from the North Sea."],
  ["Afsluitdijk",142747,558954,"Lake and sea","At Breezanddijk, the Wadden Sea lies on one side of the dike and the IJsselmeer on the other."],
  ["Groningen",233848,581953,"Grote Markt","The Martinitoren rises beside the Grote Markt in the old city centre."],
  ["Maastricht",176747,317777,"River crossing","The Sint Servaasbrug crosses the Maas between the old city and Wyck."],
  ["Middelburg",31693,391419,"Walcheren","The town hall looks across the Markt, inland from Zeeland’s branching estuaries."],
  ["Utrecht",136798,455862,"Domplein","Domplein occupies the gap between the Dom Tower and the cathedral choir."],
  ["Zwolle",202871,502959,"Grote Markt","The Grote Markt sits inside the star-shaped ring of water around the old city."],
  ["Eindhoven",161460,382901,"Stadhuisplein","The river Dommel runs past the civic centre on its way north through the city."],
  ["Leeuwarden",181955,579635,"Oldehove","A leaning brick tower stands at the edge of Leeuwarden’s old centre."],
  ["Arnhem",190906,443421,"Riverside city","The Markt lies a short walk from the quays of the Nederrijn."]
];
const coastal = [
  ["Hoek van Holland",68420,444039,"River mouth","The Nieuwe Waterweg meets the North Sea here. Follow the shipping channel east to trace the route into Rotterdam."],
  ["Maasvlakte",61229,441721,"Port district","Land reclaimed from the North Sea makes room for deep harbour basins. Trace their angular edges against the open coastline."],
  ["Maeslantkering",70920,441548,"Storm surge barrier","Two movable gates guard the entrance to the delta."],
  ["Westland",77490,446990,"Horticulture","Outside Honselersdijk, glasshouses form dense blocks divided by roads and narrow waterways."],
  ["Europoort",68252,438367,"Port district","Long docks cut into the industrial strip south of the Nieuwe Waterweg."],
  ["Maassluis",76770,437558,"Riverside town","The old harbour meets the north bank of the shipping channel here."],
  ["Vlaardingen",83286,436125,"Riverside city","The Vlaardingse Vaart leads inland from the north side of the industrial waterfront."],
  ["Schiedam",87012,436852,"Riverside city","The Schie winds through the city towards the Nieuwe Maas."],
  ["Rotterdam",92539,437528,"Delta city","City Hall on Coolsingel sits among the dense blocks north of the Nieuwe Maas."],
  ["TU Delft campus",85373,446456,"University campus","The Aula on Mekelweg is on the university campus, southeast of the Markt."],
  ["Delft",84383,447516,"Market square","On the Markt, the tower of the Nieuwe Kerk faces the old town hall across the length of the square."],
  ["The Hague",81283,455273,"Hofvijver","From the Lange Vijverberg, look across the Hofvijver pond to the parliament buildings of the Binnenhof."],
  ["Westduinpark",76031,454902,"Coastal dunes","Here the street grid gives way to dune paths between the city and the North Sea beach."],
  ["Scheveningen",77982,457402,"Fishing harbour","At the fish auction on Visafslagweg, the quays connect the catch from the North Sea to buyers on land."]
];
const places = [...national,...coastal,...institutions];
const featuredWorks=new Map(coastal.filter(p=>["Maasvlakte","Europoort","Westland"].includes(p[0]))
  .map(p=>[hexIndex(p[1],p[2]).join(","),p[0]==="Westland"?2:1]));
const featuredCities=["Rotterdam","Delft"].map((name,i)=>{
  const centre=places.find(p=>p[0]===name);
  const site=places.find(p=>p[0]===(i===0?"Maasvlakte":"TU Delft campus"));
  return {centre,site,story:i===0?"The Nieuwe Maas runs south of Coolsingel and leads west to the deep-sea terminals at Maasvlakte.":"From the Markt, TU Delft’s campus lies just southeast of the historic centre."};
});
const boardSites=new Set([...featuredCities.map(p=>p.site),...institutions]);
const stationFile="data/topo/stations.json";
const trainClock=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Amsterdam",hour:"2-digit",minute:"2-digit"});
function stationPlace(code,directory){
  if(!directory || !Object.hasOwn(directory,code))return null;
  const [name,x,y]=directory[code];
  return [name,x,y,"Railway station","Passenger railway station in the Netherlands.",code];
}
function visitPlace(p){
  $("place").value="";searchRevision++;choose(p[1],p[2],p,true);
}
const capitals=new Set(["'s-Gravenhage","'s-Hertogenbosch","Arnhem","Assen","Groningen","Haarlem",
  "Leeuwarden","Lelystad","Maastricht","Middelburg","Utrecht","Zwolle"]);
const settlements=[];
const settlementByPlace=new Map();
const populationBands=[100000,25000,5000,1000];
const labelBands=populationBands.map((_,i)=>({visible:i===0,alpha:i===0?1:0}));
const labelScales=[0,.00321,.00642,.01285];
let lastLabelFrame=0;

function updateLabelBands(now){
  const increment=reducedMotion.matches?1:Math.min(40,now-lastLabelFrame)/180;
  lastLabelFrame=now;
  for(let i=1;i<labelBands.length;i++){
    const band=labelBands[i],ratio=scale/labelScales[i];
    if(ratio>1.02)band.visible=true;
    if(ratio<.98)band.visible=false;
    const target=Number(band.visible);
    band.alpha+=Math.sign(target-band.alpha)*Math.min(Math.abs(target-band.alpha),increment);
    if(band.alpha!==target)redraw();
  }
}
const fmt = new Intl.NumberFormat("en-GB");
const mapCenter=[142500,462500];
let center=[...mapCenter],zoom=1,scale=1,width=1,height=1;
let selection=null,labelHits=[],provinceLabelHits=[],frame=0,lastPanel="",lastLegend="";
const cache=new Map(), failures=new Map();
let needed=new Map(),activeLoads=0;
function redraw(){if(!frame)frame=requestAnimationFrame(draw);}
async function json(url){
  const res=await fetch(url);
  if(!res.ok)throw Error(`Could not load ${url} (${res.status})`);
  if(url.endsWith(".gz") && !res.headers.get("Content-Encoding")){
    return new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).json();
  }
  return res.json();
}
function indexFeature(f){
  const path=new Path2D();
  const polys=f.geometry.type==="Polygon"?[f.geometry.coordinates]:f.geometry.coordinates;
  for(const poly of polys)for(const ring of poly){
    ring.forEach(([x,y],i)=>{if(i)path.lineTo(x,y);else path.moveTo(x,y);});
    path.closePath();
  }
  return {path,p:f.properties};
}
let provincePromise;
function provinceIndex(){
  if(!provincePromise)provincePromise=json("data/provinces.json?v=fitted-lettering").then(data=>data.map(([name,seat,rings,figures,layout])=>{
    const path=new Path2D(),extent=[Infinity,Infinity,-Infinity,-Infinity];
    for(const ring of rings){
      ring.forEach(([x,y],i)=>{
        if(i)path.lineTo(x,y);else path.moveTo(x,y);
        extent[0]=Math.min(extent[0],x);extent[1]=Math.min(extent[1],y);
        extent[2]=Math.max(extent[2],x);extent[3]=Math.max(extent[3],y);
      });
      path.closePath();
    }
    return {name,seat,path,figures,extent,layout};
  })).catch(error=>{provincePromise=null;throw error;});
  return provincePromise;
}
async function load(url){
  if(url==="data/towns.json")return townIndex();
  if(url==="data/district-grid.json")return buildDistrictGrid(...await Promise.all([json(url),json("data/landscapes.json"),json("data/marine-cells.json")]));
  if(url==="data/provinces.json")return provinceIndex();
  if(url==="data/rivers.json"){
    const {banks,lines}=await json(url);
    const water=new Path2D(),channels=new Path2D();
    function trace(path,points){
      points.forEach(([x,y],i)=>i?path.lineTo(x,y):path.moveTo(x,y));
    }
    for(const polygon of banks)for(const ring of polygon){trace(water,ring);water.closePath();}
    for(const line of lines)trace(channels,line);
    return {water,channels};
  }
  if(/\.(webp|png)$/.test(url)){
    const img=new Image();img.src=url;await img.decode();return img;
  }
  if(url==="data/topo/country-context.json"){
    const value=await json(url+"?v=portrait-germany-east");
    const path=new Path2D();
    for(const line of value.borders){
      line.forEach(([x,y],i)=>i?path.lineTo(x,y):path.moveTo(x,y));
    }
    ctx.save();ctx.font="bold 100px Georgia";ctx.textAlign="center";ctx.textBaseline="alphabetic";
    const labels=value.labels.map(([name,layouts])=>{
      const word=name.toUpperCase(),metrics=ctx.measureText(word);
      return {word,layouts,inkWidth:metrics.actualBoundingBoxLeft+metrics.actualBoundingBoxRight,
        inkHeight:metrics.actualBoundingBoxAscent+metrics.actualBoundingBoxDescent,
        baseline:(metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)/2,
        offset:(metrics.actualBoundingBoxLeft-metrics.actualBoundingBoxRight)/2};
    });
    ctx.restore();
    return {path,labels,aspects:value.aspects};
  }
  const value=await json(url);
  if(url==="data/topo/railways.json"){
    const path=new Path2D();
    for(const line of value){
      line.forEach(([x,y],i)=>i?path.lineTo(x,y):path.moveTo(x,y));
    }
    return path;
  }
  if(value.type==="FeatureCollection")return value.features.map(indexFeature);
  if(url==="data/cbs/index.json" || url==="data/roads/index.json")return new Set(value);
  if(url.startsWith("data/roads/")){
    const unit=url.includes("/overview.json")?100:1;
    return value.map(lines=>{
      const path=new Path2D();
      for(const line of lines){
        line.forEach(([x,y],i)=>{if(i)path.lineTo(x*unit,y*unit);else path.moveTo(x*unit,y*unit);});
      }
      return path;
    });
  }
  if(url==="data/use/manifest.json")value.available=new Set(value.tiles);
  return value;
}
// Only queue assets used by the current view. An asynchronous completion redraws
// the current selection, so dragging away never applies a stale tile to the map.
function asset(url){
  needed.set(url,true);
  const entry=cache.get(url);
  if(entry)entry.used=performance.now();
  return entry?.data;
}
function pump(){
  for(const url of needed.keys()){
    if(activeLoads>=6)break;
    if(cache.has(url) || (failures.get(url)||0)>Date.now()-15000)continue;
    const entry={used:performance.now()};
    cache.set(url,entry);activeLoads++;
    load(url).then(data=>{entry.data=data;failures.delete(url);}).catch(error=>{
      failures.set(url,Date.now());cache.delete(url);console.warn(error);
    }).finally(()=>{activeLoads--;redraw();});
  }
  // Release off-screen decoded rasters, which are much larger than their files.
  const unused=[...cache].filter(([url,e])=>e.data && !needed.has(url)).sort((a,b)=>a[1].used-b[1].used);
  let cost=0;
  for(const [,e] of cache)cost+=e.data instanceof Image?e.data.naturalWidth*e.data.naturalHeight*4:0;
  for(const [url,e] of unused){
    if(cache.size<=55 && cost<85e6)break;
    cache.delete(url);
    if(e.data instanceof Image)cost-=e.data.naturalWidth*e.data.naturalHeight*4;
  }
}
function contains(b,x,y){return x>=b[0]&&y>=b[1]&&x<b[2]&&y<b[3];}
function clip(a,b){return [Math.max(a[0],b[0]),Math.max(a[1],b[1]),Math.min(a[2],b[2]),Math.min(a[3],b[3])];}
function tileKey(x,y){return Math.floor(x/tileSize)+"-"+Math.floor((y-300000)/tileSize);}
const point=(x,y)=>[(x-center[0])*scale+width/2,(center[1]-y)*scale+height/2];
const world=(x,y)=>[(x-width/2)/scale+center[0],center[1]-(y-height/2)/scale];
function eachTile(view,visit){
  for(let col=Math.floor(view[0]/tileSize);col<=Math.floor((view[2]-.001)/tileSize);col++)
    for(let row=Math.floor((view[1]-300000)/tileSize);row<=Math.floor((view[3]-300000-.001)/tileSize);row++){
      const left=col*tileSize,low=300000+row*tileSize;
      visit(col+"-"+row,[left,low,left+tileSize,low+tileSize]);
    }
}
function hexCenter(col,row){return [55000+1.5*hexRadius*col,426000+2000*(row+((col%2+2)%2)/2)];}
function hexIndex(x,y){
  const column=Math.round((x-55000)/(1.5*hexRadius));let best,dist=Infinity;
  for(let col=column-1;col<=column+1;col++){
    const row=Math.round((y-426000)/2000-((col%2+2)%2)/2);
    const [cx,cy]=hexCenter(col,row),d=Math.hypot(cx-x,cy-y);
    if(d<dist){dist=d;best=[col,row];}
  }
  return best;
}
function hex(col,row){
  const [x,y]=point(...hexCenter(col,row)),r=hexRadius*scale;
  ctx.beginPath();
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3,px=x+Math.cos(a)*r,py=y+Math.sin(a)*r;
    if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
  }
  ctx.closePath();
}
const hitCtx=document.createElement("canvas").getContext("2d");
function hit(features,x,y){return features?.find(f=>hitCtx.isPointInPath(f.path,x,y,"evenodd"));}
function raster(url,b){
  const img=asset(url);
  if(!img)return;
  const [x,y]=point(b[0],b[3]);
  ctx.drawImage(img,x,y,(b[2]-b[0])*scale,(b[3]-b[1])*scale);
}
let trainFixes=[],trainHits=[],trainTimer,trainRequest;
function syncTrains(){
  clearTimeout(trainTimer);
  trainRequest?.abort();
  trainRequest=null;trainFixes=[];trainHits=[];
  $("trains").disabled=!$("rail").checked;
  if($("trains").disabled)$("trains").checked=false;
  if(!$("trains").checked && selection?.train){
    selection=null;lastPanel="";showDistrictGuide();togglePanel("inspector",false);
  }
  $("trainStatus").hidden=!$("trains").checked;
  if($("trains").checked && !document.hidden){
    $("trainStatus").textContent="Waiting for NS positions…";
    pollTrains();
  }
  redraw();
}
async function pollTrains(){
  const request=new AbortController();
  trainRequest=request;
  const timeout=setTimeout(()=>request.abort(),8000);
  try{
    const options={cache:"no-store",signal:request.signal};
    // The production proxy can cache a missing file even on a no-store request.
    const tick=Math.floor(Date.now()/5000);
    let response=await fetch("live/trains.json?t="+tick,options);
    if(response.status===404)response=await fetch("live/trains-previous.json?t="+tick,options);
    if(!response.ok)throw Error("Train feed unavailable");
    const data=await response.json(),now=Date.now()/1000;
    if(trainRequest!==request)return;
    if(!Number.isFinite(data.asOf) || Math.abs(now-data.asOf)>120)throw Error("Old snapshot");
    trainFixes=data.trains.filter(([,x,y,stamp])=>[x,y,stamp].every(Number.isFinite) &&
      stamp>now-120 && stamp<=now+5);
    const latest=trainFixes.reduce((t,fix)=>Math.max(t,fix[3]),0);
    $("trainStatus").textContent=latest?trainFixes.length+" NS trains · latest GPS fix "+
      new Date(latest*1000).toLocaleTimeString():"Waiting for fresh NS GPS positions…";
  }catch{
    if(trainRequest!==request)return;
    trainFixes=[];$("trainStatus").textContent="Live positions unavailable · retrying…";
  }finally{
    clearTimeout(timeout);
    if(trainRequest===request){
      trainRequest=null;redraw();trainTimer=setTimeout(pollTrains,5000);
    }
  }
}
function drawTrains(view){
  trainHits=[];
  if(!$("trains").checked || !$("rail").checked || !cache.get("data/topo/railways.json")?.data)return;
  const now=Date.now()/1000;
  const size=.68+.45*smoothFraction((hexRadius*scale-3)/12);
  const selected=selection?.train && trainFixes.find(f=>f[0]===selection.train && f[3]>now-120);
  const trail=selected?.[7] || [];
  ctx.save();ctx.lineWidth=3;ctx.lineCap="round";ctx.strokeStyle="#b46914";
  for(let i=1;i<trail.length;i++){
    const [x,y,stamp]=trail[i],previous=trail[i-1];
    if(previous[2]<=now-120)continue;
    ctx.globalAlpha=Math.min(.85,Math.max(0,1-(now-stamp)/120));
    ctx.beginPath();ctx.moveTo(...point(previous[0],previous[1]));ctx.lineTo(...point(x,y));ctx.stroke();
  }
  ctx.restore();
  for(const [number,x,y,stamp,heading] of trainFixes){
    if(stamp<=now-120 || !contains(view,x,y))continue;
    const [px,py]=point(x,y);
    trainHits.push({number,px,py,stamp});
    ctx.save();ctx.translate(px,py);
    if(selection?.train===number){
      ctx.beginPath();ctx.arc(0,0,9*size,0,Math.PI*2);ctx.strokeStyle="#fff6da";ctx.lineWidth=3;ctx.stroke();
      ctx.strokeStyle="#263d50";ctx.lineWidth=1;ctx.stroke();
    }
    if(!Number.isFinite(heading)){
      ctx.beginPath();ctx.arc(0,0,4*size,0,2*Math.PI);ctx.fillStyle="#ffcc47";ctx.fill();
      ctx.strokeStyle="#263d50";ctx.stroke();ctx.restore();continue;
    }
    ctx.rotate(heading*Math.PI/180);ctx.scale(size,size);
    ctx.fillStyle="#ffcc47";ctx.strokeStyle="#263d50";ctx.lineWidth=1.5;
    ctx.beginPath();ctx.roundRect(-3,-6,6,12,[3,3,1,1]);ctx.fill();ctx.stroke();
    ctx.fillStyle="#263d50";ctx.fillRect(-1.9,-3.6,3.8,2.1);ctx.restore();
  }
}
$("trains").onchange=syncTrains;
document.addEventListener("visibilitychange",syncTrains);

function drawRailways(){
  if(!$("rail").checked)return;
  const path=asset("data/topo/railways.json");
  if(!path)return;
  const detail=smoothFraction((hexRadius*scale-4)/8);
  ctx.save();ctx.translate(...point(0,0));ctx.scale(scale,-scale);
  ctx.lineJoin="round";ctx.lineWidth=(1.15+1.4*detail)/scale;
  ctx.strokeStyle="#484756";ctx.stroke(path);
  if(detail>0){
    ctx.globalAlpha=detail;ctx.lineWidth=1.1/scale;ctx.setLineDash([4/scale,4/scale]);
    ctx.strokeStyle="#fff6da";ctx.stroke(path);
  }
  ctx.restore();
}
function drawRoads(view){
  if(!$("roads").checked)return;
  const regional=scale>=regionalScale;
  const paths=[];
  if(regional){
    const tiles=asset("data/roads/index.json");
    eachTile(view,key=>{
      if(tiles?.has(key)){
        const pair=asset("data/roads/"+key+".json");
        if(pair)paths.push(pair);
      }
    });
  }else{
    const url="data/roads/overview.json"+(typeof DecompressionStream==="function"?".gz":"");
    const pair=asset(url);
    if(pair)paths.push(pair);
  }
  ctx.save();
  ctx.translate(...point(0,0));ctx.scale(scale,-scale);
  ctx.lineJoin="round";ctx.lineCap="round";
  function stroke(index,colour,width){
    ctx.strokeStyle=colour;ctx.lineWidth=width/scale;
    for(const pair of paths)ctx.stroke(pair[index]);
  }
  if(regional)stroke(0,"#a1865f",1.15);
  stroke(1,"#fff1c8",regional?2.9:1.9);
  stroke(1,"#ae6437",regional?1.65:1);
  ctx.restore();
}
// Short sector names fit on the selected ribbon. The record carries the full CBS title.
const sectorCaps={
  "301000":["Farming","#496536"],"305700":["Mining","#625145"],
  "307500":["Manufacturing","#754b32"],"346600":["Energy","#685623"],
  "348000":["Water & waste","#32646b"],"350000":["Construction","#76513d"],
  "354200":["Trade","#695925"],"383100":["Logistics","#30596b"],
  "389100":["Hospitality","#70475b"],"391600":["Information","#35587b"],
  "396300":["Finance","#615522"],"402000":["Real estate","#6c523e"],
  "403300":["Professional","#465879"],"410200":["Business support","#485967"],
  "417400":["Government","#395b4c"],"419000":["Education","#464477"],
  "422400":["Health & care","#783f49"],"428100":["Arts & leisure","#654571"],
  "435500":["Services","#525c55"]
};
// Sector symbols use a 12-unit grid so the same strokes read at banner size.
const sectorSymbols=Object.fromEntries(Object.entries({
  "301000":"M-4 5L4 -4 M-2 2Q-6 -3 -4 -5Q0 -4 -2 2 M0 0Q0 -4 5 -4Q5 0 0 0",
  "305700":"M-4 5L3 -3 M-4 -4Q1 -6 5 0",
  "307500":"M-5 5V0L-1 -3V0L3 -3V0H5V5Z",
  "346600":"M1 -5L-4 1H0L-1 5L5 -2H1Z",
  "348000":"M0 -5Q-8 4 0 5Q8 4 0 -5Z",
  "350000":"M-4 5L3 -2 M-1 -4L1 -6L5 -2L3 0Z",
  "354200":"M-5 -3H5L4 0H-4Z M-4 0V5H4V0",
  "383100":"M0 -3V5 M-5 0Q-5 4 0 5Q5 4 5 0 M-2 -1H2 M0 -5A1 1 0 1 1 -.01 -5",
  "389100":"M-4 -5V0Q-2 2 0 0V-5 M-2 -5V5 M4 -5V5",
  "391600":"M-4 -4H4V2H-1L-4 5Z",
  "396300":"M-5 -2L0 -5L5 -2Z M-3 0V3 M0 0V3 M3 0V3 M-5 5H5",
  "402000":"M-5 0L0 -5L5 0 M-3 -1V5H3V-1",
  "403300":"M-3 -5H2L4 -3V5H-3Z M-1 -1H2 M-1 2H2",
  "410200":"M-5 -2H5V5H-5Z M-2 -2V-4H2V-2 M-5 1H5",
  "417400":"M-4 5H4 M0 5V-5L5 -3L0 -1",
  "419000":"M-5 -2L0 -5L5 -2L0 1Z M-3 0V2Q0 5 3 2V0 M5 -2V2",
  "422400":"M-1.5 -5H1.5V-1.5H5V1.5H1.5V5H-1.5V1.5H-5V-1.5H-1.5Z",
  "428100":"M-3 3V-3L4 -5V2 M-3 3Q-7 2 -5 5Q-3 6 -3 3 M4 2Q0 1 2 4Q4 5 4 2",
  "435500":"M-5 2Q-2 -1 0 1L4 -1 M-5 3L-2 5L5 2"
}).map(([code,path])=>[code,new Path2D(path)]));
function featuredSector(city,data){
  if(city.p===featuredCities[0].centre)return "383100";
  if(city.p===featuredCities[1].centre)return "419000";
  return data?.municipalities[city.municipality]?.best;
}
const bannerPopulation=new Intl.NumberFormat("en-GB",{notation:"compact",maximumFractionDigits:1});
function provinceOpacity(){
  return 1-smoothFraction((zoom-1.5)/2);
}
function drawCountryBorders(context){
  ctx.save();ctx.translate(...point(0,0));ctx.scale(scale,-scale);
  ctx.lineJoin="round";ctx.lineCap="round";
  ctx.strokeStyle="#d6d2b4";ctx.lineWidth=2.6/scale;ctx.stroke(context.path);
  ctx.strokeStyle="#616957";ctx.lineWidth=1.1/scale;ctx.stroke(context.path);
  ctx.restore();
}
function drawCountryNames(context){
  if(!$("labels").checked)return;
  ctx.save();
  const ratio=width/height,base=Math.min(width/285000,height/325000);
  // Pick a fitted viewport contained in this one, keeping the anchor fixed on pan and zoom.
  let index=ratio<285/325?context.aspects.findIndex(r=>r>=ratio):context.aspects.findLastIndex(r=>r<=ratio);
  index=Math.max(0,index);
  ctx.font="bold 100px Georgia";ctx.textAlign="center";ctx.textBaseline="alphabetic";
  ctx.fillStyle="#3b493d";ctx.strokeStyle="#e1e1cc";ctx.lineJoin="round";
  for(const label of context.labels){
    const layout=label.layouts[index];
    if(!layout)continue;
    const [rx,ry,angle,boxWidth,boxHeight]=layout;
    const [x,y]=point(rx,ry);
    const fit=Math.min(boxWidth/label.inkWidth,boxHeight/label.inkHeight);
    // Small countries gain legibility as their available land grows on zoom.
    const size=Math.min(fit*scale,Math.max(fit*base,.26));
    const reach=.5*Math.hypot(label.inkWidth,label.inkHeight)*size+2;
    if(size<.09 || x < -reach || x > width+reach || y < -reach || y > height+reach)continue;
    ctx.save();ctx.translate(x,y);ctx.rotate(angle*Math.PI/180);ctx.scale(size,size);
    ctx.lineWidth=Math.min(3,size*7)/size;
    ctx.strokeText(label.word,label.offset,label.baseline);ctx.fillText(label.word,label.offset,label.baseline);
    ctx.restore();
  }
  ctx.restore();
}
function drawProvinceBorders(provinces,opacity){
  ctx.save();ctx.translate(...point(0,0));ctx.scale(scale,-scale);
  const tones=["#be9266","#81975b","#8d89a4","#b79645","#618d91","#b58166"];
  provinces.forEach((p,i)=>{
    ctx.globalAlpha=.13*opacity;ctx.fillStyle=tones[i%tones.length];ctx.fill(p.path,"evenodd");
  });
  ctx.strokeStyle="#635e45";ctx.globalAlpha=.48*opacity;ctx.lineWidth=.85/scale;
  for(const p of provinces)ctx.stroke(p.path);
  const selected=selection?.province;
  if(selected){
    ctx.globalAlpha=.15;ctx.fillStyle="#c68e37";ctx.fill(selected.path,"evenodd");
    ctx.globalAlpha=1;ctx.strokeStyle="#825527";ctx.lineWidth=2/scale;ctx.stroke(selected.path);
  }
  ctx.restore();
}
function drawProvinceNames(provinces,opacity,used){
  ctx.save();ctx.textBaseline="middle";ctx.textAlign="center";
  ctx.globalAlpha=.78*opacity;ctx.fillStyle="#445347";ctx.strokeStyle="#f1eed8";ctx.lineWidth=2.2;
  for(const province of provinces){
    const [rx,ry,degrees,span,rise]=province.layout;
    const [cx,cy]=point(rx,ry),angle=degrees*Math.PI/180,text=province.name.toUpperCase();
    ctx.font="bold 100px Georgia";
    const unitWidth=ctx.measureText(text).width/100;
    const size=Math.max(9,Math.min(province.name==="Zeeland"?15:28,span*scale/unitWidth,rise*scale));
    ctx.font="bold "+size+"px Georgia";
    const w=unitWidth*size,h=size;
    const boxW=Math.abs(Math.cos(angle))*w+Math.abs(Math.sin(angle))*h;
    const boxH=Math.abs(Math.sin(angle))*w+Math.abs(Math.cos(angle))*h;
    if(cx+boxW/2<0 || cx-boxW/2>width || cy+boxH/2<0 || cy-boxH/2>height)continue;
    ctx.save();ctx.translate(cx,cy);ctx.rotate(angle);
    ctx.strokeText(text,0,0);ctx.fillText(text,0,0);ctx.restore();
    // Protect the centre of the lettering while leaving room for city banners at its ends.
    const core=Math.min(w,26);
    used.push({x:cx-core/2,y:cy-5,w:core,h:10});
    provinceLabelHits.push({province,x:cx-boxW/2,y:cy-boxH/2,w:boxW,h:boxH,cx,cy,angle,halfW:w/2,halfH:h/2});
  }
  ctx.restore();
}
function drawMarkers(view,provinces,opacity){
  const landmarks=asset("data/city-board/landmarks.json");
  const show=$("labels").checked;
  const employment=asset("data/employment.json");
  updateLabelBands(performance.now());
  const selected=selection?.place;
  const points=[];
  if(selected && contains(view,selected[1],selected[2]))points.push({p:selected,alpha:1});
  for(const {p,band} of settlements){
    const alpha=labelBands[band].alpha;
    if(alpha>0 && p!==selected && contains(view,p[1],p[2]))points.push({p,alpha});
  }
  labelHits=[];provinceLabelHits=[];const used=[],fadingSites=[];
  if(show && opacity>0 && provinces)drawProvinceNames(provinces,opacity,used);
  const [west,north]=point(bounds[0],bounds[3]),[east,south]=point(bounds[2],bounds[1]);
  ctx.font=width<480?"bold 11px Georgia":"bold 13px Georgia";ctx.textBaseline="middle";
  const siteAlpha=smoothFraction((hexRadius*scale-7)/9);
  // Paint the selected and highest-priority centres last in crowded urban areas.
  for(let i=points.length-1;i>=0;i--){
    const {p,alpha}=points[i];
    const [x,y]=point(p[1],p[2]),chosen=p===selected;
    const city=settlementByPlace.get(p),style=city?.style;
    ctx.globalAlpha=alpha;
    if(style){
      const art=centreSize(style),glyph=centreLandmarks[landmarks?.[city.boardKey]];
      const width=centreStyles[style].width;
      drawCentre(style,x,y,art,city.population,glyph,(Math.round(p[1])+Math.round(p[2]))%4);
      labelHits.push({p,x,y,w:0,h:0,art,left:x-width*art,right:x+(width+1)*art,
        top:y-centreTop(city,glyph)*art,bottom:y+width*.82*art});
      continue;
    }
    if(boardSites.has(p))continue;
    ctx.beginPath();
    ctx.moveTo(x-5,y-4);ctx.lineTo(x-2,y-2);ctx.lineTo(x,y-6);ctx.lineTo(x+2,y-2);ctx.lineTo(x+5,y-4);
    ctx.lineTo(x+4,y+3);ctx.lineTo(x-4,y+3);ctx.closePath();
    ctx.fillStyle=chosen?"#a84c24":"#23483d";ctx.fill();ctx.strokeStyle="#fffbe7";ctx.lineWidth=1.5;ctx.stroke();
    labelHits.push({p,x,y,w:0,h:0});
  }
  if(siteAlpha || boardSites.has(selected)){
    const visibleSites=boardSites.has(selected)?[...boardSites].filter(p=>p!==selected).concat([selected]):boardSites;
    for(const site of visibleSites){
      if(!siteAlpha && site!==selected)continue;
      if(!contains(view,site[1],site[2]))continue;
      const [anchorX,anchorY]=point(site[1],site[2]),campus=site[3]==="University campus",hospital=site[3]==="Hospital";
      const size=Math.max(site===selected ? .8 : 0,Math.min(1.35,hexRadius*scale/28));
      const radius=8*size;
      let x=anchorX,y=anchorY;
      // Leave both the city centre and the institution tappable at regional zoom.
      const margin=radius+3;
      const centre=labelHits.find(h=>settlementByPlace.has(h.p) &&
        x>h.left-margin && x<h.right+margin && y>h.top-margin && y<h.bottom+margin);
      if(centre){
        const edges=[[centre.left-margin,y],[centre.right+margin,y],[x,centre.top-margin],[x,centre.bottom+margin]];
        [x,y]=edges.reduce((best,p)=>Math.hypot(p[0]-anchorX,p[1]-anchorY)<Math.hypot(best[0]-anchorX,best[1]-anchorY)?p:best);
      }
      ctx.save();ctx.globalAlpha=site===selected?1:siteAlpha;
      if(centre){ctx.beginPath();ctx.moveTo(anchorX,anchorY);ctx.lineTo(x,y);ctx.strokeStyle="#645f4b";ctx.lineWidth=1;ctx.stroke();}
      ctx.translate(x,y);ctx.scale(size,size);
      ctx.strokeStyle="#f8e6b7";ctx.lineWidth=2;ctx.fillStyle=campus?"#57466d":hospital?"#24675e":"#395968";
      ctx.beginPath();ctx.arc(0,0,8,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.strokeStyle="#fff1d2";ctx.fillStyle="#fff1d2";ctx.lineWidth=1.2;ctx.beginPath();
      if(hospital){
        ctx.fillRect(-1.6,-5,3.2,10);ctx.fillRect(-5,-1.6,10,3.2);
      }else if(campus){
        ctx.moveTo(-6,-1);ctx.lineTo(0,-4);ctx.lineTo(6,-1);ctx.lineTo(0,2);ctx.closePath();ctx.fill();
        ctx.beginPath();ctx.moveTo(-3,1);ctx.lineTo(-3,3);ctx.quadraticCurveTo(0,5,3,3);ctx.lineTo(3,1);
      }else{
        ctx.moveTo(-4,5);ctx.lineTo(-4,-4);ctx.lineTo(5,-4);ctx.lineTo(-4,1);ctx.moveTo(4,-4);ctx.lineTo(4,1);ctx.lineTo(2,2);
      }
      ctx.stroke();ctx.restore();
      const siteBox={x:x-radius,y:y-radius,w:2*radius,h:2*radius};
      if(siteAlpha>=.25 || site===selected)used.push(siteBox);
      else if($("wind").checked)fadingSites.push(siteBox);
      if(siteAlpha>=.25 || site===selected)labelHits.push({p:site,x,y,w:0,h:0,art:size,left:x-8*size,right:x+8*size,top:y-8*size,bottom:y+8*size});
    }
  }
  labelHits.reverse();
  for(const {p,alpha} of points){
    const chosen=p===selected;
    if(!show && !chosen)continue;
    ctx.globalAlpha=alpha*(settlementByPlace.has(selected) && !chosen ? .72 : 1);
    const [x,y]=point(p[1],p[2]),name=p[0];
    const settlement=settlementByPlace.get(p);
    const radius=hexRadius*scale;
    // Keep eligible miniatures interactive while their names wait for room.
    const threshold=[0,12,24,44][settlement?.band] || 0;
    const visibility=chosen || !threshold?1:smoothFraction((radius-threshold)/4);
    if(!visibility)continue;
    ctx.globalAlpha*=visibility;
    const population=settlement && (chosen || settlement.band===0)?bannerPopulation.format(settlement.population):"";
    const badgeWidth=population?Math.ceil(ctx.measureText(population).width)+8:0;
    const caption=name;
    const sectorCode=settlement && featuredSector(settlement,employment);
    const sector=sectorCaps[sectorCode];
    const symbol=sector && (population || (radius>=35 && settlement.population>=25000)) && sectorSymbols[sectorCode];
    const symbolWidth=symbol?16:0;
    let cap=sector && (chosen || (radius>=35 && settlement.population>=25000));
    const nameWidth=badgeWidth+ctx.measureText(caption).width+10+symbolWidth;
    let w=nameWidth+(cap?ctx.measureText(sector[0]).width+12:sector && !symbol?5:0);
    const style=settlement?.style;
    const lift=style?centreSize(style)*centreTop(settlement,centreLandmarks[landmarks?.[settlement.boardKey]]):0;
    function findSpot(){
      const centered=Math.max(1,west,Math.min(width-w-1,east-w,x-w/2));
      const options=[[centered,y-22-lift],[x+7,y-9],[x-w-7,y-9],[centered,y+5],[x+6,y-21],[x-w-6,y+4],[centered,y+13],[centered,y-33],[x+5,y+9],[x-w-5,y-30],[x-w-16,y-9],[x+16,y-9],[centered,y-44-lift],[centered,y+25]];
      if(chosen)options.push([centered,Math.max(1,north,Math.min(height-19,south-18,y-22))]);
      return options.find(([tx,ty])=>tx>=Math.max(1,west)&&tx+w<=Math.min(width-1,east)&&
        ty>=Math.max(1,north)&&ty+18<=Math.min(height-1,south)&&
        !used.some(r=>tx<r.x+r.w+7 && tx+w+7>r.x && ty<r.y+r.h+2 && ty+20>r.y));
    }
    let spot=findSpot();
    if(!spot && cap && !chosen){
      cap=false;w=nameWidth+(symbol?0:5);spot=findSpot();
    }
    if(!spot)continue;
    const [tx,ty]=spot;used.push({x:tx,y:ty,w,h:18});
    if(tx+w<x-12 || tx>x+12){
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(tx>x?tx:tx+w,ty+9);
      ctx.strokeStyle="#756f52";ctx.lineWidth=.8;ctx.stroke();
    }else if(ty+18<y-lift-12 || ty>y+18){
      ctx.beginPath();ctx.moveTo(x,ty>y?y+3:y-lift);
      ctx.lineTo(Math.max(tx+4,Math.min(tx+w-4,x)),ty>y?ty:ty+18);
      ctx.strokeStyle="#756f52";ctx.lineWidth=.8;ctx.stroke();
    }
    ctx.fillStyle=chosen?"#834831":"#23493d";ctx.strokeStyle="#ddc580";ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(tx-3,ty);ctx.lineTo(tx+w+3,ty);ctx.lineTo(tx+w,ty+9);
    ctx.lineTo(tx+w+3,ty+18);ctx.lineTo(tx-3,ty+18);ctx.lineTo(tx,ty+9);ctx.closePath();ctx.fill();ctx.stroke();
    if(population){
      ctx.fillStyle=sector?.[1] || "#566951";
      ctx.fillRect(tx+1,ty+1,badgeWidth-1,16);
      ctx.fillStyle="#fffbea";ctx.fillText(population,tx+4,ty+9);
    }
    ctx.fillStyle="#fffbea";ctx.fillText(caption,tx+badgeWidth+5,ty+9);
    if(symbol){
      ctx.save();ctx.translate(tx+nameWidth-8,ty+9);ctx.fillStyle=sector[1];
      ctx.beginPath();ctx.arc(0,0,7,0,2*Math.PI);ctx.fill();
      ctx.strokeStyle="#e1cf9d";ctx.lineWidth=.8;ctx.stroke();
      ctx.strokeStyle="#fffbea";ctx.lineWidth=1.3;ctx.lineJoin="round";ctx.lineCap="round";
      ctx.stroke(symbol);ctx.restore();
    }
    if(cap){
      const start=tx+nameWidth;
      ctx.fillStyle=sector[1];
      ctx.beginPath();ctx.moveTo(start,ty+1);ctx.lineTo(tx+w+1,ty+1);
      ctx.lineTo(tx+w-2,ty+9);ctx.lineTo(tx+w+1,ty+17);ctx.lineTo(start,ty+17);
      ctx.closePath();ctx.fill();
      ctx.fillStyle="#ddc580";ctx.fillRect(start,ty+1,1,16);
      ctx.fillStyle="#fffbea";ctx.fillText(sector[0],start+5,ty+9);
    }
    else if(sector && !symbol){ctx.fillStyle=sector[1];ctx.fillRect(tx+nameWidth-1,ty+2,4,14);}
    if(ctx.globalAlpha>=.25)labelHits.push({p,x:tx,y:ty,w,h:18});
  }
  ctx.globalAlpha=1;
  if(!$("wind").checked)return [];
  // Include fading banners before they become interactive, plus the centre artwork.
  return used.concat(fadingSites, provinceLabelHits, labelHits.filter(h=>!h.w && !boardSites.has(h.p)).map(h=>h.art
    ? {x:h.left,y:h.top,w:h.right-h.left,h:h.bottom-h.top}
    : {x:h.x-6,y:h.y-7,w:12,h:12}));
}
function draw(){
  frame=0;needed=new Map();
  const size=canvas.getBoundingClientRect();width=size.width;height=size.height;
  const dpr=Math.min(window.devicePixelRatio||1,2);
  if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){
    canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);
  advanceCamera(performance.now());
  scale=Math.min(width/285000,height/325000)*zoom;
  // Allow the frame to enter the viewport so a wheel or pinch anchor stays put near the coast.
  for(let axis=0;axis<2;axis++)center[axis]=Math.min(bounds[axis+2],Math.max(bounds[axis],center[axis]));
  const [west,north]=world(0,0),[east,south]=world(width,height),view=clip([west,south,east,north],bounds);
  ctx.fillStyle="#284f68";ctx.fillRect(0,0,width,height);
  raster("data/topo/board-context.webp",[-625000,0,915000,925000]);
  const countries=asset("data/topo/country-context.json");
  if(countries)drawCountryBorders(countries);
  const provinces=asset("data/provinces.json"),opacity=provinceOpacity();
  const [left,top]=point(0,625000),boardFrame=new Path2D();
  boardFrame.rect(left,top,285000*scale,325000*scale);
  ctx.save();ctx.clip(boardFrame);
  restoreLinkedSelection();
  // Prioritise the inspector's small lookup files before background map tiles.
  if(selection)inspect();
  updateDiscoveries();updateWindCard();updateCropCard();
  asset("data/towns.json");
  raster("data/topo/board-survey.webp",bounds);
  drawBoard(view);
  const rivers=asset("data/rivers.json");
  if(rivers){
    ctx.save();ctx.translate(...point(0,0));ctx.scale(scale,-scale);
    ctx.fillStyle="#69aab7";ctx.strokeStyle="#548f9f";
    ctx.lineWidth=.85/scale;ctx.lineJoin="round";ctx.lineCap="round";
    ctx.stroke(rivers.channels);ctx.stroke(rivers.water);ctx.fill(rivers.water,"evenodd");ctx.restore();
  }
  if((opacity>0 || selection?.province) && provinces)drawProvinceBorders(provinces,opacity);
  drawRoads(view);
  drawRailways();
  const city=settlementByPlace.get(selection?.place);
  if(city)drawCityBoundary(city);
  if(selection && !selection.windStation && !selection.train && !selection.province && !settlementByPlace.has(selection.place)){
    hex(...hexIndex(selection.x,selection.y));ctx.fillStyle="rgba(255,200,94,.22)";ctx.fill();
    ctx.strokeStyle="#8e441f";ctx.lineWidth=2;ctx.stroke();
    if(!selection.place){
      const [x,y]=point(selection.x,selection.y);ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);
      ctx.fillStyle="#963f20";ctx.fill();ctx.strokeStyle="white";ctx.stroke();
    }
  }
  ctx.restore();
  if(opacity && provinces){
    // Subdue the surrounding basemap while keeping the national coastline readable.
    ctx.save();ctx.translate(...point(0,0));ctx.scale(scale,-scale);
    const outside=new Path2D();outside.rect(...world(0,height),width/scale,height/scale);
    for(const p of provinces)outside.addPath(p.path);
    ctx.fillStyle="rgba(64,78,73,"+(.20*opacity)+")";ctx.fill(outside,"evenodd");ctx.restore();
  }

  if(city && selection.cityView && !$("inspector").hidden){
    const record=cityBoard(city);
    if(record){
      ctx.save();ctx.translate(...point(0,0));ctx.scale(scale,-scale);
      const outside=new Path2D();outside.rect(...world(0,height),width/scale,height/scale);
      outside.addPath(cityOutline(record));ctx.fillStyle="rgba(32,47,37,.25)";ctx.fill(outside,"evenodd");ctx.restore();
    }
  }
  if(countries)drawCountryNames(countries);
  ctx.save();ctx.clip(boardFrame);
  const placeBoxes=drawMarkers(view,provinces,opacity);
  drawWind(view,placeBoxes);drawTrains(view);
  ctx.restore();updatePreview();
  const metres=[100,200,500,1000,2000,5000,10000,20000,50000,100000].filter(n=>n*scale<75).pop()||100;
  const length=metres*scale;ctx.fillStyle="#fffbed";ctx.fillRect(10,height-32,length+16,25);
  ctx.strokeStyle="#23483d";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(17,height-13);ctx.lineTo(17+length,height-13);ctx.stroke();
  ctx.fillStyle="#193c32";ctx.font="12px sans-serif";ctx.fillText(metres<1000?metres+" m":metres/1000+" km",17,height-22);
  if($("minimap").open){
    const [x0,y0,x1,y1]=view;
    for(const [key,value] of Object.entries({x:x0,y:bounds[3]-y1,width:x1-x0,height:y1-y0})){
      $("miniView").setAttribute(key,value);
    }
  }
  legend();
  $("loading").hidden=!!cache.get("data/topo/board-survey.webp")?.data;
  if(!$("loading").hidden && failures.has("data/topo/board-survey.webp"))$("loading").textContent="Atlas could not load. Refresh to retry.";
  $("retry").hidden=![...needed.keys()].some(url=>failures.has(url));
  pump();
  if(!camera && !pointers.size && !pendingView)writeView();
}
function rows(id,values){
  $(id).replaceChildren(...values.map(([label,value,color])=>{
    const row=document.createElement("div"),dt=document.createElement("dt"),dd=document.createElement("dd");
    if(color){const sample=document.createElement("b");sample.className="swatch";sample.style.backgroundColor=color;dt.append(sample);}
    dt.append(label);dd.append(value);row.append(dt,dd);return row;
  }));
}
let employmentKey="";
function showEmployment(city,profile){
  const section=$("employment");
  section.hidden=!city;
  if(!city)return;
  const url="data/employment.json",data=asset(url);
  const local=data?.municipalities[city.municipality];
  const sector=featuredSector(city,data);
  const key=[city.municipality,sector,!!data,failures.has(url)].join("/");
  if(key===employmentKey)return;
  employmentKey=key;
  if(!local){
    $("jobSector").textContent="Municipal employment";
    $("jobContext").textContent=data || failures.has(url)?"Workplace figures unavailable.":"Loading workplace figures…";
    rows("jobShares",[]);return;
  }
  const [name,nationalJobs]=data.sectors[sector];
  const localShare=local.jobs[sector]/local.total,nationalShare=nationalJobs/data.nationalTotal;
  const percent=share=>(100*share).toFixed(1)+"%";
  $("jobSector").textContent=name;
  rows("jobShares",[[city.municipality+" municipality",percent(localShare)],["Netherlands",percent(nationalShare)]]);
  const ratio=(localShare/nationalShare).toFixed(1);
  $("jobContext").textContent="About "+fmt.format(local.jobs[sector])+" jobs · "+ratio+"× the national share."+
    (profile?(sector!==local.best?" Featured on the city banner.":""):" Highest local-to-national ratio among reported sectors.")+
    (local.missing?" CBS omits local counts for "+local.missing+" of 19 sectors.":"");
}
const skylineNames={
  Leiden:"De Valk windmill", Gouda:"Gothic town hall", Sneek:"Waterpoort", Hilversum:"Dudok town hall",
  Almere:"Kunstlinie on the Weerwater", Arnhem:"John Frost Bridge", Middelburg:"Gothic town hall",
  Zwolle:"Sassenpoort", Amsterdam:"Canal houses", Utrecht:"Dom Tower", Eindhoven:"Industrial skyline",
  Rotterdam:"Coolsingel skyline", Delft:"Nieuwe Kerk on the Markt", Groningen:"Martinitoren",
  Maastricht:"Sint Servaasbrug", Leeuwarden:"Oldehove", "The Hague":"Ridderzaal and Hofvijver"
};
let lastBoardView=null,lastPortraitCity,lastPortraitGrid,lastPortraitGlyph;
function cityPortrait(city,record){
  const grid=asset("data/district-grid.json");
  const glyph=centreLandmarks[asset("data/city-board/landmarks.json")?.[city.boardKey]];
  if(city===lastPortraitCity && grid===lastPortraitGrid && glyph===lastPortraitGlyph)return;
  lastPortraitCity=city;lastPortraitGrid=grid;lastPortraitGlyph=glyph;
  const image=document.createElement("canvas");
  image.width=600;image.height=206;
  const pen=image.getContext("2d");pen.scale(2,2);
  pen.fillStyle="#ede9d7";pen.fillRect(0,0,300,103);
  const title=skylineNames[city.style] || "Settlement centre";
  const variant=(Math.round(city.p[1])+Math.round(city.p[2]))%4;
  drawCentre(city.style,64,71,1.8,city.population,glyph,variant,pen,1);

  const [west,south,east,north]=cityExtent(record);
  const fit=Math.min(146/Math.max(1,east-west),83/Math.max(1,north-south));
  pen.translate(211,51);pen.scale(fit,-fit);pen.translate(-(west+east)/2,-(south+north)/2);
  const outline=cityOutline(record);
  pen.fillStyle="#a5b484";pen.fill(outline,"evenodd");
  if(grid){
    pen.save();pen.clip(outline,"evenodd");pen.translate(bounds[0],bounds[3]);
    pen.scale(grid.metresPerPixel,-grid.metresPerPixel);pen.drawImage(grid.overview,0,0);pen.restore();
  }
  pen.strokeStyle="#59674b";pen.lineWidth=1/fit;pen.stroke(outline);
  $("portraitArt").alt=title+" and the settlement boundary of "+city.p[0];
  $("portraitArt").src=image.toDataURL();$("portraitName").textContent=title;
}
function cityBoard(city){
  return asset("data/city-board/"+city.boardTile+".json")?.[city.boardKey];
}
function showSettlementFacts(city,record){
  const facts=$("settlementFacts");
  facts.hidden=!city;
  if(!city)return;
  const data=asset("data/employment.json"),best=data?.municipalities[city.municipality]?.best;
  const residents=city.population<100?city.population:Math.round(city.population/100)*100;
  const stops=record?.[1];
  const leading=stops?.length?stops.filter(s=>s[1]===stops[0][1]).map(s=>districts[s[0]][0]).join(" / "):
    record?"No surveyed hex":failures.has("data/city-board/"+city.boardTile+".json")?"Unavailable":"…";
  for(const [id,value] of [["factPopulation",fmt.format(residents)],["factSector",sectorCaps[best]?.[0] ||
    (data || failures.has("data/employment.json")?"Unavailable":"…")],["factDistrict",leading]]){
    if($(id).textContent!==value)$(id).textContent=value;
  }
}
function updateCityBoard(city){
  const record=city && cityBoard(city);
  showSettlementFacts(city,record);
  $("cityBoard").hidden=!record;
  $("cityPortrait").hidden=!record;
  if(!record){
    if(city && selection?.cityView?.needsFit && failures.has("data/city-board/"+city.boardTile+".json")){
      selection.cityView.needsFit=false;
      frameCityExtent([city.p[1]-3000,city.p[2]-3000,city.p[1]+3000,city.p[2]+3000]);
    }
    return;
  }
  cityPortrait(city,record);
  const view=selection.cityView;
  if(!view)return;
  if(!record.cityStops){
    record.cityStops=record[1].map(([id,count,col,row])=>({
      key:col+","+row,label:districts[id][0]+" · "+count,name:districts[id][0],
      xy:hexCenter(col,row),cell:[col,row]
    }));
    const linked=featuredCities.find(profile=>profile.centre===city.p)?.site;
    for(const place of boardSites){
      if(place===linked || hitCtx.isPointInPath(cityOutline(record),place[1],place[2],"evenodd")){
        record.cityStops.push({key:"site:"+place[0],label:place[0],name:place[0],xy:place.slice(1,3),place});
      }
    }
  }
  if(view.needsFit){
    view.needsFit=false;
    const stop=resolveCityStop(record,view.key);
    if(stop)focusCityStop(stop.key);
    else frameCityExtent(cityExtent(record));
  }
  if(view!==lastBoardView){
    lastBoardView=view;
    const count=record[1].reduce((sum,s)=>sum+s[1],0);
    $("boardSummary").textContent=count?count+" surveyed hex "+(count===1?"centre lies":"centres lie")+" inside the settlement boundary. Select a district to highlight its nearest hex.":"No surveyed hex centres fall inside this settlement boundary.";
    const named=$("namedStops"),districts=$("districtButtons");
    named.replaceChildren();districts.replaceChildren();
    for(const stop of record.cityStops){
      const button=document.createElement("button");
      button.textContent=stop.label;button.dataset.stop=stop.key;
      button.onclick=()=>focusCityStop(stop.key);
      (stop.place?named:districts).append(button);
    }
    $("districtStops").open=!named.childElementCount || !!resolveCityStop(record,view.key)?.cell;
    $("districtStops").hidden=!districts.childElementCount && !!named.childElementCount;
  }
  const stop=resolveCityStop(record,view.key);
  for(const button of $("boardStops").querySelectorAll("button")){
    const pressed=String(!!stop && button.dataset.stop===stop.key);
    if(button.getAttribute("aria-pressed")!==pressed)button.setAttribute("aria-pressed",pressed);
  }
  $("cityFocus").hidden=$("wholeCity").hidden=!stop;
  if(stop && $("cityFocus").textContent!==stop.name)$("cityFocus").textContent=stop.name;
}
function cityExtent(record){
  if(!record.extent){
    const extent=[Infinity,Infinity,-Infinity,-Infinity];
    for(const ring of record[0])for(const [x,y] of ring){
      extent[0]=Math.min(extent[0],x);extent[1]=Math.min(extent[1],y);
      extent[2]=Math.max(extent[2],x);extent[3]=Math.max(extent[3],y);
    }
    record.extent=extent;
  }
  return record.extent;
}
function frameCityExtent([west,south,east,north]){
  const panel=$("inspector").getBoundingClientRect(),mobile=matchMedia("(max-width:700px)").matches;
  const left=mobile?14:panel.right+14,right=width-(mobile?55:16);
  const top=16,bottom=mobile?panel.top-canvas.getBoundingClientRect().top-16:height-28;
  const base=Math.min(width/285000,height/325000);
  const fit=Math.max(1,Math.min(100,.92*Math.min(Math.max(32,right-left)/Math.max(2400,east-west),
    Math.max(32,bottom-top)/Math.max(2400,north-south))/base));
  moveCamera(fit,[(west+east)/2+(width-left-right)/(2*base*fit),
    (south+north)/2+(top+bottom-height)/(2*base*fit)],360);
}
function resolveCityStop(record,key){
  if(!record || !key)return null;
  const listed=record.cityStops?.find(stop=>stop.key===key);
  if(listed)return listed;
  if(!/^-?\d+,-?\d+$/.test(key))return null;
  const cell=key.split(",").map(Number),xy=hexCenter(...cell);
  if(!hitCtx.isPointInPath(cityOutline(record),...xy,"evenodd"))return null;
  const grid=asset("data/district-grid.json"),column=grid?.columns.find(c=>c.col===cell[0]);
  const category=column?.ids[cell[1]-column.first];
  if(category===undefined || Number(category)===9)return null;
  return {key,cell,xy,name:landscapes[grid.terrain[key]]?.name || districts[Number(category)][0]};
}
function focusCityStop(key){
  const city=settlementByPlace.get(selection?.place);
  if(!city || !selection.cityView)return;
  const record=cityBoard(city),stop=resolveCityStop(record,key);
  if(!stop)return;
  selection.cityView.key=key;
  if(stop.cell)$("districtStops").open=true;
  const [x,y]=stop.xy;
  frameCityExtent([x-3800,y-3800,x+3800,y+3800]);redraw();
}
$("wholeCity").onclick=()=>{
  const record=cityBoard(settlementByPlace.get(selection.place));
  selection.cityView.key=null;frameCityExtent(cityExtent(record));redraw();
};

function cityOutline(record){
  if(!record.path){
    const path=new Path2D();
    for(const ring of record[0]){
      ring.forEach(([x,y],i)=>i?path.lineTo(x,y):path.moveTo(x,y));path.closePath();
    }
    record.path=path;
  }
  return record.path;
}
function drawCityBoundary(city){
  const record=cityBoard(city);
  if(!record)return;
  cityOutline(record);
  ctx.save();ctx.translate(...point(0,0));ctx.scale(scale,-scale);ctx.lineJoin="round";
  ctx.fillStyle="rgba(247,205,98,.10)";ctx.fill(record.path,"evenodd");
  ctx.strokeStyle="#ffedbd";ctx.lineWidth=3/scale;ctx.stroke(record.path);
  ctx.strokeStyle="#805528";ctx.lineWidth=1.3/scale;ctx.stroke(record.path);ctx.restore();
  const stop=resolveCityStop(record,selection.cityView?.key);
  if(stop){
    ctx.save();ctx.strokeStyle="#81461e";ctx.lineWidth=3;ctx.fillStyle="rgba(255,211,95,.48)";
    if(stop.cell)hex(...stop.cell);
    else{ctx.beginPath();ctx.arc(...point(...stop.xy),15,0,Math.PI*2);}
    ctx.fill();ctx.stroke();ctx.restore();
  }
  const emphasis=smoothFraction((hexRadius*scale-12)/12);
  if(emphasis){
    ctx.save();ctx.globalAlpha=emphasis;ctx.lineWidth=1.7;ctx.strokeStyle="#956e32";
    ctx.setLineDash([2,4]);
    for(const [, ,col,row] of record[1]){hex(col,row);ctx.stroke();}
    ctx.restore();
  }
}
const millUses={korenmolen:"Grain mill",poldermolen:"Drainage mill",karnmolen:"Churning mill",
  houtzaagmolen:"Sawmill",oliemolen:"Oil mill",pelmolen:"Hulling mill",onbekend:"Use unrecorded"};
const millStates={restant:"Surviving remains",herbouwd:"Rebuilt", "in aanbouw":"Under construction"};
let activeMills=null,millIndex=0;
function renderMill(){
  const [name,use,year,state,link]=activeMills[millIndex];
  $("millName").textContent=name;
  $("millDetails").textContent=[millUses[use] || use,year && year!=="onbekend" && "Built "+year,millStates[state]].filter(Boolean).join(" · ");
  $("nextMill").hidden=activeMills.length<2;
  $("millCount").textContent=activeMills.length>1?(millIndex+1)+" of "+activeMills.length+" · ":"";
  $("millSource").hidden=!link || !/^https?:\/\//i.test(link);
  if(!$("millSource").hidden)$("millSource").href=link;
}
$("nextMill").onclick=()=>{millIndex=(millIndex+1)%activeMills.length;renderMill();};
$("portraitMill").onclick=()=>{
  millIndex=activeMills.findIndex(m=>m[0].startsWith("De Valk"));
  renderMill();$("millName").focus();
};
function showMills(city){
  const records=city && asset("data/topo/city-mills.json")?.[city.boardKey];
  $("millCard").hidden=!records;
  if(records===activeMills)return;
  activeMills=records;
  const featured=city?.p[0]==="Leiden" && records?records.findIndex(m=>m[0].startsWith("De Valk")):-1;
  $("portraitMill").hidden=featured<0;$("portraitName").hidden=featured>=0;
  if(records){millIndex=Math.max(0,featured);renderMill();}
}

let riverSnapshot={},riverRequest=null,riverNextFetch=0,riverRefresh,riverDisplayKey="";
const riverDate=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Amsterdam",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
async function pollRivers(){
  try{
    const response=await fetch("live/rivers.json",{cache:"no-store",signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw Error("River feed unavailable");
    riverSnapshot=await response.json();
    riverNextFetch=Date.now()+300000;
  }catch{riverNextFetch=Date.now()+60000;}
  finally{riverRequest=null;redraw();}
}
function showRiver(city){
  const site=city && asset("data/topo/river-gauges.json")?.[city.p[0]];
  const visible=!!site && site.seat===city.boardKey;
  $("riverCard").hidden=!visible;
  if(!visible || $("inspector").hidden || document.hidden){clearTimeout(riverRefresh);riverRefresh=null;return;}
  if(Date.now()>=riverNextFetch && !riverRequest)riverRequest=pollRivers();
  if(!riverRefresh)riverRefresh=setTimeout(()=>{riverRefresh=null;redraw();},60000);
  const samples=riverSnapshot[city.p[0]]?.samples || [],latest=samples.at(-1),now=Date.now()/1000;
  const stale=latest && now-latest[0]>3600;
  const key=[site.code,latest?.join(","),samples.length,stale,!!riverRequest].join("/");
  if(key===riverDisplayKey)return;
  riverDisplayKey=key;$("riverStation").textContent=site.name;
  $("riverChart").hidden=true;$("riverTrend").textContent="";
  if(!latest){$("riverReading").textContent=riverRequest?"Fetching observations…":"No recent measurement available";return;}
  const [stamp,level]=latest;
  $("riverReading").textContent=(level/100).toFixed(2)+" m NAP";
  $("riverStation").textContent=site.name+" · "+riverDate.format(stamp*1000)+(stale?" · Last known reading":"");
  const start=stamp-86400,points=samples.filter(p=>p[0]>=start);
  if(points.length<2)return;
  const low=Math.min(...points.map(p=>p[1])),high=Math.max(...points.map(p=>p[1]));
  const y=v=>high===low?21:39-36*(v-low)/(high-low);
  $("riverLine").setAttribute("d",points.map(([t,v],i)=>(i && t-points[i-1][0]<=1800?"L":"M")+
    (2+276*(t-start)/86400).toFixed(1)+" "+y(v).toFixed(1)).join(" "));
  $("riverChart").hidden=false;
  const baseline=points[0],change=level-baseline[1];
  $("riverTrend").textContent=baseline[0]-start<=900?"24 hours · "+(change===0?"unchanged":Math.abs(change)+" cm "+(change>0?"higher":"lower")):"Available observations in the last 24 hours";
}
function updateSettlementDetails(place,selectedCity){
  const profile=featuredCities.find(p=>p.centre===place);
  const linked=featuredCities.find(p=>p.site===place);
  showEmployment(selectedCity,profile);
  updateCityBoard(selectedCity);showMills(selectedCity);showRiver(selectedCity);
  $("returnCity").hidden=!linked;
  if(linked && $("returnCity").textContent!=="Back to "+linked.centre[0]){
    $("returnCity").textContent="Back to "+linked.centre[0];
    $("returnCity").onclick=()=>visitPlace(linked.centre);
  }
  return profile;
}
function inspectTrain(number){
  const fix=trainFixes.find(([trainNumber,,,stamp])=>trainNumber===number && stamp>Date.now()/1000-120);
  const journey=fix?.[6],stop=journey?.next;
  const station=stop && stationPlace(stop.code,asset(stationFile));
  const key="train/"+number+"/"+(fix?JSON.stringify(fix.slice(1,7)):"waiting")+"/"+settlementByPlace.size+"/"+!!station;
  if(lastPanel===key)return;
  lastPanel=key;
  $("kind").textContent=journey?"Live NS train "+number:"Live NS train";
  $("title").textContent=journey?[journey.kind || "Train "+number,journey.destination && "to "+journey.destination].filter(Boolean).join(" "):"Train "+number;
  $("description").textContent=fix?(journey?"NS via NDOV · Dutch local time":"Journey details unavailable · NS GPS position"):"Waiting for a fresh GPS report.";
  $("district").hidden=true;$("districtTour").hidden=true;
  $("area").parentElement.hidden=!fix;
  if(fix){
    const [,x,y,stamp,heading]=fix;
    let nearest=null,distance=Infinity;
    for(const [place] of settlementByPlace){
      const d=Math.hypot(place[1]-x,place[2]-y);
      if(d<distance){nearest=place;distance=d;}
    }
    const figures=[];
    const restoreFocus=document.activeElement?.id;
    if(stop){
      let label=stop.name || stop.code;
      if(station){
        const button=document.createElement("button");
        button.type="button";button.id="visitStation";button.textContent=label;
        button.onclick=()=>visitPlace(station);label=button;
      }
      figures.push(["Next stop",label]);
      for(const [label,time] of [["Scheduled arrival",stop.scheduled],["Expected arrival",stop.expected]]){
        if(Number.isFinite(time))figures.push([label,trainClock.format(time*1000)]);
      }
      if(Number.isFinite(stop.scheduled) && Number.isFinite(stop.expected)){
        const minutes=Math.round((stop.expected-stop.scheduled)/60);
        figures.push(["Arrival forecast",minutes===0?"On time":Math.abs(minutes)+" min "+(minutes>0?"late":"early")]);
      }
    }
    if(Number.isFinite(fix[5]))figures.push(["Reported speed",Math.round(fix[5])+" km/h"]);
    figures.push(["GPS fix",trainClock.format(stamp*1000)]);
    if(Number.isFinite(heading))figures.push(["Heading",["N","NE","E","SE","S","SW","W","NW"][Math.round(heading/45)%8]+" · "+heading+"°"]);
    if(nearest){
      const button=document.createElement("button");
      button.type="button";button.id="visitNearest";button.textContent=nearest[0];
      button.onclick=()=>visitPlace(nearest);
      figures.push(["Nearest settlement",button]);
    }
    $("area").textContent="Train position";rows("figures",figures);
    if(["visitNearest","visitStation"].includes(restoreFocus))$(restoreFocus)?.focus({preventScroll:true});
  }else rows("figures",[]);
}

function inspectProvince(province){
  if(lastPanel===province)return;
  lastPanel=province;
  const {capital,population,land,water}=province.figures;
  $("kind").textContent="Province";$("title").textContent=province.name;
  $("description").textContent="Provincial capital: "+capital+".";
  $("area").parentElement.hidden=false;$("area").textContent="Province figures · CBS 2024";
  rows("figures",[["Residents",fmt.format(population)],["Land area",fmt.format(land)+" km²"],
    ["Water area",fmt.format(water)+" km²"]]);
  $("district").hidden=true;$("districtTour").hidden=true;
}

function inspectSettlement(city,profile){
  if(lastPanel===city)return;
  const place=city.p;
  lastPanel=city;
  $("kind").textContent=Object.hasOwn(centreBuildings,place[0])?"City centre":"Settlement";
  $("title").textContent=place[0];
  $("description").textContent=profile?.story || "";
  $("area").parentElement.hidden=false;
  $("area").textContent="Settlement estimate · CBS 2024";
  const figures=[["Municipality",city.municipality]];
  if(place[0]==="Rotterdam")figures.push(["Centre","Coolsingel"]);
  if(place[0]==="Delft")figures.push(["Centre","Markt"]);
  rows("figures",figures);
  $("district").hidden=true;$("districtTour").hidden=true;
}

function inspectHospital(place,x,y){
  if(lastPanel===place)return;
  lastPanel=place;$("kind").textContent=place[3];$("title").textContent=place[0];$("description").textContent=place[4];
  $("districtTour").hidden=true;$("district").hidden=true;
  const nearby=institutions.filter(p=>p!==place && p[3]==="Hospital" && Math.hypot(p[1]-x,p[2]-y)<150);
  $("area").parentElement.hidden=!nearby.length;$("area").textContent="Nearby hospital locations";
  rows("figures",nearby.map(p=>{
    const button=document.createElement("button");button.type="button";button.textContent=p[0];button.onclick=()=>visitPlace(p);
    return ["Hospital",button];
  }));
}

function inspectDistrict(x,y,place){
  const cell=hexIndex(x,y),[cx,cy]=hexCenter(...cell);
  const local=contains(coast,cx,cy);
  const cbs=asset("data/cbs/index.json");
  const key=tileKey(x,y);
  const tileUrl="data/cbs/"+key+".json";
  const features=cbs?.has(key)?asset(tileUrl):null;
  const f=hit(features,x,y)?.p;
  const hexKey=cell.join(",");
  let counts,classes,ready=false;
  if(local){
    const data=asset("data/land-use.json");
    counts=data?.counts[hexKey];classes=data?.classes;ready=!!data;
  }else{
    const meta=asset("data/use/manifest.json");
    const owner=tileKey(Math.min(bounds[2]-1,Math.max(bounds[0],cx)),Math.min(bounds[3]-1,Math.max(bounds[1],cy)));
    const table=meta?.available.has(owner)?asset("data/use/"+owner+".json"):null;
    counts=table?.[hexKey];classes=meta?.classes;ready=!!meta && (!!table || !meta.available.has(owner));
  }
  const grid=asset("data/district-grid.json");
  const terrain=grid?.terrain[hexKey];
  const density=asset("data/city-board/density.json");
  const heritage=asset("data/topo/reclaimed-land.json");
  const polder=heritage?.polders[heritage.cells[hexKey]];
  const signature=JSON.stringify([x,y,place?.[0],f?.code,counts,ready,!!grid,terrain,density?.[hexKey],polder]);
  if(signature===lastPanel)return;
  lastPanel=signature;
  $("kind").textContent=place?.[3]||"Selected hex";
  $("title").textContent=place?.[0]||f?.name||"Map selection";
  $("description").textContent=place?.[4]||(f?`Municipality of ${f.municipality}.`:"");
  $("districtTour").hidden=true;
  $("district").hidden=false;
  $("area").parentElement.hidden=true;
  const total=counts?.reduce((a,b)=>a+b,0)||0;
  const id=total?district(counts):9;
  $("districtArt").hidden=!grid || id===9;
  if(grid && id!==9){
    const [col,row]=cell;
    const variant=districtVariant(col,row);
    $("districtArt").src=districtSprite(id,variant,terrain,hexKey,grid,density).toDataURL();
  }
  $("districtName").textContent=total?(landscapes[terrain]?.name || districts[id][0]):ready?"Unsurveyed hex":"Surveying tile…";
  $("polderHistory").hidden=!polder;
  if(polder)$("polderHistory").textContent=[polder[0],polder[1]?"Reclaimed "+polder[1]:"Reclaimed lake"].filter(Boolean).join(" · ");
  $("districtText").textContent=total?`${(counts[id]*100/total).toFixed(0)}% of this regional hex is ${classes[id].label.toLowerCase()}.`:"";
  rows("districtYields",total?[["Food land",counts[2]+counts[6]],["Industry land",counts[1]+counts[4]],["Settlement land",counts[3]]].map(([label,n])=>[label,(100*n/total).toFixed(0)+"%"]):[]);
}
function inspect(){
  const {train,province,x,y,place}=selection;
  const city=settlementByPlace.get(place);
  const profile=updateSettlementDetails(place,city);
  if(selection.windStation)return inspectWind(selection.windStation);
  if(train)return inspectTrain(train);
  if(province)return inspectProvince(province);
  if(city)return inspectSettlement(city,profile);
  if(place?.[3]==="Hospital")return inspectHospital(place,x,y);
  inspectDistrict(x,y,place);
}
function legend(){
  const regional=scale>=regionalScale;
  const step=2000;
  const state=[regional,step,$("roads").checked,$("rail").checked].join("/");
  if(state===lastLegend)return;lastLegend=state;
  const title=`Districts · ${step/1000} km tiles`;
  const entries=[6,3,7,0,2,1].map(id=>[districts[id][1],districts[id][0]]);
  $("gridCaption").textContent=`${step/1000} km hexes`;
  $("legend").replaceChildren(document.createTextNode(title));
  if($("roads").checked){
    const lines=regional?[["Motorway","#ae6437"],["Main N-road","#a1865f"]]:[["Motorway","#ae6437"]];
    for(const [name,colour] of lines){
      const entry=document.createElement("span"),sample=document.createElement("b");
      sample.className="road-sample";sample.style.backgroundColor=colour;entry.append(sample,name);$("legend").append(entry);
    }
  }
  if($("rail").checked){
    const entry=document.createElement("span"),sample=document.createElement("b");
    sample.className="rail-sample";entry.append(sample,"Railway");$("legend").append(entry);
  }
  for(const [color,label] of entries){
    const entry=document.createElement("span"),sw=document.createElement("b");
    sw.className="swatch";sw.style.background=color;entry.append(sw,label);$("legend").append(entry);
  }
}
const finderViewport=window.visualViewport;
function sizePlaceFinder(){
  const panel=$("inspector");
  if(!panel.classList.contains("finding"))return;
  const height=finderViewport?.height ?? window.innerHeight;
  const top=finderViewport?.offsetTop ?? 0;
  panel.style.setProperty("--finder-top",top+"px");
  panel.style.setProperty("--finder-height",height+"px");
}
finderViewport?.addEventListener("resize",sizePlaceFinder);
finderViewport?.addEventListener("scroll",sizePlaceFinder);
function openFinder(startTyping=false){
  $("inspector").classList.add("finding");
  togglePanel("mapKey",false);togglePanel("inspector",true);sizePlaceFinder();
  $("inspector").scrollTop=0;
  if(startTyping)$("place").focus({preventScroll:true});
  else $("closePanel").focus({preventScroll:true});
}
function togglePanel(id,open){
  const button=id==="inspector"?$("finderToggle"):$("keyToggle");
  if(id==="inspector" && !open){
    $(id).classList.remove("finding");dismissSuggestions();
    if(selection?.cityView){
      const origin=selection.cityView.origin;
      selection=null;lastPanel="";showDistrictGuide();moveCamera(origin.zoom,origin.center,320);
    }
  }
  $(id).hidden=!open;
  if(id==="inspector")redraw();
  button.setAttribute("aria-expanded",String(open && (id!=="inspector" || $(id).classList.contains("finding"))));
}
function openRecord(){
  dismissSuggestions();
  if(document.activeElement===$("place"))$("closePanel").focus({preventScroll:true});
  $("inspector").classList.remove("finding");
  togglePanel("mapKey",false);
  togglePanel("inspector",true);
  $("inspector").scrollTop=0;
}
$("finderToggle").onclick=()=>openFinder();
$("keyToggle").onclick=()=>{
  togglePanel("inspector",false);togglePanel("mapKey",$("mapKey").hidden);
};
$("closePanel").onclick=()=>{togglePanel("inspector",false);$("finderToggle").focus();};
document.addEventListener("keydown",event=>{
  if(event.key!=="Escape" || $("method").open)return;
  if(!$("inspector").hidden)$("closePanel").click();
  else if(!$("mapKey").hidden){togglePanel("mapKey",false);$("keyToggle").focus();}
});
function choose(x,y,place=null,focus=false){
  const city=settlementByPlace.get(place);
  const origin=selection?.cityView?.origin || {center:[...center],zoom};
  if(focus && !city){
    const base=Math.min(width/285000,height/325000);
    moveCamera(Math.min(100,Math.max(zoom,.038/base)),[x,y],360);
  }
  pendingView=null;selection={x,y,place};
  if(city)selection.cityView={origin,needsFit:true,key:null};
  lastPanel="";openRecord();
  redraw();
}
function reset(){
  pendingView=null;
  togglePanel("inspector",false);togglePanel("mapKey",false);
  searchRevision++;
  moveCamera(1,[...mapCenter],320);selection=null;lastPanel="";$("place").value="";
  showDistrictGuide();redraw();
}
function showDistrictGuide(){
  updateSettlementDetails(null,null);
  $("district").hidden=true;$("districtTour").hidden=false;
  $("area").parentElement.hidden=true;
  $("kind").textContent="District guide";$("title").textContent="Explore the delta";
  $("description").textContent="Select a province for its figures, or zoom in to explore a district.";
  $("area").textContent="";rows("figures",[]);redraw();
}
let camera=null;
function moveCamera(toZoom,toCenter,duration){
  if(reducedMotion.matches || !duration || (zoom===toZoom && center.every((v,i)=>v===toCenter[i]))){
    camera=null;center=toCenter;zoom=toZoom;redraw();return;
  }
  camera={fromZoom:zoom,fromCenter:[...center],toZoom,toCenter,start:performance.now(),duration};
  redraw();
}
function advanceCamera(now){
  if(!camera)return;
  const {fromZoom,fromCenter,toZoom,toCenter,start,duration}=camera;
  const t=smoothFraction((now-start)/duration);
  if(t===1){zoom=toZoom;center=toCenter;camera=null;return;}
  zoom=fromZoom*Math.pow(toZoom/fromZoom,t);
  // Interpolate inverse scale so the wheel anchor stays under the cursor.
  const pan=fromZoom===toZoom?t:(1-fromZoom/zoom)/(1-fromZoom/toZoom);
  center=fromCenter.map((v,i)=>v+(toCenter[i]-v)*pan);
  redraw();
}
const mini=$("miniBoard");
$("minimap").open=!matchMedia("(max-width:700px)").matches;
$("minimap").ontoggle=redraw;
function jumpFromMinimap(e){
  const r=mini.getBoundingClientRect();
  const fraction=(v,length)=>Math.min(1,Math.max(0,v/length));
  const x=bounds[0]+fraction(e.clientX-r.left,r.width)*(bounds[2]-bounds[0]);
  const y=bounds[3]-fraction(e.clientY-r.top,r.height)*(bounds[3]-bounds[1]);
  moveCamera(zoom,[x,y],0);
}
mini.onpointerdown=e=>{
  if(e.button!==0)return;
  mini.setPointerCapture(e.pointerId);jumpFromMinimap(e);
};
mini.onpointermove=e=>{if(mini.hasPointerCapture(e.pointerId))jumpFromMinimap(e);};
function zoomAt(factor,x=width/2,y=height/2,duration=200){
  const before=world(x,y),next=Math.max(1,Math.min(100,(camera?.toZoom??zoom)*factor)),after=scale*next/zoom;
  moveCamera(next,[before[0]-(x-width/2)/after,before[1]+(y-height/2)/after],duration);
  if(!camera)scale=after;
}
$("plus").onclick=()=>zoomAt(1.6);$("minus").onclick=()=>zoomAt(1/1.6);
$("fit").onclick=reset;$("labels").onchange=redraw;$("roads").onchange=redraw;$("rail").onchange=syncTrains;
canvas.onwheel=e=>{e.preventDefault();zoomAt(Math.exp(-Math.max(-200,Math.min(200,e.deltaY))*.0025),e.offsetX,e.offsetY,130);};
canvas.onkeydown=e=>{
  const pan={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];
  if(pan){e.preventDefault();camera=null;center=[center[0]+pan[0]*80/scale,center[1]+pan[1]*80/scale];redraw();}
  if(["+","=","-"].includes(e.key))zoomAt(e.key==="-"?1/1.6:1.6);
};
function boardTarget(x,y,touch=false){
  const [rx,ry]=world(x,y);
  if(!contains(bounds,rx,ry))return {};
  let train=null,best=touch?15:8;
  for(const candidate of trainHits){
    const distance=Math.hypot(candidate.px-x,candidate.py-y);
    if(candidate.stamp>Date.now()/1000-120 && distance<=best){train=candidate;best=distance;}
  }
  if(train)return {train};
  const wind=windHits.find(h=>x>=h.left && x<=h.right && y>=h.top && y<=h.bottom);
  if(wind)return {wind:wind.station};
  const label=labelHits.find(r=>r.w && x>=r.x && x<=r.x+r.w && y>=r.y && y<=r.y+r.h);
  const marker=label || labelHits.find(r=>!r.w && (Math.hypot(x-r.x,y-r.y)<6 || (r.art && x>=r.left && x<=r.right && y>=r.top && y<=r.bottom)));
  if(marker)return {marker};
  const provinces=cache.get("data/provinces.json")?.data;
  const named=provinceOpacity()>0 && provinceLabelHits.find(r=>{
    const dx=x-r.cx,dy=y-r.cy,c=Math.cos(r.angle),s=Math.sin(r.angle);
    return Math.abs(dx*c+dy*s)<=r.halfW && Math.abs(dy*c-dx*s)<=r.halfH;
  });
  const province=named?.province || hit(provinces,rx,ry);
  return {province,rx,ry};
}
let hoverPoint=null;
function hidePreview(){hoverPoint=null;$("mapPreview").hidden=true;}
function updatePreview(){
  if(!hoverPoint)return;
  const [x,y]=hoverPoint,{train,wind,marker,province,rx,ry}=boardTarget(x,y);
  let caption="";
  if(train)caption="NS train "+train.number;
  else if(wind)caption=wind.name+" · "+windReading(wind);
  else if(marker){
    const city=settlementByPlace.get(marker.p);
    const sector=city && sectorCaps[featuredSector(city,cache.get("data/employment.json")?.data)];
    caption=marker.p[0]+(sector?" · "+sector[0]:"");
  }else if(province){
    const [col,row]=hexIndex(rx,ry),grid=cache.get("data/district-grid.json")?.data;
    const column=grid?.columns.find(c=>c.col===col);
    const id=column?.ids[row-column.first],terrain=grid?.terrain[col+","+row];
    const district=landscapes[terrain]?.name || districts[id]?.[0];
    caption=(district?district+" · ":"")+province.name;
  }
  const tip=$("mapPreview");tip.hidden=!caption;
  if(!caption)return;
  if(tip.textContent!==caption)tip.textContent=caption;
  tip.style.left=Math.max(4,Math.min(x+12,width-tip.offsetWidth-4))+"px";
  tip.style.top=(y+tip.offsetHeight+18<height?y+14:y-tip.offsetHeight-8)+"px";
}
function pick(x,y,touch=false){
  const {train,wind,marker,province,rx,ry}=boardTarget(x,y,touch);
  if(wind){pendingView=null;selection={windStation:wind.id};lastPanel="";openRecord();redraw();return;}
  if(train){
    pendingView=null;selection={train:train.number};lastPanel="";
    $("place").value="";openRecord();redraw();return;
  }
  const focus=scale<labelScales[3];
  if(marker){
    const city=selection?.cityView && settlementByPlace.get(selection.place);
    const stop=city && cityBoard(city)?.cityStops?.find(s=>s.place===marker.p);
    if(stop){focusCityStop(stop.key);return;}
    $("place").value="";choose(marker.p[1],marker.p[2],marker.p,focus);return;
  }
  if(!province)return;
  const currentCity=selection?.cityView && settlementByPlace.get(selection.place);
  if(currentCity){
    const record=cityBoard(currentCity),key=hexIndex(rx,ry).join(",");
    if(record && hitCtx.isPointInPath(cityOutline(record),rx,ry,"evenodd") && resolveCityStop(record,key)){
      focusCityStop(key);return;
    }
  }
  $("place").value="";
  if(provinceOpacity()>0){
    pendingView=null;selection={province};lastPanel="";openRecord();redraw();return;
  }
  choose(rx,ry,null,focus);
}
const pointers=new Map();
let moved=false,startPointer,pinch;
const pointerPos=e=>{const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];};
function touchPair(){
  const [a,b]=[...pointers.values()];
  return {x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,d:Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))};
}
canvas.onpointerleave=hidePreview;
canvas.onpointerdown=e=>{
  hidePreview();
  if(e.button!==0)return;
  camera=null;
  const pos=pointerPos(e);pointers.set(e.pointerId,pos);canvas.setPointerCapture(e.pointerId);
  if(pointers.size===1){startPointer=pos;moved=false;}
  if(pointers.size===2){pinch=touchPair();moved=true;}
};
canvas.onpointermove=e=>{
  const prev=pointers.get(e.pointerId);
  if(!prev){
    if(e.pointerType==="mouse" && !e.buttons){hoverPoint=pointerPos(e);updatePreview();}
    return;
  }
  const pos=pointerPos(e);pointers.set(e.pointerId,pos);
  if(pointers.size===2 && pinch){
    const next=touchPair();zoomAt(next.d/pinch.d,pinch.x,pinch.y,0);
    center=[center[0]-(next.x-pinch.x)/scale,center[1]+(next.y-pinch.y)/scale];pinch=next;redraw();
  }else if(pointers.size===1){
    if(Math.hypot(pos[0]-startPointer[0],pos[1]-startPointer[1])>4)moved=true;
    if(moved){center=[center[0]-(pos[0]-prev[0])/scale,center[1]+(pos[1]-prev[1])/scale];redraw();}
  }
};
function release(e){
  if(!pointers.has(e.pointerId))return;
  const click=pointers.size===1 && !moved && e.type==="pointerup";
  pointers.delete(e.pointerId);pinch=null;
  if(click)pick(...pointerPos(e),e.pointerType==="touch");
  if(pointers.size)startPointer=pointers.values().next().value;
  else redraw();
}
canvas.onpointerup=release;canvas.onpointercancel=release;
$("retry").onclick=()=>{failures.clear();redraw();};
$("sources").onclick=()=>$("method").showModal();

const normalize=text=>text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
const searchEntries=places.map(p=>{
  const tags=p[3]==="University campus"?" university universiteit campus":p[3]==="Hospital"?" hospital ziekenhuis":"";
  return {label:p[0],name:normalize(p[0]),terms:normalize(p[0]+tags+(tags?" "+p[4]:"")),place:p};
});
const hague=places.find(p=>p[0]==="The Hague");
searchEntries.push({label:"Den Haag",terms:"den haag",place:hague});
let loadingIndex,coastIndex;
function townIndex(){
  if(!loadingIndex)loadingIndex=json("data/towns.json").then(towns=>{
    for(const [name,municipality,x,y,population] of towns){
      const label=name+" · "+municipality;
      const displayName=name==="'s-Gravenhage"?"The Hague":name;
      const place=places.find(p=>p[0]===displayName && Math.hypot(p[1]-x,p[2]-y)<5000)
        || [name,x,y,"Town or village","Municipality of "+municipality+"."];
      const capital=capitals.has(name) && name===municipality;
      const band=capital?0:populationBands.findIndex(min=>population>=min);
      const settlement={p:place,boardTile:tileKey(x,y),boardKey:x+","+y,municipality,population,capital,band,style:settlementStyle(displayName,population)};
      settlementByPlace.set(place,settlement);
      if(band>=0)settlements.push(settlement);
      searchEntries.push({label,terms:normalize(label),name:normalize(name),place});
      if(name==="'s-Hertogenbosch")searchEntries.push({label:"Den Bosch",terms:"den bosch",place});
    }
    settlements.sort((a,b)=>b.population-a.population ||
      a.p[0].localeCompare(b.p[0]));
    return towns;
  }).catch(error=>{loadingIndex=null;throw error;});
  return loadingIndex;
}
function coastalIndex(){
  if(!coastIndex)coastIndex=json("data/coast/search.json").then(items=>{
    for(const [label,x,y] of items)searchEntries.push({label,terms:normalize(label),x,y});
  }).catch(error=>{coastIndex=null;throw error;});
  return coastIndex;
}
function match(q,provinces){
  const destinations=[],ambiguous=new Set();
  for(const province of provinces){
    const name=normalize(province.name);
    const city=searchEntries.find(e=>e.place && e.terms===name);
    if(city){
      ambiguous.add(city.place);
      destinations.push({...city,label:province.name+" · city",terms:name+" · city",name});
    }
    destinations.push({province,label:province.name+" · province",terms:name+" · province",name});
  }
  const scored=destinations.concat(searchEntries.filter(e=>!ambiguous.has(e.place)))
    .filter(e=>e.terms.includes(q))
    .map(entry=>({entry,rank:entry.terms===q || entry.name===q?0:entry.terms.startsWith(q)?1:2}));
  scored.sort((a,b)=>a.rank-b.rank);
  const seen=new Set(),results=[];
  for(const {entry} of scored){
    const key=entry.place || entry.province || entry.label;
    if(seen.has(key))continue;
    seen.add(key);results.push(entry);
    if(results.length===8)break;
  }
  return results;
}
let searchRevision=0, suggestions=[],activeSuggestion=-1;
function dismissSuggestions(){
  searchRevision++;suggestions=[];activeSuggestion=-1;
  $("places").replaceChildren();$("places").hidden=true;
  $("place").setAttribute("aria-expanded","false");$("place").removeAttribute("aria-activedescendant");
  $("finderStatus").textContent="";
}
function highlightSuggestion(index){
  activeSuggestion=index;
  for(const [i,option] of [...$("places").children].entries())option.setAttribute("aria-selected",String(i===index));
  const option=$("places").children[index];
  $("place").setAttribute("aria-activedescendant",option.id);option.scrollIntoView({block:"nearest"});
}
async function search(commit=false){
  const q=normalize($("place").value);
  dismissSuggestions();
  if(!q)return;
  const revision=searchRevision;
  try{
    const [provinces]=await Promise.all([provinceIndex(),townIndex(),coastalIndex()]);
    if(revision!==searchRevision)return;
    suggestions=match(q,provinces);
    if(!suggestions.length){$("finderStatus").textContent="No matching places.";return;}
    if(commit){selectSuggestion(suggestions[0]);return;}
    $("places").replaceChildren(...suggestions.map((entry,i)=>{
      const option=document.createElement("li");option.id="place-option-"+i;
      option.setAttribute("role","option");option.setAttribute("aria-selected","false");option.textContent=entry.label;
      option.onpointerdown=e=>e.preventDefault();
      option.onclick=()=>selectSuggestion(entry);
      return option;
    }));
    $("places").hidden=false;$("places").scrollTop=0;$("place").setAttribute("aria-expanded","true");
  }catch{
    if(revision===searchRevision)$("finderStatus").textContent="Place search could not load. Try again.";
  }
}
function selectSuggestion(found){
  $("place").value=found.label;
  if(found.province){
    const province=found.province;
    pendingView=null;selection={province};lastPanel="";openRecord();
    inspect();
    const [west,south,east,north]=province.extent,panel=$("inspector").getBoundingClientRect();
    const mobile=matchMedia("(max-width:700px)").matches;
    const left=mobile?12:panel.right+12,right=width-(mobile?52:16);
    const top=16,bottom=mobile?panel.top-canvas.getBoundingClientRect().top-12:height-16;
    const base=Math.min(width/285000,height/325000);
    const fit=Math.max(1,Math.min(100,.92*Math.min((right-left)/(east-west),(bottom-top)/(north-south))/base));
    moveCamera(fit,[(west+east)/2+(width-left-right)/(2*base*fit),
      (south+north)/2+(top+bottom-height)/(2*base*fit)],360);
  }else if(found.place)choose(found.place[1],found.place[2],found.place,true);
  else choose(found.x,found.y,null,true);
}
document.addEventListener("keydown",event=>{
  if(event.key!=="/" || event.altKey || event.ctrlKey || event.metaKey || $("method").open ||
    event.target.closest?.("input,textarea,select,[contenteditable=true]"))return;
  event.preventDefault();openFinder(true);$("place").select();
});
$("place").onfocus=()=>{
  $("inspector").classList.add("finding");sizePlaceFinder();$("inspector").scrollTop=0;
  townIndex().catch(()=>{});
};
$("place").oninput=e=>{if(!e.isComposing)search();};
$("place").onblur=dismissSuggestions;
$("place").onkeydown=e=>{
  if(e.isComposing)return;
  if(e.key==="Escape" && (!$("places").hidden || $("finderStatus").textContent)){
    e.preventDefault();e.stopPropagation();dismissSuggestions();return;
  }
  if(e.key==="Enter"){
    e.preventDefault();
    if(suggestions.length)selectSuggestion(suggestions[Math.max(0,activeSuggestion)]);
    else search(true);
  }else if((e.key==="ArrowDown" || e.key==="ArrowUp") && suggestions.length){
    e.preventDefault();
    const next=e.key==="ArrowDown"?(activeSuggestion+1)%suggestions.length:
      (activeSuggestion<=0?suggestions.length-1:activeSuggestion-1);
    highlightSuggestion(next);
  }
};
for(const stop of $("districtTour").querySelectorAll("button")){
  stop.onclick=()=>{const p=places.find(place=>place[0]===stop.dataset.stop);choose(p[1],p[2],p,true);};
}
// Camera movements replace the current entry. Selecting another place creates a Back step.
let pendingView=null,viewIdentity="",knownHash="",restoringView=false;
function writeView(){
  // A browser traversal can change the URL before its hashchange event is delivered.
  if(location.hash!==knownHash)return;
  const params=new URLSearchParams();
  if(selection?.windStation)params.set("windStation",selection.windStation);
  else if(selection?.train)params.set("train",selection.train);
  else if(selection?.province)params.set("province",selection.province.name);
  else if(selection){
    if(selection.place?.[3]==="Railway station")params.set("station",selection.place[5]);
    else if(selection.place)params.set("place",selection.place[0]);
    params.set("point",[selection.x,selection.y].map(Math.round).join(","));
  }
  if($("trains").checked)params.set("trains","1");
  if($("rail").checked)params.set("rail","1");
  if($("wind").checked)params.set("wind","1");
  if($("roads").checked)params.set("roads","1");
  if(!$("labels").checked)params.set("labels","0");
  const identity=params.toString();
  if(selection?.cityView?.key)params.set("stop",selection.cityView.key);
  const at=[Math.round(center[0]),Math.round(center[1]),Number(zoom.toFixed(5))];
  if(at[0]!==mapCenter[0] || at[1]!==mapCenter[1] || at[2]!==1)params.set("at",at.join(","));
  const hash=params.size?"#"+params:"";
  if(hash!==location.hash){
    const state=selection?.cityView?{cityOrigin:selection.cityView.origin}:null;
    history[restoringView || identity===viewIdentity?"replaceState":"pushState"](state,"",location.pathname+location.search+hash);
  }
  knownHash=location.hash;restoringView=false;viewIdentity=identity;
  if($("viewLink").value!==location.href)$("viewLink").value=location.href;
}
function coordinates(raw,length){
  const parts=raw?.split(",");
  if(parts?.length!==length || parts.some(v=>!v.trim() || !Number.isFinite(Number(v))))return null;
  const point=parts.map(Number);
  return point[0]>=bounds[0] && point[0]<=bounds[2] && point[1]>=bounds[1] && point[1]<=bounds[3]?point:null;
}
function readView(){
  knownHash=location.hash;restoringView=true;reset();
  const params=new URLSearchParams(location.hash.slice(1));
  const at=coordinates(params.get("at"),3);
  moveCamera(at?Math.min(100,Math.max(1,at[2])):1,at?at.slice(0,2):[...mapCenter],0);
  $("wind").checked=params.get("wind")==="1";syncWind();
  $("rail").checked=params.get("rail")==="1";
  $("trains").checked=params.get("trains")==="1";syncTrains();
  $("roads").checked=params.get("roads")==="1";$("labels").checked=params.get("labels")!=="0";
  const point=coordinates(params.get("point"),2),province=params.get("province");
  pendingView=province || point?{point,province,name:params.get("place"),station:params.get("station"),stop:params.get("stop"),hasCamera:!!at}:null;
  if($("trains").checked && /^\d+$/.test(params.get("train"))){
    pendingView=null;selection={train:params.get("train")};openRecord();
  }
  if($("wind").checked && /^\d{4}$/.test(params.get("windStation"))){pendingView=null;selection={windStation:params.get("windStation")};openRecord();}
  params.delete("at");params.delete("stop");viewIdentity=params.toString();
  $("viewLink").value=location.href;
}
function restoreLinkedSelection(){
  if(!pendingView)return;
  const {point,province,name,station}=pendingView;
  if(province){
    const provinces=asset("data/provinces.json");
    if(!provinces)return;
    const match=provinces.find(p=>p.name===province);
    if(match)selection={province:match};
  }else{
    let place=null;
    if(station){
      const directory=asset(stationFile);
      if(!directory && !failures.has(stationFile))return;
      place=stationPlace(station,directory);
      if(place){point[0]=place[1];point[1]=place[2];}
    }else if(name){
      if(!asset("data/towns.json"))return;
      const matches=p=>p[0]===name && Math.round(p[1])===point[0] && Math.round(p[2])===point[1];
      place=places.find(matches) || [...settlementByPlace.keys()].find(matches) || null;
    }
    const provinces=asset("data/provinces.json");
    if(!place && !provinces)return;
    if(place || hit(provinces,...point)){
      selection={x:point[0],y:point[1],place};
      if(settlementByPlace.has(place))selection.cityView={origin:history.state?.cityOrigin || {zoom:1,center:[...mapCenter]},needsFit:!pendingView.hasCamera,key:pendingView.stop};
    }
  }
  pendingView=null;
  if(selection)openRecord();
}
$("viewLink").onfocus=()=>$("viewLink").select();
window.addEventListener("hashchange",readView);
initDiscoveries();
$("wind").onchange=syncWind;document.addEventListener("visibilitychange",syncWind);
new ResizeObserver(redraw).observe(canvas);
readView();
