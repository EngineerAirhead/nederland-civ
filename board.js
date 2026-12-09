"use strict";
// Sprite coordinates describe a flat-topped hex with radius 40. Every district
// is a cartographic symbol for surveyed land use, not a model of a named building.
const districts=[
  ["Water","#62a3b5"],["Port district","#c3a47a"],["Glasshouse district","#9abf87"],
  ["Settlement","#ccaf86"],["Industrial district","#bbad98"],["Transport district","#c7bc9a"],
  ["Farmland","#abbd72"],["Nature & recreation","#86ad86"],["Developed land","#c6bda4"],["Unsurveyed","#d7d9ca"]
];
const tileArt=new Map();
function districtVariant(col,row){return Math.abs(col*137+row*53+col*row)%8;}
function district(counts){
  const total=counts.reduce((sum,n)=>sum+n,0);
  for(const id of [1,2])if(counts[id]>=total*.2)return id;
  return counts.indexOf(Math.max(...counts));
}
const landscapes={
  dunes:{name:"Coastal dunes",color:"#cabc85"},
  woodland:{name:"Woodland",color:"#507654"},
  polder:{name:"Polder farmland",color:"#a6b766"},
  tidal:{name:"Tidal water",color:"#57989e"}
};
// Coordinates are in the same 80-unit hex for both overview and detailed artwork.
function regionalPattern(g,kind,variant){
  g.save();
  if(kind==="polder"){
    g.rotate(-.43);
    for(let i=0;i<5;i++){
      const x=-50+i*21;
      g.fillStyle=["#97ab62","#c1ad65","#b5bf74","#849e60"][(i+variant)%4];
      g.fillRect(x,-55,20,110);
      g.fillStyle="#78968a";g.fillRect(x+20,-55,1.3,110);
      g.fillStyle="#d0c382";g.fillRect(x,variant%2?7:-9,20,2);
    }
  }else if(kind==="tidal"){
    g.fillStyle="#57989e";g.fillRect(-45,-45,90,90);
    for(let i=0;i<3;i++){
      const y=-22+i*21+(variant%3)*2;
      g.beginPath();g.moveTo(-44,y+7);g.bezierCurveTo(-15,y+9,8,y-11,44,y-2);
      g.strokeStyle=i===1?"#447f90":"#7bb4ae";g.lineWidth=i===1?6:3;g.stroke();
    }
  }
  g.restore();
}
// Ports, glasshouses and industrial districts share their lot geometry at every zoom.
function worksPattern(g,id,variant){
  g.save();
  if(variant%2)g.scale(-1,1);
  g.transform(.91,.34,-.67,.51,0,0);
  const lots=2+variant%3;
  if(id===1){
    g.fillStyle="#68949b";g.fillRect(-35,-23,70,12+variant%3*3);
    g.strokeStyle="#dac69d";g.lineWidth=2;g.strokeRect(-35,-23,70,12+variant%3*3);
    for(let i=0;i<lots*2;i++){
      const x=-24+(i%lots)*13,y=-3+Math.floor(i/lots)*13;
      g.fillStyle="#776955";g.fillRect(x+1,y+2,11,7);
      g.fillStyle=["#a66e50","#567e7e","#c39763","#768582"][(i+variant)%4];
      g.fillRect(x,y,10,6);
    }
  }else{
    const glass=id===2;
    g.fillStyle=glass?"#748f69":"#938a77";g.fillRect(-27,-22,54,46);
    for(let i=0;i<lots;i++){
      const x=-24+i*(48/lots),w=48/lots-2,y=-19+(i%2)*4,h=31+((variant+i)%3)*4;
      g.fillStyle=glass?"#86a99a":"#7d746a";g.fillRect(x,y,w,h);
      g.fillStyle=glass?"#c5d9bb":"#aca99b";g.fillRect(x,y,w*.55,h-2);
      g.fillStyle=glass?"#e0e6cd":"#c7bfaa";g.fillRect(x+w*.52,y,1.3,h-2);
      if(glass){
        for(let j=5;j<h;j+=6){g.fillStyle="#99b8a4";g.fillRect(x,y+j,w,1);}
      }else{
        g.fillStyle="#636d69";g.fillRect(x+2,y+4,3,7);
      }
    }
  }
  g.restore();
}
function makeTile(id,variant,landscape,marine,density,featured=false){
  const image=document.createElement("canvas");
  image.width=168;image.height=168;
  const g=image.getContext("2d");g.translate(84,84);g.scale(2,2);
  function polygon(points,fill,stroke){
    g.beginPath();points.forEach(([x,y],i)=>{if(i)g.lineTo(x,y);else g.moveTo(x,y);});
    g.closePath();g.fillStyle=fill;g.fill();
    if(stroke){g.strokeStyle=stroke;g.lineWidth=.9;g.stroke();}
  }
  function line(points,ink,w=1.5){
    g.beginPath();points.forEach(([x,y],i)=>{if(i)g.lineTo(x,y);else g.moveTo(x,y);});
    g.strokeStyle=ink;g.lineWidth=w;g.stroke();
  }
  const corners=Array.from({length:6},(_,i)=>[40*Math.cos(i*Math.PI/3),40*Math.sin(i*Math.PI/3)]);
  polygon(corners,marine?"rgba(45,102,126,.23)":landscapes[landscape]?.color || districts[id][1],marine?"rgba(177,212,214,.28)":"rgba(66,82,57,.44)");
  g.save();g.clip();g.fillStyle=variant%2?"rgba(255,235,166,.075)":"rgba(32,54,34,.04)";g.fillRect(-40,-40,80,80);
  line([corners[2],corners[3],corners[4],corners[5]],"rgba(255,248,207,.32)",1.5);
  g.translate((variant%3-1)*2,variant%2?1:-1);
  // Keep farmland, meadow and water visually continuous between illustrated sites.
  if(landscape==="tidal" || landscape==="polder")regionalPattern(g,landscape,variant);
  if(id===0 && landscape!=="tidal"){
    for(const [x,y] of [[-16,-11],[8,-3],[-7,12]])line([[x-6,y],[x-2,y+2],[x+2,y+2],[x+6,y]],"#a9d8d5",1.3);
  }
  if(id===6 && !landscape){
    g.rotate((variant%4-1.5)*.28);
    if(variant>=4)g.scale(-1,1);
    if(variant%3===0){
      polygon([[-39,-17],[26,-26],[35,-8],[-36,1]],"#a2b468");
      polygon([[-35,3],[35,-6],[29,14],[-27,24]],"#c0ad6b");
      line([[-38,2],[-7,-1],[34,-7]],"#678978",1.6);
      for(let j=0;j<4;j++)line([[-27,8+j*3],[25,1+j*3]],"#dcc987",1);
    }else if(variant%3===1){
      polygon([[-34,-8],[-11,-27],[7,-10],[-15,10]],"#9ca761");
      polygon([[9,-8],[27,-19],[37,2],[13,19],[-5,9]],"#d1bd79");
      line([[-33,22],[-7,6],[8,-9],[24,-25]],"#7d9161",2.4);
    }else{
      polygon([[-37,0],[1,-23],[32,-6],[-4,15]],variant%2?"#b2ad64":"#bea55e");
      for(let i=0;i<6;i++)line([[-27+i*5,-3-i*2.7],[-2+i*5,10-i*2.7]],"#daca87",1.7);
      polygon([[-24,9],[-6,18],[30,-3],[17,13],[-5,26],[-31,14]],"#809957");
    }
  }
  if(landscape==="dunes"){
    for(const [x,y,length] of [[-18,-7,26],[-7,6,30],[-25,19,23]]){
      g.beginPath();g.moveTo(x,y);
      g.bezierCurveTo(x+length*.22,y-1,x+length*.38,y-10,x+length*.58,y-8);
      g.quadraticCurveTo(x+length*.82,y-5,x+length,y-4);
      g.quadraticCurveTo(x+length*.60,y+5,x,y);
      g.fillStyle="#decf96";g.fill();
      g.beginPath();g.moveTo(x+2,y-1);
      g.quadraticCurveTo(x+length*.54,y-13,x+length*.75,y-6);
      g.strokeStyle="#f1e4b7";g.lineWidth=1.2;g.stroke();
    }
    for(const [x,y] of [[-23,-2],[14,7],[-7,17],[12,-15]]){
      line([[x-2,y-2],[x,y],[x+1,y-4]],"#778255",1.3);
    }
  }
  if(landscape==="woodland"){
    g.translate(variant%4-2,(variant>>1)-2);
    if(variant%2)g.scale(-1,1);
    for(const [x,y,h] of [[-11,-9,10],[2,-10,13],[15,-4,9],[-19,1,9],[-6,3,14],
                           [6,4,12],[18,10,9],[-15,12,11],[-1,15,12],[9,17,8]]){
      g.fillStyle="#615c43";g.fillRect(x-1,y-5,2,7);
      if((x+variant)%3===0){
        polygon([[x-5,y-1],[x-3,y-6],[x-4,y-6],[x,y-h-3],[x+5,y-6],[x+3,y-6],[x+5,y-1]],"#355f49");
        line([[x-3,y-5],[x,y-h]],"#74956b",1);continue;
      }
      g.fillStyle="#365f4b";g.beginPath();g.ellipse(x,y-h/2,5,h*.62,0,0,2*Math.PI);g.fill();
      g.fillStyle="#669463";g.beginPath();g.ellipse(x-1.6,y-h*.66,3.8,h*.43,0,0,2*Math.PI);g.fill();
    }
  }
  // Built-up coverage controls how many blocks share the tile. Streets and roofs are schematic.
  if(id===3){
    g.rotate((variant%4-1.5)*.11);
    const blocks=2+Math.round(density*1.6);
    for(let i=0;i<blocks;i++){
      const slot=(i*5+variant)%13;
      const bx=(slot%4-1.5)*12+(Math.floor(slot/4)%2)*4,by=(Math.floor(slot/4)-1.4)*12;
      const h=3+density+(slot%3);
      polygon([[bx-4,by],[bx+3,by+3],[bx+3,by+3-h],[bx-4,by-h]],"#b98568");
      polygon([[bx+3,by+3],[bx+7,by],[bx+7,by-h],[bx+3,by+3-h]],"#795b47");
      polygon([[bx-4,by-h],[bx,by-h-4],[bx+7,by-h],[bx+3,by+3-h]],slot%2?"#845749":"#6a7470");
    }
  }
  if(id===1 || id===2 || id===4)worksPattern(g,id,variant);
  if(featured && id===1){
    // Dock cranes rise from the same container yards as ordinary port tiles.
    line([[-14,6],[-14,-14],[8,-21],[18,-17]],"#476267",2.4);
    line([[-7,9],[-7,-11],[-14,-14]],"#688384",2);
    line([[-14,-14],[-7,-6],[8,-21]],"#688384",1.3);
    line([[15,-18],[15,-9]],"#575d53",1);
  }
  if(featured && id===2){
    for(const x of [-11,0,11]){
      polygon([[x-5,-3],[x,-8],[x+5,-5],[x+5,9],[x-5,6]],"#9ebcaf");
      polygon([[x-5,-3],[x,-8],[x,3],[x-5,6]],"#d2ddbf");
    }
  }
  if(id===0 && !landscape && variant===0){
    polygon([[-8,4],[9,4],[4,8],[-4,7]],"#516a64");
    polygon([[-1,-10],[-1,3],[-8,3]],"#e6dcbb");
    polygon([[1,-7],[7,2],[1,2]],"#c4cfb9");
  }
  if(id===5){
    g.rotate((variant%4-1.5)*.24);
    for(let x=-28;x<=28;x+=6)line([[x-2,-3],[x+2,5]],"#998a70",2);
    line([[-34,-3],[32,-3]],"#575f59",1.6);
    line([[-31,3],[35,3]],"#575f59",1.6);
    polygon([[-14,-7],[12,-7],[8,-11],[-18,-11]],"#a68b69");
  }
  if(id===7 && !landscape){
    for(const [x,y] of [[-13,5],[0,-4],[12,7]]){
      const offset=(variant%3-1)*3;
      line([[x+offset,y],[x+offset+1,y+4]],"#726e51",1.5);
      polygon([[x-5+offset,y],[x-3+offset,y-5],[x+1+offset,y-8],[x+5+offset,y-3],[x+4+offset,y+1]],"#668557");
      polygon([[x-5+offset,y],[x-3+offset,y-5],[x+1+offset,y-8],[x+offset,y-2]],"#91aa74");
    }
  }
  if(id===8){
    g.rotate((variant%4-1.5)*.20);
    polygon([[-21,4],[3,-7],[20,1],[-4,13]],"#b09b7d");
    line([[-17,4],[3,-5],[16,1],[-4,10],[-17,4]],"#dfd0aa",1.8);
    line([[-10,1],[-10,-7]],"#837359",2);
    line([[3,-5],[3,-13]],"#837359",2);
    line([[-10,-7],[3,-13]],"#a68b68",2);
  }
  g.restore();return image;
}
const reducedMotion=matchMedia("(prefers-reduced-motion: reduce)");
function smoothFraction(t){
  t=Math.max(0,Math.min(1,t));
  return t*t*(3-2*t);
}

// Paint a small set of north-up stamps into the country texture once. The empty
// corners let fields and woods meet along the same hex edges as the close view.
function overviewStamp(id,kind,variant){
  const stamp=document.createElement("canvas");
  stamp.width=32;stamp.height=32;
  const g=stamp.getContext("2d");
  g.translate(16,16);
  g.beginPath();
  for(let i=0;i<6;i++){
    const angle=i*Math.PI/3,x=16*Math.cos(angle),y=16*Math.sin(angle);
    if(i===0)g.moveTo(x,y);else g.lineTo(x,y);
  }
  g.closePath();g.clip();
  if(id===1 || id===2 || id===4){
    g.scale(.4,.4);worksPattern(g,id,variant);
  }else if(kind==="polder" || kind==="tidal"){
    g.scale(.4,.4);regionalPattern(g,kind,variant);
  }else if(kind==="woodland"){
    g.fillStyle=variant%2?"#426947":"#527850";g.fillRect(-16,-16,32,32);
    for(const [x,y] of [[-7,1],[3,-5],[6,7]]){
      const offset=variant%3-1;
      g.beginPath();g.moveTo(x-3,y+3);g.lineTo(x+offset,y-5);g.lineTo(x+4,y+3);g.closePath();
      g.fillStyle="#365c45";g.fill();
      g.fillStyle="#91aa77";g.fillRect(x-1,y-1,1.4,2.4);
    }
  }else if(kind==="dunes"){
    g.strokeStyle="#f1deab";g.lineWidth=2;g.beginPath();
    g.moveTo(-12,5);g.quadraticCurveTo(-3,-7,4,-2);
    g.moveTo(1,9);g.quadraticCurveTo(8,0,13,3);g.stroke();
  }else if(id===0 && variant===1){
    g.strokeStyle="rgba(207,227,218,.56)";g.lineWidth=1.6;
    g.beginPath();g.moveTo(-7,1);g.quadraticCurveTo(-2,-2,3,1);g.stroke();
  }
  return stamp;
}

// The overview texture and detailed tiles use the same surveyed cells and RD centres.
function buildDistrictGrid(columns,terrain,marineColumns){
  const marineCells=new Set();
  for(const [col,first,mask] of marineColumns){
    for(let i=0;i<mask.length;i++)if(mask[i]==="1")marineCells.add(col+","+(first+i));
  }
  const metresPerPixel=150;
  const overview=document.createElement("canvas");
  overview.width=Math.ceil((bounds[2]-bounds[0])/metresPerPixel);
  overview.height=Math.ceil((bounds[3]-bounds[1])/metresPerPixel);
  const g=overview.getContext("2d");
  g.setTransform(1/metresPerPixel,0,0,-1/metresPerPixel,-bounds[0]/metresPerPixel,bounds[3]/metresPerPixel);
  const colors=[...districts.map(d=>d[1]),landscapes.dunes.color,landscapes.woodland.color];
  const paths=colors.map(()=>new Path2D());
  for(const [col,first,ids] of columns){
    for(let i=0;i<ids.length;i++){
      const id=Number(ids[i]);
      if(id===9 || marineCells.has(col+","+(first+i)))continue;
      const kind=terrain[col+","+(first+i)];
      const path=paths[kind==="dunes"?10:kind==="woodland"?11:id],[x,y]=hexCenter(col,first+i);
      for(let k=0;k<6;k++){
        const a=k*Math.PI/3,px=x+hexRadius*Math.cos(a),py=y+hexRadius*Math.sin(a);
        if(k===0)path.moveTo(px,py);else path.lineTo(px,py);
      }
      path.closePath();
    }
  }
  paths.forEach((path,id)=>{
    g.fillStyle=g.strokeStyle=colors[id];g.lineWidth=35;
    g.fill(path);g.stroke(path);
  });
  const stamps=new Map();
  g.setTransform(1/metresPerPixel,0,0,1/metresPerPixel,-bounds[0]/metresPerPixel,bounds[3]/metresPerPixel);
  for(const [col,first,ids] of columns){
    for(let i=0;i<ids.length;i++){
      const row=first+i,id=Number(ids[i]),kind=terrain[col+","+row];
      const variant=districtVariant(col,row);
      if(![1,2,4].includes(id) && !kind && !(id===0 && variant===1))continue;
      const key=[id,kind,variant].join("/");
      if(!stamps.has(key))stamps.set(key,overviewStamp(id,kind,variant));
      const [x,y]=hexCenter(col,row);
      g.drawImage(stamps.get(key),x-hexRadius,-y-hexRadius,2*hexRadius,2*hexRadius);
    }
  }
  const renderColumns=columns.map(([col,first,ids])=>({col,first,ids,sprites:[]}));
  return {columns:renderColumns,overview,metresPerPixel,terrain,marineCells};
}
function districtSprite(id,variant,landscape,cell,grid,density){
  const marine=id===0 && grid.marineCells.has(cell);
  const cover=id===3?Math.round((density?.[cell] ?? 50)/20):0;
  const featured=(id===1 || id===2) && featuredWorks.get(cell)===id;
  const key=[id,variant,landscape,marine,cover,featured].join("/");
  let sprite=tileArt.get(key);
  if(!sprite){
    sprite=makeTile(id,variant,landscape,marine,cover,featured);
    tileArt.set(key,sprite);
  }
  return sprite;
}
const cropSprites=new Map();
function cropSprite(kind){
  if(cropSprites.has(kind))return cropSprites.get(kind);
  const image=document.createElement("canvas");image.width=96;image.height=64;
  const g=image.getContext("2d");g.scale(2,2);
  function shape(points,color){
    g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fillStyle=color;g.fill();
  }
  function line(points,color,width=1.4){
    g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.lineWidth=width;g.strokeStyle=color;g.stroke();
  }
  const grass=kind==="grass",soil=grass?"#819755":"#997b49";
  shape([[2,22],[29,10],[46,17],[19,30]],grass?"#a8b86e":"#c4a265");
  shape([[2,22],[19,30],[19,32],[2,24]],soil);
  shape([[19,30],[46,17],[46,19],[19,32]],grass?"#718755":"#836944");
  for(const [x,y] of [[11,21],[21,17],[30,13],[22,25],[32,20]]){
    g.save();g.translate(x,y);
    if(grass){
      shape([[-4,0],[-4,-6],[-1,-3],[0,-9],[2,-3],[5,-5],[2,1]],"#527343");
    }else if(kind==="grain" || kind==="maize"){
      line([[0,1],[0,-11]],"#59683a");
      shape([[-1,-3],[-5,-7],[-5,-10],[-1,-8],[0,-5],[2,-10],[5,-12],[4,-7],[1,-3]],kind==="grain"?"#edd088":"#728d42");
      shape([[-1,-6],[-2,-10],[0,-14],[2,-11],[1,-7]],kind==="grain"?"#e2b75e":"#e6bb65");
    }else if(kind==="flower"){
      line([[0,1],[0,-9]],"#4c7348");
      shape([[-4,-11],[-1,-9],[0,-12],[2,-9],[4,-11],[3,-6],[0,-5],[-3,-7]],"#b96761");
    }else if(kind==="fruit"){
      line([[0,1],[0,-7]],"#765940",2);
      shape([[-5,-5],[-6,-9],[-2,-13],[3,-13],[6,-9],[4,-5]],"#54764d");
      g.fillStyle="#cb9461";g.fillRect(1,-9,2,2);
    }else if(kind==="bulb"){
      shape([[-3,0],[-4,-3],[0,-6],[3,-3],[2,0]],"#e8ca85");
      line([[0,-5],[-2,-11],[0,-7],[2,-13]],"#577747");
    }else{
      const leaf=kind==="root"?"#678348":"#526f44";
      shape([[0,1],[-5,-4],[-4,-7],[0,-5],[1,-2],[2,-7],[6,-8],[5,-3]],leaf);
      if(kind==="potato")shape([[-1,-1],[-1,-5],[1,-8],[3,-5],[1,-1]],"#94a467");
    }
    g.restore();
  }
  cropSprites.set(kind,image);return image;
}
let lastCropCell=null;
function updateCropCard(){
  let key=null;
  if(selection?.cityView){
    const cell=selection.cityView.key;
    if(cell && /^-?\d+,-?\d+$/.test(cell))key=cell;
  }else if(selection && Number.isFinite(selection.x) && !$("district").hidden){
    key=hexIndex(selection.x,selection.y).join(",");
  }
  const index=key && asset("data/topo/crops.json"),record=index?.cells?.[key];
  $("cropCard").hidden=!record;
  if(!record){lastCropCell=null;return;}
  if(lastCropCell===record)return;
  lastCropCell=record;
  const [total,leader]=record;
  const hectares=m2=>m2<1000?"<0.1":(m2/10000).toLocaleString("en-GB",{maximumFractionDigits:1});
  $("cropArt").src=cropSprite(index.crops[leader][1]).toDataURL();
  const ranking=[];
  for(let i=1;i<record.length;i+=2){
    const share=record[i+1]*100/total;
    ranking.push([index.crops[record[i]][0],hectares(record[i+1])+" ha · "+(share<1?"<1":Math.round(share))+"%"]);
  }
  rows("cropRanking",ranking);
  $("cropSurvey").textContent=hectares(total)+" ha of registered crops and grassland in this hex · "+index.year+" survey";
}

function drawBoard(view){
  const grid=asset("data/district-grid.json");
  if(!grid)return;
  const [left,top]=point(bounds[0],bounds[3]);
  const {overview,metresPerPixel}=grid;
  ctx.drawImage(overview,left,top,overview.width*metresPerPixel*scale,overview.height*metresPerPixel*scale);
  const radius=hexRadius*scale;
  const detail=smoothFraction((radius-2)/11);
  const reliefAlpha=.58*(1-smoothFraction((radius-5)/13));
  if(reliefAlpha){
    ctx.save();ctx.globalAlpha=reliefAlpha;
    raster("data/topo/relief.webp",bounds);ctx.restore();
  }
  if(!detail)return;
  // At national scale, composite the surveyed districts in one draw. Crossfade
  // into individual sprites before the zoom-dependent street details appear.
  let spriteAlpha=detail;
  if(radius<12.5){
    const textureUrl="data/topo/district-texture.webp";
    const texture=asset(textureUrl);
    if(texture){
      spriteAlpha=detail*smoothFraction((radius-10)/2.5);
      ctx.save();
      ctx.globalAlpha=(detail-spriteAlpha)/(1-spriteAlpha);
      ctx.drawImage(texture,left,top,(bounds[2]-bounds[0])*scale,(bounds[3]-bounds[1])*scale);
      ctx.restore();
      if(!spriteAlpha)return;
    }else if(!failures.has(textureUrl))return;
  }
  ctx.save();ctx.globalAlpha=spriteAlpha;
  const density=asset("data/city-board/density.json");
  // Refresh provisional settlement blocks when their surveyed density arrives.
  if(grid.density!==density){
    for(const column of grid.columns)column.sprites.length=0;
    grid.density=density;
  }
  const fine=smoothFraction((radius-17)/24),size=radius*2.1;
  const cropOpacity=smoothFraction((radius-12)/12);
  const crops=cropOpacity && asset("data/topo/crops.json");
  for(const {col,first,ids,sprites} of grid.columns){
    const [x,y0]=hexCenter(col,first);
    if(x+hexRadius<view[0] || x-hexRadius>view[2])continue;
    const start=Math.max(0,Math.ceil((view[1]-1000-y0)/2000));
    const end=Math.min(ids.length-1,Math.floor((view[3]+1000-y0)/2000));
    for(let i=start;i<=end;i++){
      const id=Number(ids[i]);if(id===9)continue;
      const row=first+i,variant=districtVariant(col,row);
      let landscape;
      if(fine || !sprites[i] || (crops && id===6)){
        const cell=col+","+row;
        landscape=grid.terrain[cell];
        if(!sprites[i])sprites[i]=districtSprite(id,variant,landscape,cell,grid,density);
      }
      const [px,py]=point(x,y0+i*2000);
      ctx.drawImage(sprites[i],px-size/2,py-size/2,size,size);
      if(fine && ((id===6 && !landscape) || id===3 || id===1 || id===2 || landscape==="woodland")){
        ctx.save();ctx.translate(px,py);ctx.scale(radius/40,radius/40);
        ctx.globalAlpha=detail*fine*.74;
        if((id===6 && !landscape) || id===2){
          ctx.rotate((variant%3-1)*.36);
          ctx.strokeStyle=id===2?"#e5f3d9":"#5f805e";ctx.lineWidth=.85;
          ctx.beginPath();
          for(let j=0;j<5;j++){ctx.moveTo(-22+j*4,11+j*.7);ctx.lineTo(-8+j*4,21+j*.7);}
          ctx.stroke();
        }else if(id===3 || id===1){
          ctx.strokeStyle=id===1?"#685948":"#efe2bf";ctx.lineWidth=1.1;
          ctx.beginPath();ctx.moveTo(-30,9);ctx.lineTo(-13,15);ctx.lineTo(22,-6);ctx.stroke();
          for(let j=0;j<4;j++){
            ctx.fillStyle=id===1?(j%2?"#8b5945":"#546d70"):"#586b51";
            ctx.fillRect(-18+j*8,19-j*4,id===1?5:2,2);
          }
        }else{
          ctx.fillStyle="#445e44";
          for(let j=0;j<7;j++){ctx.beginPath();ctx.arc(-17+j*5,19-Math.abs(3-j)*2+(variant+j)%3,1.3,0,Math.PI*2);ctx.fill();}
        }
        ctx.restore();
      }
      if(crops && id===6 && (!landscape || landscape==="polder")){
        const record=crops.cells[col+","+row];
        if(record){
          const sprite=cropSprite(crops.crops[record[1]][1]);
          ctx.globalAlpha=spriteAlpha*cropOpacity;
          ctx.drawImage(sprite,px-radius*.49,py-radius*.34,radius*.98,radius*.66);
          ctx.globalAlpha=spriteAlpha;
        }
      }
    }
  }
  ctx.restore();
}

// Schematic city centres use the landmark coordinates so their buildings stay put during zoom.
const centreBuildings={
  village:[[-4,0,5,4],[2,-2,4,4],[2,4,5,3]],
  town:[[-7,-1,5,5],[0,-3,4,7],[6,0,5,4],[-3,4,5,4],[4,5,5,5]],
  city:[[-10,-2,6,6],[-4,-4,6,10],[3,-5,6,13],[10,-1,6,9],
        [-8,4,6,5],[-1,4,6,8],[6,6,6,6]],
  Leiden:[[-11,3,5,4],[12,2,4,5]],
  Gouda:[[-13,3,4,4],[13,2,4,4]],
  Sneek:[[-14,-3,4,4],[13,-4,4,5]],
  Hilversum:[[13,2,4,4]],
  Zwolle:[[-12,3,4,5],[12,3,4,4]],
  Arnhem:[[-13,-5,4,4],[12,3,4,6]],
  Middelburg:[[-12,2,4,5],[11,3,4,5]],
  Almere:[[11,-4,5,7]],
  "The Hague":[[-12,-1,5,5],[13,1,5,5]],
  Groningen:[[-10,1,5,5],[-5,3,5,7],[1,4,5,5]],
  Maastricht:[[-12,-5,5,6],[-7,-6,5,8],[13,1,5,6]],
  Leeuwarden:[[1,2,6,6],[8,3,6,5]],
  Amsterdam:[[-12,-1,5,7],[-7,-3,5,10],[-2,-5,5,8],[4,-6,5,10],[10,-7,5,7]],
  Utrecht:[[-9,0,6,6],[-4,3,5,5],[2,4,5,4],[8,3,5,6]],
  Eindhoven:[[-10,1,7,5],[-3,3,7,5],[4,4,7,5],[9,1,5,6]],
  Rotterdam:[
    [-15,-2,7,9],[-6,-5,7,18],[4,-6,8,22],[13,-3,6,12],
    [-13,4,7,5],[-4,3,7,12],[6,4,7,15],[14,6,5,6],[-5,9,7,4],[4,10,7,5]
  ],
  Delft:[
    [-10,-2,5,5],[-4,-3,5,6],[3,-5,5,5],
    [-11,3,5,4],[-5,4,5,5],[2,5,5,4],[8,4,5,5]
  ]
};
const centreStyles={
  village:{width:9,top:12,landmarkSlot:1}, town:{width:12,top:17,landmarkSlot:1}, city:{width:17,top:22,landmarkSlot:2},
  Leiden:{width:20,top:32}, Gouda:{width:18,top:27},
  Sneek:{width:20,top:25}, Hilversum:{width:20,top:31},
  Zwolle:{width:18,top:25}, Arnhem:{width:20,top:19},
  Middelburg:{width:17,top:31}, Almere:{width:20,top:19},
  "The Hague":{width:20,top:25}, Groningen:{width:17,top:35},
  Maastricht:{width:20,top:20}, Leeuwarden:{width:17,top:26},
  Amsterdam:{width:19,top:25}, Utrecht:{width:17,top:34}, Eindhoven:{width:19,top:26},
  Rotterdam:{width:21,top:30}, Delft:{width:17,top:34}
};
function settlementStyle(name,population){
  if(Object.hasOwn(centreBuildings,name) && !["city","town","village"].includes(name))return name;
  return population>=100000?"city":population>=5000?"town":"village";
}
function settlementDetail(style){
  return style==="village"?smoothFraction((hexRadius*scale-32)/28):1;
}
function centreSize(style){
  return Math.min(1.85,.30+scale*62)*(.72+.28*settlementDetail(style));
}
// Paths use the same isometric ground line as the centre buildings.
const centreLandmarks={
  church:{width:4,top:30,body:"M-4 0V-16L-3 -18V-20L0 -30L3 -20V-18L4 -16V1L0 3Z",
    roof:"M-3 -20L0 -30L3 -20L0 -18Z",detail:"M-2 -15L0 -16L2 -15V-12L0 -11L-2 -12Z M-1 0V-5Q0 -8 1 -5V1Z"},
  castle:{width:10,top:17,body:"M-10 -1V-16H-8V-14H-6V-17H-4V-10H4V-17H6V-14H8V-16H10V0L1 4Z",
    roof:"M-9 -10L-5 -9V0L-9 -1Z M5 -9L9 -10V0L5 2Z",detail:"M-2 2V-3Q0 -8 2 -3V3Z"},
  "water tower":{width:7,top:26,body:"M-4 1L-3 -13L-7 -16V-22L0 -26L7 -22V-16L3 -13L4 1L0 3Z",
    roof:"M-7 -22L0 -26L7 -22L0 -20Z M-7 -17L0 -15L7 -17V-15L0 -12L-7 -15Z",detail:"M-1 -10H1V-6H-1Z"},
  lighthouse:{width:6,top:27,body:"M-5 1L-2 -18H-4V-21H-2V-24L0 -27L3 -24V-21H5V-18H3L6 1L0 3Z",
    roof:"M-3 -24L0 -27L4 -24Z M-4 -21H5V-18H-4Z",detail:"M-3 -13L4 -12L4 -8L-4 -9Z"},
  station:{width:13,top:16,body:"M-12 -1V-7L-8 -10H-4V-12L0 -16L5 -12V-8H10L13 -5V1L1 4Z",
    roof:"M-12 -7L-8 -10H-4V-7Z M-5 -12L0 -16L6 -12L1 -10Z M5 -8H10L13 -5L5 -6Z",
    detail:"M-9 -4H-7V-1H-9Z M-5 -4H-3V0H-5Z M0 2V-4H3V2Z M7 -3H9V0H7Z"},
  stadium:{width:13,top:13,body:"M-13 -6L-7 -12L5 -13L13 -8V-2L7 3L-5 4L-13 0Z",
    roof:"M-11 -6L-6 -10L5 -11L11 -8L5 -3L-5 -2Z",detail:"M-7 -6L-3 -9L6 -8L2 -5Z"}
};
for(const glyph of Object.values(centreLandmarks)){
  for(const key of ["body","roof","detail"])glyph[key]=new Path2D(glyph[key]);
}
function landmarkScale(style,glyph){
  const maxHeightScale=style==="village"?.49:style==="town"?.66:.85;
  return Math.min(maxHeightScale,centreStyles[style].width*.53/glyph.width);
}
function centreTop(city,glyph){
  const style=city.style;
  const buildings=centreStyles[style].top*(style==="city" || style==="town"?1.45:1);
  if(!glyph || centreStyles[style].landmarkSlot===undefined)return buildings;
  const slot=centreBuildings[style][centreStyles[style].landmarkSlot];
  return Math.max(buildings,(glyph.top+1)*landmarkScale(style,glyph)*settlementDetail(style)-slot[1]);
}
// These shapes share the city marker's base, hit target and draw order.
const cityScenes={
  Leiden:[
    ["#a28060","M-7 3L-4 -18L3 -20L8 1L0 5Z"],
    ["#595650","M-6 -18Q-1 -27 4 -20L6 -17L0 -16Z"],
    ["#ede0b4","M-8 -8L6 -10L8 -8L-7 -5Z"],
    ["#49493e","M-1 -19L-14 -29L-12 -32L1 -20L14 -30L16 -28L2 -18L14 -6L12 -4L0 -17L-13 -6L-15 -8Z"],
    ["#f1e8cc","M-13 -29L-12 -30L-2 -21ZM3 -20L13 -28L14 -28ZM2 -17L12 -7L12 -6ZM-3 -16L-13 -8L-13 -9Z"]
  ],
  Gouda:[
    ["#bba183","M-11 0V-12L0 -19L12 -15V1L0 5Z"],
    ["#9a5344","M-11 -12L-4 -21L8 -22L13 -15L0 -11Z"],
    ["#e1cfaa","M-11 0V-14H-9V-17H-7V-19H-5V-22H-3V-19H-1V-16H1V3Z"],
    ["#596867","M-11 -13L-10 -23L-8 -14ZM-1 -15L0 -27L2 -15ZM9 -16L10 -24L12 -15Z"],
    ["#6e594a","M-9 -9H-7V-5H-9ZM-5 -9H-3V-5H-5ZM-7 1V-2Q-6 -7 -4 -3V2Z"]
  ],
  Sneek:[
    ["#47828c","M-19 2L5 -6L20 1L-3 11Z"],
    ["#976447","M-12 5V-9L11 -14V-2L7 0Q3 -15 -3 3L-9 6Z"],
    ["#bc8763","M-13 3V-13L-9 -15L-6 -13V3L-10 5ZM6 -2V-17L10 -19L14 -17V-2L10 0Z"],
    ["#43595b","M-15 -13L-10 -22L-4 -13L-9 -11ZM4 -17L10 -25L16 -17L10 -15ZM-6 -10L5 -14L8 -11L-6 -7Z"],
    ["#574837","M-11 -9H-9V-5H-11ZM9 -13H11V-9H9Z"]
  ],
  Hilversum:[
    ["#b59a72","M-17 1V-6L-5 -10L14 -7V1L0 6Z"],
    ["#eadfc5","M-18 -6L-4 -11L16 -7L1 -2ZM-12 -11L-2 -15L10 -12L0 -8Z"],
    ["#8b7b62","M-10 -9V-12L0 -8L9 -11V-6L0 -3Z"],
    ["#cdbb92","M-6 -7V-29L-2 -31L2 -29V-6L-2 -4Z"],
    ["#736c5c","M-2 -25L1 -26V-8L-2 -7ZM-5 -26H-4V-20H-5Z"],
    ["#ede4cf","M-7 -29L-2 -31L3 -29L-2 -27Z"],
    ["#526165","M-14 -4L-3 -1V1L-14 -2ZM2 0L12 -3V-1L2 2Z"]
  ],
  Zwolle:[
    ["#a3694b","M-12 1V-13L-7 -15L8 -14L13 -12V2L1 5Z"],
    ["#574f49","M-12 -13L-4 -21L7 -18L13 -12L-1 -10Z"],
    ["#b9825c","M-12 2V-14L-7 -16L-5 -14V3ZM6 3V-15L11 -17L13 -15V1Z"],
    ["#48565b","M-14 -14L-9 -24L-4 -14L-8 -12ZM4 -15L10 -25L15 -15L10 -13Z"],
    ["#524235","M-3 4V-2Q0 -11 4 -3V3Z"]
  ],
  Arnhem:[
    ["#528392","M-20 1L0 -7L20 1L1 12Z"],
    ["#4d6265","M-18 2Q-8 -20 3 -18Q12 -17 18 -8L16 -7Q9 -16 3 -16Q-8 -16 -15 2Z"],
    ["#789497","M-10 -7L-9 -9V0L-10 1ZM-4 -13H-3V-1H-4ZM3 -16H4V-3H3ZM10 -14H11V-5H10Z"],
    ["#b3b4a1","M-19 2L17 -9L20 -7L-16 5Z"],
    ["#525b54","M-16 5L20 -7V-4L-16 8Z"]
  ],
  Middelburg:[
    ["#b38d73","M-13 1V-12L0 -17L12 -11V1L0 5Z"],
    ["#9c4939","M-14 -12L-6 -21L6 -18L13 -11L0 -9Z"],
    ["#d9c4a0","M-3 1V-20H-2V-25H2V-20H4V2ZM-12 -11L-11 -16L-9 -13L-8 -16L-6 -12L-4 -15L-3 -10Z"],
    ["#495b57","M-4 -24L0 -31L4 -24L0 -22Z"],
    ["#775f50","M-10 -5H-8V0H-10ZM-6 -6H-4V-2H-6ZM0 -17H2V-13H0ZM6 -6H8V-1H6Z"]
  ],
  Almere:[
    ["#4e8290","M-20 1L4 -8L20 1L1 12Z"],
    ["#e0d9c5","M-16 2V-7L5 -12L16 -8V0L-5 7Z"],
    ["#728b90","M-15 -5L-6 -2V4L-15 1ZM-4 -2L15 -7V-1L-4 5Z"],
    ["#ede7d3","M-12 -6V-14L-3 -17L5 -13V-6L-4 -3Z"],
    ["#afb5aa","M-3 -10L5 -13V-6L-3 -3Z"]
  ],
  "The Hague":[
    ["#579098","M-19 4L6 -3L19 2L-5 11Z"],
    ["#ae8264","M-12 0V-10L-6 -16L7 -13L12 -7V1L0 4Z"],
    ["#53656a","M-12 -10L-6 -18L7 -15L12 -7L0 -10Z"],
    ["#e0c3a0","M-5 2V-10L0 -17L6 -10V0L0 3Z"],
    ["#9a735b","M-8 1V-13H-4V2ZM5 0V-13H9V0Z"],
    ["#495e64","M-10 -13L-6 -24L-2 -13ZM3 -13L7 -23L11 -13Z"],
    ["#53483f","M-2 2V-3Q0 -7 2 -3V2Z"]
  ],
  Groningen:[
    ["#8b7460","M1 3V-15H2V-22H4V-27H5V-30H8V-27H10V-22H12V-15H13V0L7 4Z"],
    ["#d9c39c","M2 -14L7 -12V2L2 0ZM3 -21L7 -19V-14L3 -15Z"],
    ["#517064","M2 -22L4 -25H10L12 -22L7 -20ZM4 -27L6 -31L7 -35L9 -30L10 -27L7 -25Z"],
    ["#494843","M4 -11H5.5V-5H4ZM8 -18H10V-15H8Z"]
  ],
  Maastricht:[
    ["#4c8693","M-20 1L0 -7L20 1L1 12Z"],
    ["#665c4d","M-17 -3L17 -12V-1L14 0Q12 -12 8 2L5 3Q3 -9 -1 5L-4 6Q-6 -6 -10 8L-16 9Z"],
    ["#ddc9a5","M-18 -5L16 -14L19 -12L-15 -2Z"],
    ["#b59d7e","M-15 -2L19 -12V-10L-15 0Z"]
  ],
  Leeuwarden:[
    ["#886956","M-11 0L-14 -24L-3 -26L1 -24L3 0L-4 4Z"],
    ["#c59c74","M-11 0L-13 -23L-6 -21L-4 3Z"],
    ["#ddc7a2","M-14 -24L-3 -26L1 -24L-6 -21Z"],
    ["#504c44","M-12 -19L-10 -18L-9 -12L-11 -13ZM-8 -18L-6 -17L-5.5 -11L-7.5 -12ZM-4 -19L-2 -20L-1 -13L-3 -12Z"]
  ]
};
for(const layers of Object.values(cityScenes)){
  for(const layer of layers)layer[1]=new Path2D(layer[1]);
}
function drawCentre(name,x,y,size,population,glyph,variant=0,pen=ctx,detail=settlementDetail(name)){
  pen.save();pen.translate(x,y);pen.scale(size,size);
  function face(points,colour){
    pen.beginPath();points.forEach(([px,py],i)=>i?pen.lineTo(px,py):pen.moveTo(px,py));
    pen.closePath();pen.fillStyle=colour;pen.fill();
  }
  const towers=name==="Rotterdam" || name==="city";
  const wide=centreStyles[name].width;
  if(detail>0){
    pen.save();pen.globalAlpha*=detail;
    face([[-wide,2],[-2,-wide*.5],[wide,0],[wide,wide*.35],[1,wide*.72],[-wide,wide*.4]],"#82916e");
    face([[-wide+2,3],[-1,-wide*.4],[wide-1,1],[1,wide*.6]],"#ceb88d");
    if(name!=="Delft"){
      // The light paving and dark front edge separate a settlement from neighbouring district art.
      face([[-wide,2],[-2,-wide*.48],[wide,0],[1,wide*.61]],"#ead9ac");
      pen.strokeStyle="#fff0ca";pen.lineWidth=1.35;pen.lineJoin="round";pen.stroke();
      face([[-wide,3],[1,wide*.64],[wide,1],[wide,3],[1,wide*.82],[-wide,5]],"#42574f");
    }
    pen.restore();
  }
  if(name==="Delft"){
    // The Markt leaves open paving beside the Nieuwe Kerk's slender clock tower.
    face([[-15,2],[-1,-6],[15,0],[1,8]],"#ede0bb");
    face([[-15,3],[0,9],[15,2],[14,4],[0,11],[-15,5]],"#477579");
  }
  for(const [ink,path] of cityScenes[name] || []){pen.fillStyle=ink;pen.fill(path);}
  if(name==="Amsterdam"){
    face([[-18,4],[13,-6],[18,-3],[-13,9]],"#3b7882");
    face([[-16,9],[17,-2],[18,0],[-13,11]],"#d6bf91");
  }else if(name==="Utrecht"){
    // Dom Tower: broad lower stage, an open belfry and an octagonal lantern.
    face([[-2,1],[-2,-17],[0,-19],[0,-25],[2,-26],[2,-29],[5,-34],
          [8,-29],[8,-26],[10,-25],[10,-19],[12,-17],[12,0],[5,3]],"#645849");
    face([[0,-17],[5,-15],[5,1],[0,0]],"#d2b88e");
    face([[1,-24],[5,-22],[5,-17],[1,-19]],"#ddc79e");
    face([[3,-28],[5,-30],[7,-28],[7,-25],[3,-25]],"#acb6a4");
    pen.fillStyle="#4a4741";pen.fillRect(2,-14,1.5,6);pen.fillRect(6,-22,2,4);
  }else if(name==="Eindhoven"){
    // Factory roof and brick stacks recall the city's industrial skyline.
    for(const [x,h] of [[-8,20],[0,26]]){
      face([[x-2,-1],[x-1.6,-h],[x+1.6,-h],[x+2,0]],"#925a40");
      pen.fillStyle="#dbc6a0";pen.fillRect(x-2,-h,4,1.6);
    }
    face([[-14,-3],[-14,-10],[-9,-13],[-9,-10],[-4,-13],[-4,-10],
          [1,-13],[1,-10],[6,-13],[6,-3]],"#796454");
  }
  const generic=name==="village" || name==="town" || name==="city";
  const baseline=name==="city"?100000:name==="town"?5000:1000;
  const heightScale=generic?Math.max(.7,Math.min(1.45,.82+.16*Math.log2(Math.max(1,population)/baseline))):1;
  const landmarkLot=centreBuildings[name][centreStyles[name].landmarkSlot];
  for(const lot of centreBuildings[name]){
    const [lotX,by,w,baseHeight]=lot;
    const bx=generic && variant%2?-lotX:lotX;
    if(glyph && lot===landmarkLot){
      // Build the landmark on one lot. Foreground roofs are painted in front of it.
      if(detail===0)continue;
      const ratio=landmarkScale(name,glyph);
      pen.save();pen.globalAlpha*=detail;pen.translate(bx,by);pen.scale(ratio,ratio*detail);
      pen.strokeStyle="#f1e4c9";pen.lineWidth=1.3;pen.lineJoin="round";pen.stroke(glyph.body);
      pen.fillStyle="#c8a07b";pen.fill(glyph.body);
      pen.fillStyle="#3f5660";pen.fill(glyph.roof);
      pen.fillStyle=glyph===centreLandmarks.lighthouse?"#a84f3b":glyph===centreLandmarks.stadium?"#839658":"#524336";
      pen.fill(glyph.detail);pen.restore();continue;
    }
    const h=baseHeight*heightScale*(.72+.28*detail)*(generic?1-((Math.abs(lotX)+variant)%3)*.10:1);
    const left=bx-w/2,right=bx+w/2,top=by-h,depth=w*.42;
    face([[left,top],[right,top+2],[right,by+2],[left,by]],towers?"#719598":generic?["#bb7856","#ad795e","#be8966","#a97758"][variant]:"#bb7856");
    face([[right,top+2],[right+depth,top],[right+depth,by],[right,by+2]],towers?"#405e64":"#805442");
    if(towers){
      face([[left,top],[left+depth,top-2],[right+depth,top],[right,top+2]],"#d5d1b3");
      pen.fillStyle="#c7d7c6";
      for(let row=top+3;row<by-1;row+=3)pen.fillRect(left+1,row,w*.55,.85);
    }else{
      face([[left,top],[bx,top-4],[right,top+2]],"#d19a70");
      face([[bx,top-4],[bx+depth,top-6],[right+depth,top],[right,top+2]],"#6c5045");
      if(name==="Amsterdam"){
        pen.fillStyle="#b98462";pen.fillRect(bx-1.9,top-4,3.8,3);
        pen.fillRect(bx-1,top-6,2,3);
        pen.fillStyle="#eeddb7";pen.fillRect(bx-1.5,top+1,1,1.7);pen.fillRect(bx+.5,top+1,1,1.7);
      }
      if(name!=="Delft" && detail>0){
        pen.save();pen.globalAlpha*=detail;pen.beginPath();pen.moveTo(left,top);pen.lineTo(bx,top-4);pen.lineTo(bx+depth,top-6);
        pen.strokeStyle="#fff0ce";pen.lineWidth=1.05;pen.stroke();pen.restore();
      }
      pen.fillStyle="#574f45";pen.fillRect(bx-1,by-2,1.4,2.4);
    }
  }
  if(name==="Delft"){
    pen.strokeStyle="#f1e4c9";pen.lineWidth=1.6;pen.lineJoin="round";
    const tower=[[2,0],[2,-14],[3,-15],[3,-22],[5,-24],[7,-33],[9,-24],
      [11,-22],[11,-15],[12,-14],[12,0],[7,3]];
    face(tower,"#514940");pen.stroke();
    face([[3,-14],[7,-12],[7,1],[3,-1]],"#d5b894");
    face([[7,-12],[11,-14],[11,-1],[7,1]],"#95785e");
    face([[4,-21],[7,-19],[7,-13],[4,-15]],"#dcc8a4");
    face([[7,-19],[10,-21],[10,-15],[7,-13]],"#997d63");
    face([[3,-22],[7,-33],[7,-20]],"#42606b");
    face([[7,-33],[11,-22],[7,-20]],"#283e46");
    pen.fillStyle="#3c4849";pen.beginPath();pen.arc(5.5,-17.2,1.35,0,Math.PI*2);pen.fill();
    pen.fillStyle="#fff0c1";pen.fillRect(5.2,-18.1,.65,1.2);
  }
  pen.restore();
}
