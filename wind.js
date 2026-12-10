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
    const options={cache:"no-store",signal:request.signal};
    const query="?t="+Math.floor(Date.now()/60000);
    let response=await fetch("live/wind.json"+query,options);
    if(response.status===404)response=await fetch("live/wind-previous.json"+query,options);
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
function placeWindRibbon(x,y,w,occupied,frame,selected){
  const h=19;
  if(frame.right-frame.left<w || frame.bottom-frame.top<h)return null;
  const anchorLeft=Math.max(frame.left,Math.min(x-12,frame.right-w));
  const anchorTop=Math.max(frame.top,Math.min(y-h/2,frame.bottom-h));
  function candidate(left,top){
    if(left<frame.left || left+w>frame.right || top<frame.top || top+h>frame.bottom)return null;
    if(occupied.some(r=>left<r.x+r.w+4 && left+w>r.x-4 && top<r.y+r.h+4 && top+h>r.y-4))return null;
    return {left,top,right:left+w,bottom:top+h};
  }
  // Prefer the station's true position, then nearby rows on either side of it.
  for(const dy of [0,-24,24,-48,48]){
    for(const dx of [0,24,-24,48,-48]){
      const box=candidate(anchorLeft+dx,anchorTop+dy);
      if(box)return box;
    }
  }
  if(!selected)return null;
  // In dense areas give the selected station the nearest free slot on the board.
  let nearest=null,distance=Infinity;
  for(let top=frame.top;top<=frame.bottom-h;top+=10){
    for(let left=frame.left;left<=frame.right-w;left+=12){
      const d=(left-anchorLeft)**2+(top-anchorTop)**2;
      if(d>=distance)continue;
      const box=candidate(left,top);
      if(box){nearest=box;distance=d;}
    }
  }
  return nearest;
}
function drawWind(view,placeBoxes=[]){
  windHits=[];const enabled=$("wind").checked;
  $("windLegend").hidden=!enabled;
  if(!enabled)return;
  const status=windFailed?"Latest update unavailable. ":!windStations.length?"Loading observations… ":"";
  const legend=status+"Arrows point downwind (where wind is blowing). Faded readings are over 30 minutes old.";
  if($("windStatus").textContent!==legend)$("windStatus").textContent=legend;
  const visible=windStations.filter(s=>contains(view,s.x,s.y));
  // Match place banners: an 18px body with a 1px painted outline.
  visible.sort((a,b)=>Number(b.id===selection?.windStation)-Number(a.id===selection?.windStation));
  ctx.save();ctx.font="bold 13px Georgia, serif";
  const [west,north]=point(bounds[0],bounds[3]),[east,south]=point(bounds[2],bounds[1]);
  const frame={left:Math.max(2,west+1),top:Math.max(2,north+1),
    right:Math.min(width-2,east-1),bottom:Math.min(height-2,south-1)};
  const occupied=placeBoxes.slice();
  for(const s of visible){
    const [x,y]=point(s.x,s.y),label=s.speed+" m/s";
    const ribbonWidth=26+ctx.measureText(label).width+8;
    const box=placeWindRibbon(x,y,ribbonWidth,occupied,frame,s.id===selection?.windStation);
    if(!box)continue;
    const {left,top,right,bottom}=box;
    occupied.push({x:left,y:top,w:ribbonWidth,h:19});
    windHits.push({x,y,...box,station:s});
    const edgeX=Math.max(left,Math.min(x,right)),edgeY=Math.max(top,Math.min(y,bottom));
    if(Math.hypot(edgeX-x,edgeY-y)>4){
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(edgeX,edgeY);
      ctx.strokeStyle="#546a61";ctx.lineWidth=1;ctx.stroke();
    }
    ctx.save();ctx.translate(left+.5,top+.5);ctx.globalAlpha=windStale(s)?.68:1;
    const w=ribbonWidth-1;
    const ribbon=(inset=0)=>{
      ctx.beginPath();ctx.moveTo(inset,inset);ctx.lineTo(w-inset,inset);
      ctx.lineTo(w-3-inset,9);ctx.lineTo(w-inset,18-inset);
      ctx.lineTo(inset,18-inset);ctx.lineTo(3+inset,9);ctx.closePath();
    };
    ribbon();ctx.fillStyle="#254f55";ctx.fill();
    ctx.save();ctx.clip();ctx.fillStyle="#32636a";ctx.fillRect(0,0,22,18);ctx.restore();
    ctx.strokeStyle="#ddc580";ctx.lineWidth=1;ribbon();ctx.stroke();
    if(s.id===selection?.windStation){ctx.strokeStyle="#ffe39a";ribbon(1.7);ctx.stroke();}
    ctx.strokeStyle="#ddc580";ctx.lineWidth=.6;
    ctx.beginPath();ctx.moveTo(22,1);ctx.lineTo(22,17);ctx.stroke();
    ctx.fillStyle="#fffbea";ctx.strokeStyle="#fffbea";
    ctx.textAlign="left";ctx.textBaseline="middle";ctx.fillText(label,26,9);
    ctx.translate(12,9);ctx.lineWidth=1.6;ctx.lineCap="round";ctx.lineJoin="round";
    if(s.speed===0){ctx.beginPath();ctx.arc(0,0,3.5,0,2*Math.PI);ctx.stroke();}
    else if(Number.isFinite(s.direction)){
      ctx.rotate((s.direction+180)*Math.PI/180);
      ctx.beginPath();ctx.moveTo(0,5.5);ctx.lineTo(0,-5.5);
      ctx.moveTo(-3.2,-1.7);ctx.lineTo(0,-5.5);ctx.lineTo(3.2,-1.7);ctx.stroke();
    }else{ctx.textAlign="center";ctx.fillText("?",0,0);}
    ctx.restore();
  }
  ctx.restore();
}
function updateWindCard(){
  const selected=selection?.windStation;
  const nearby=$("wind").checked && selection && !selected && activeMills?.length;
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
