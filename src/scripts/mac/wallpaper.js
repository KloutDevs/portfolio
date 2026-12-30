// Original wallpaper: the Momotombo volcano over Lake Managua, by day and at night.
export function wallpaper(light,w=1600,h=1000){
  const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');
  let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
  const grad=(y0,y1,stops)=>{const l=g.createLinearGradient(0,y0,0,y1);stops.forEach((s,i)=>l.addColorStop(i/(stops.length-1),s));return l};
  const P=light?{sky:['#2f7fd0','#86c2ea','#f6d9b0'],orb:'#fff6dc',halo:'#ffe7b055',far:'#7d9cc4',peak:'#5d6f9e',mid:'#3e6f73',lake:['#8fc4dc','#2f6f94','#1d4c6e'],near:'#1d4a3c',front:'#123329'}
               :{sky:['#070a1f','#1d2050','#7a3f66'],orb:'#eef0ff',halo:'#8f9bff33',far:'#2b2c58',peak:'#1b1c3e',mid:'#151a36',lake:['#3a3566','#141a3d','#0a0f26'],near:'#0b1126',front:'#060a17'};
  const H=h*.62;
  g.fillStyle=grad(0,H,P.sky);g.fillRect(0,0,w,h);
  if(!light)for(let i=0;i<220;i++){g.fillStyle=`rgba(255,255,255,${.25+rnd()*.6})`;g.fillRect(rnd()*w,rnd()*H*.75,rnd()<.06?3:1.6,1.6)}
  const sx=w*.76,sy=h*(light?.2:.17),r=h*.045;
  const halo=g.createRadialGradient(sx,sy,r*.5,sx,sy,r*5);halo.addColorStop(0,P.halo);halo.addColorStop(1,'#0000');g.fillStyle=halo;g.fillRect(sx-r*5,sy-r*5,r*10,r*10);
  g.fillStyle=P.orb;g.beginPath();g.arc(sx,sy,r,0,7);g.fill();
  const ridge=(color,base,amp,step)=>{g.fillStyle=color;g.beginPath();g.moveTo(0,h);let y=base;for(let x=0;x<=w+step;x+=step){y+=(rnd()-.5)*amp;y+= (base-y)*.3;g.lineTo(x,y)}g.lineTo(w,h);g.fill()};
  ridge(P.far,H-h*.07,h*.06,w/26);
  const vx=w*.36,top=h*.24;
  g.fillStyle=P.peak;g.beginPath();g.moveTo(vx-w*.3,H);g.bezierCurveTo(vx-w*.14,H-h*.1,vx-w*.07,top+h*.1,vx-w*.022,top);g.lineTo(vx-w*.008,top+h*.012);g.lineTo(vx+w*.006,top-h*.004);g.lineTo(vx+w*.024,top+h*.006);g.bezierCurveTo(vx+w*.075,top+h*.12,vx+w*.16,H-h*.08,vx+w*.3,H);g.fill();
  for(let i=0;i<26;i++){const t=i/26;g.fillStyle=`rgba(${light?'255,255,255':'170,150,200'},${.3*(1-t)})`;g.beginPath();g.arc(vx+t*t*w*.17+(rnd()-.5)*18,top-t*h*.13+(rnd()-.5)*14,7+t*38,0,7);g.fill()}
  ridge(P.mid,H-h*.012,h*.022,w/48);
  g.fillStyle=grad(H,h,P.lake);g.fillRect(0,H,w,h-H);
  for(let i=0;i<420;i++){const y=H+rnd()**1.7*(h-H),near=(y-H)/(h-H),x=rnd()<.35?sx+(rnd()-.5)*w*.14*(1+near):rnd()*w;g.fillStyle=rnd()<.6?(light?'#ffffff38':'#cfd4ff24'):'#00000022';g.fillRect(x,y,10+near*90*rnd(),1+near*3)}
  const shore=(x0,x1,y,color)=>{g.fillStyle=color;g.beginPath();g.moveTo(x0,h);for(let x=x0;x<=x1;x+=14){const t=(x-x0)/(x1-x0),e=x0?t:1-t;g.lineTo(x,h-(h-y)*e**1.6-rnd()*16)}g.lineTo(x1,h);g.fill()};
  shore(0,w*.46,h*.8,P.near);shore(w*.62,w,h*.83,P.front);
  return c;
}
