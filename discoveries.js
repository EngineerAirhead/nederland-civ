"use strict";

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
const findsKey="nederland-civ.found-quizzes.v1";
let foundFinds=new Map(), renderedFindCount=-1;
let findTown="";
function discoveryButton(label,action){
  const button=document.createElement("button");
  button.type="button";button.textContent=label;button.onclick=action;return button;
}
function updateDiscoveries(){
  const visible=selection && !$("inspector").hidden && !$("inspector").classList.contains("finding");
  const city=visible && settlementByPlace.get(selection.place);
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
  // Clear retired progress for returning players.
  try{localStorage.removeItem("nederland-civ.wonders.v1");}catch{}
  try{const saved=JSON.parse(localStorage.getItem(findsKey));if(Array.isArray(saved))foundFinds=new Map(saved.filter(row=>Array.isArray(row) && Object.hasOwn(finds,row[0]) && typeof row[1]==="string"));}catch{}
}
