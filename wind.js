"use strict";
let windStations=[],windHits=[],windRequest=null,windTimer,windFailed=false;
const windTime=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Amsterdam",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
const windStale=s=>Date.now()/1000-s.time>30*60;
function windReading(s){
  if(s.speed===0)return "Calm · 0 m/s";
  const direction=Number.isFinite(s.direction)
    ?"from "+["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"][Math.round(s.direction/22.5)%16]+" ("+Math.round(s.direction)+"°)"
    :"direction unavailable";
  return s.speed+" m/s · "+direction;
}
function syncWind(){
  clearTimeout(windTimer);windRequest?.abort();windRequest=null;
  const enabled=$("wind").checked;
  if(!enabled){
    windHits=[];
    if(selection?.windStation){selection=null;lastPanel="";showDistrictGuide();togglePanel("inspector",false);}
  }
  if(enabled && !document.hidden)pollWind();
  redraw();
}
async function pollWind(){
  const request=new AbortController();windRequest=request;
  const timeout=setTimeout(()=>request.abort(),10000);
  try{
    const response=await fetch("live/wind.json",{cache:"no-store",signal:request.signal});
    if(!response.ok)throw Error("Wind feed unavailable");
    const records=await response.json();
    if(!Array.isArray(records) || !records.length)throw Error("Empty wind feed");
    if(windRequest===request){windStations=records;windFailed=false;}
  }catch{if(windRequest===request)windFailed=true;}
  finally{
    clearTimeout(timeout);
    if(windRequest===request){
      windRequest=null;windTimer=setTimeout(pollWind,60000);redraw();
    }
  }
}
function drawWind(view){
  windHits=[];const enabled=$("wind").checked;
  $("windLegend").hidden=!enabled;
  if(!enabled)return;
  const status=windFailed?"Latest update unavailable. ":!windStations.length?"Loading observations… ":"";
  const legend=status+"Pennants point downwind. Faded readings are over 30 minutes old.";
  if($("windStatus").textContent!==legend)$("windStatus").textContent=legend;
  const visible=windStations.filter(s=>contains(view,s.x,s.y));
  // Keep the selected pennant visible as the map scale changes.
  visible.sort((a,b)=>Number(b.id===selection?.windStation)-Number(a.id===selection?.windStation));
  for(const s of visible){
    const [x,y]=point(s.x,s.y);
    if(windHits.some(h=>Math.hypot(x-h.x,y-h.y)<44))continue;
    windHits.push({x,y,station:s});
    ctx.save();ctx.translate(x,y);ctx.globalAlpha=windStale(s)?.52:1;
    ctx.fillStyle="#254f55";ctx.strokeStyle=s.id===selection?.windStation?"#f9c359":"#faf3d8";
    ctx.lineWidth=s.id===selection?.windStation?2.8:1.6;
    ctx.beginPath();ctx.arc(0,0,9,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.fillStyle="#fae8ae";ctx.strokeStyle="#fae8ae";ctx.lineWidth=1.5;
    if(s.speed===0){ctx.beginPath();ctx.arc(0,0,2.4,0,2*Math.PI);ctx.stroke();}
    else if(Number.isFinite(s.direction)){
      ctx.rotate((s.direction+180)*Math.PI/180);
      ctx.beginPath();ctx.moveTo(-3,4);ctx.lineTo(-3,-6);ctx.lineTo(3,3);ctx.closePath();ctx.fill();
      ctx.beginPath();ctx.moveTo(-5,4);ctx.lineTo(5,4);ctx.stroke();
    }else{ctx.font="bold 12px sans-serif";ctx.textAlign="center";ctx.fillText("?",0,4);}
    ctx.restore();
  }
}
function updateWindCard(){
  const selected=selection?.windStation;
  const nearby=$("wind").checked && selection && !selected && (activeMills?.length || activeWonders.some(s=>s.url.endsWith("/818")));
  const card=$("windCard");card.hidden=!$("wind").checked || !(selected || nearby);
  if(card.hidden)return;
  const station=selected?windStations.find(s=>s.id===selected):windStations.reduce((best,s)=>
    !best || Math.hypot(s.x-selection.x,s.y-selection.y)<Math.hypot(best.x-selection.x,best.y-selection.y)?s:best,null);
  const title=selected?"Wind observation":"Wind near this location";
  const context=station?(selected?station.name:station.name+" · about "+Math.round(Math.hypot(station.x-selection.x,station.y-selection.y)/1000)+" km from the selected location"):"";
  const reading=station?windReading(station):windFailed?"Observations unavailable":"Awaiting station reading";
  const stamp=station?(windStale(station)?"Last recorded · ":"Observed · ")+windTime.format(station.time*1000)+" · Dutch local time":"";
  for(const [id,value] of [["windHeading",title],["windLocation",context],["windReading",reading],["windStamp",stamp]]){
    if($(id).textContent!==value)$(id).textContent=value;
  }
}
function inspectWind(id){
  const name=windStations.find(s=>s.id===id)?.name || "Wind observation";
  if(lastPanel==="wind/"+name)return;
  lastPanel="wind/"+name;$("kind").textContent="Weather station";$("title").textContent=name;
  $("description").textContent="";$("district").hidden=true;$("districtTour").hidden=true;$("area").parentElement.hidden=true;
}
