import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
// ---- skyblock landscape: every texture and block is generated here, one merged mesh per texture
export function createLandscape(scene,cam){
 const root=new THREE.Group(),TAU=Math.PI*2;scene.add(root);
 const hash=(x,y,z=0)=>{let h=Math.imul(x|0,374761393)^Math.imul(y|0,668265263)^Math.imul(z|0,1274126177);h=Math.imul(h^h>>>13,1103515245);return((h^h>>>16)>>>0)/4294967296};
 const smooth=(x,z,seed)=>{const i=Math.floor(x),k=Math.floor(z),f=x-i,g=z-k,u=f*f*(3-2*f),v=g*g*(3-2*g);return(hash(i,k,seed)*(1-u)+hash(i+1,k,seed)*u)*(1-v)+(hash(i,k+1,seed)*(1-u)+hash(i+1,k+1,seed)*u)*v};
 // 16x16 pixel textures; paint(x,y,r) returns [r,g,b,a?], y grows downwards
 const rgb=h=>[h>>16&255,h>>8&255,h&255],shade=(h,k)=>rgb(h).map(v=>v*k);let seed=1;
 const pixels=paint=>{const s=seed++,c=document.createElement('canvas');c.width=c.height=16;const g=c.getContext('2d'),d=g.createImageData(16,16);
  for(let y=0;y<16;y++)for(let x=0;x<16;x++){const q=paint(x,y,hash(x,y,s),s);d.data.set([q[0],q[1],q[2],q[3]??255],(y*16+x)*4)}
  g.putImageData(d,0,0);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.NearestFilter;t.anisotropy=4;return t};
 const step=(r,a,b)=>a+(b-a)*Math.floor(r*4)/3;
 const dirt=(x,y,r)=>shade(r>.93?0x9a8a78:0x86603f,step(r,.82,1.1)),stone=(x,y,r,s)=>shade(0x85878c,step(r,.93,1.03)*(hash(x>>2,y>>1,s)>.6?.9:1.02));
 const ore=(a,b)=>(x,y,r,s)=>{const n=hash(x>>1,y>>1,s+50);return n>.76&&x>1&&y>1&&x<14&&y<14?shade(r>.5?a:b,1):stone(x,y,r,s)};
 const cap=(top,k)=>(x,y,r,s)=>y<2+Math.floor(hash(x,0,s)*3)?shade(top,step(r,.84,1.08)*k):dirt(x,y,r);
 const plank=h=>(x,y,r,s)=>{const row=y>>2;return shade(h,(y%4===3?.68:(x+row*7)%16===0?.74:1)*step(r,.95,1.04)*(.93+hash(row,1,s)*.12))};
 const stem=(on,w)=>(x,y,r)=>on(x,y,r)||(Math.abs(x-7.5)<w&&y>7?shade(0x4f8a35,step(r,.85,1.1)):[80,130,50,0]);
 const petal=(h,heart)=>stem((x,y)=>{const d=Math.abs(x-7.5)+Math.abs(y-5.5);return d<1.5?rgb(heart):d<3.5?rgb(h):null},1);
 const TEX={
  grass:pixels((x,y,r)=>shade(0x76b34c,step(r,.84,1.08))),grass_side:pixels(cap(0x76b34c,.96)),dirt:pixels(dirt),stone:pixels(stone),
  cobble:pixels((x,y,r,s)=>{const row=y>>2,o=(x+(row%2)*3)%16;return y%4===3||o%6===5?shade(0x5d5f64,step(r,.9,1.05)):shade(0x94969b,step(r,.94,1.06)*(.88+hash(row,(o/6)|0,s)*.2))}),
  mossy:pixels((x,y,r,s)=>smooth(x/4,y/4,s)>.55?shade(0x5f8a3c,step(r,.82,1.1)):stone(x,y,r,s)),
  brick:pixels((x,y,r,s)=>{const row=y>>3,o=(x+row*8)%16;return y%8===7||o===15?shade(0x55575c,step(r,.95,1.05)):shade(0x8d8f94,step(r,.94,1.04)*(y%8===0||o===0?1.12:1))}),
  coal:pixels(ore(0x2c2d31,0x3d3e44)),gold:pixels(ore(0xf4c93a,0xffe680)),gem:pixels(ore(0x3fd0c4,0x9df5ea)),
  sand:pixels((x,y,r)=>shade(0xe3d29a,step(r,.93,1.03))),snow:pixels((x,y,r)=>shade(0xf3f8ff,step(r,.95,1.01))),snow_side:pixels(cap(0xf3f8ff,1)),
  bark:pixels((x,y,r,s)=>shade(0x6d4d2c,(hash(x,y>>2,s)>.62?.72:1)*step(r,.92,1.06))),rings:pixels((x,y,r)=>{const d=Math.max(Math.abs(x-7.5),Math.abs(y-7.5))|0;return d>6?shade(0x6d4d2c,step(r,.9,1.05)):shade(0xb8925a,d%2?.82:1.02)}),
  leaf:pixels((x,y,r)=>r>.86?[52,92,38,0]:shade(0x4f9238,step(r/.86,.66,1.14))),pine:pixels((x,y,r)=>r>.88?[40,76,58,0]:shade(0x3f7a5c,step(r/.88,.68,1.12))),bloom:pixels((x,y,r)=>r>.87?[190,110,150,0]:shade(0xf0a3c4,step(r/.87,.8,1.08))),
  cactus:pixels((x,y,r)=>x%5===2?shade(0x3f7a34,1):y%5===1&&x%5===0?rgb(0xe8edc4):shade(0x5fa348,step(r,.92,1.05))),
  planks:pixels(plank(0xb58a52)),dark:pixels(plank(0x6b4526)),
  soil:pixels((x,y,r)=>shade(0x5b3c25,(y%4<2?.72:1.04)*step(r,.92,1.06))),
  iron:pixels((x,y,r)=>shade(0x4b4f58,step(r,.9,1.08))),lamp:pixels((x,y,r)=>x<1||y<1||x>14||y>14?shade(0x9a6428,1):shade(0xffc668,step(r,.85,1.08))),
  tuft:pixels((x,y,r,s)=>y>15-Math.floor(4+hash(x,3,s)*10)&&x%2===0?shade(0x6aa544,step(r,.78,1.1)):[106,165,68,0]),
  wheat:pixels((x,y,r,s)=>x%4<2&&y>1+Math.floor(hash(x>>2,2,s)*4)?shade(y<8?0xe6be4c:0xa9a23e,step(r,.8,1.08)):[190,165,70,0]),
  poppy:pixels(petal(0xd63c34,0x3a1a16)),daisy:pixels(petal(0xf7f7f2,0xf0c040)),blue:pixels(petal(0x5a86e8,0xe8eefc)),
  water:pixels((x,y,r,s)=>shade(0x3f8ae0,.86+.34*smooth(x/4,y/2.7,s)+(r>.95?.25:0))),fall:pixels((x,y,r,s)=>shade(hash(x,y>>2,s)>.78?0xbfe2ff:0x4d97e8,.86+hash(x,1,s)*.24)),
  ...Object.fromEntries([0xff5a1f,0xffc530,0x2ec4b6,0x6a3df0].map((h,i)=>['sail'+i,pixels((x,y,r)=>shade(h,(x%8===7||y%8===7?.86:1)*step(r,.96,1.04)))])),
  wool:pixels((x,y,r)=>shade(0xf1ece0,step(r,.88,1.02))),skin:pixels((x,y,r)=>shade(0xc9a88c,step(r,.94,1.04)))};
 const CUT=new Set(['leaf','pine','bloom','tuft','wheat','poppy','daisy','blue']),FLAT=new Set(['tuft','wheat','poppy','daisy','blue']);
 // which texture goes on [top, side, bottom]
 const FACES={grass:['grass','grass_side','dirt'],snow:['snow','snow_side','dirt'],white:['snow','snow','snow'],log:['rings','bark','rings'],soil:['soil','dirt','dirt']};
 const buckets={};const bucket=t=>buckets[t]??={p:[],n:[],u:[],c:[],i:[]};
 const quad=(t,ps,n,us,cs,flip)=>{const b=bucket(t),o=b.p.length/3;ps.forEach((q,i)=>{b.p.push(...q);b.n.push(...n);b.u.push(...us[i]);b.c.push(...cs[i])});b.i.push(...(flip?[1,2,3,1,3,0]:[0,1,2,0,2,3]).map(i=>i+o))};
 const DIRS=[[[1,0,0],[0,0,-1],[0,1,0]],[[-1,0,0],[0,0,1],[0,1,0]],[[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[-1,0,0],[0,1,0]],[[0,1,0],[1,0,0],[0,0,-1]],[[0,-1,0],[1,0,0],[0,0,1]]],CORNERS=[[-1,-1],[1,-1],[1,1],[-1,1]],UVS=[[0,0],[1,0],[1,1],[0,1]];
 const world=new Map(),key=(x,y,z)=>x+','+y+','+z,at=(x,y,z)=>world.get(key(x,y,z)),put=(x,y,z,t)=>world.set(key(x,y,z),t),solid=(x,y,z)=>{const t=at(x,y,z);return t&&!CUT.has(t)};
 // free box from corner to corner, used for props thinner than one block
 const box=(t,x0,y0,z0,x1,y1,z1,k=1)=>{const c=[(x0+x1)/2,(y0+y1)/2,(z0+z1)/2],h=[(x1-x0)/2,(y1-y0)/2,(z1-z0)/2];for(const [n,u,v] of DIRS){const l=a=>Math.abs(a[0]*h[0]+a[1]*h[1]+a[2]*h[2]);
  quad(t,CORNERS.map(([a,b])=>c.map((q,i)=>q+h[i]*(n[i]+u[i]*a+v[i]*b))),n,UVS.map(([a,b])=>[a*2*l(u),b*2*l(v)]),Array(4).fill([k,k,k]))}};
 // islands: bumpy top, tapered rock below
 const tops=new Map(),top=(x,z)=>tops.get(x+','+z);
 function island({x:cx,z:cz,y,rx,rz,deep,skin='grass',fill='dirt',hill=()=>0,seed:s=1,keep}){
  for(let x=Math.floor(cx-rx-2);x<=cx+rx+2;x++)for(let z=Math.floor(cz-rz-2);z<=cz+rz+2;z++){
   const d=(Math.abs((x-cx)/rx)**2.5+Math.abs((z-cz)/rz)**2.5)**.4+(smooth(x/3.2,z/3.2,s)-.5)*.34;if(d>1)continue;
   const h=y+(keep?.(x,z)??Math.round(hill(x-cx,z-cz,d)+(smooth(x/4.5,z/4.5,s+9)-.5)*2.4-(d>.86?1:0)));
   const low=Math.min(h-1,Math.round(y-1-deep*(1-d)**.75*(.72+smooth(x/2.6,z/2.6,s+5)*.56)-hash(x,z,s)*1.6));
   for(let j=h;j>=low;j--){const r=hash(x*7+j,z*5-j,s),depth=h-j;let t=depth===0?skin:depth<3-(hash(x,z,s+2)>.6)?fill:'stone';
    if(t==='stone'&&r>.9)t=r>.985?'gem':r>.965?'gold':r>.93?'coal':'mossy';
    if(skin==='snow'){const line=y+9+smooth(x/2.4,z/2.4,s+7)*5;t=j>line?'white':h<y+4?(depth?depth<3?'dirt':t:'grass'):depth||h<line-3?t==='snow'?'stone':t:t}put(x,j,z,t)}
   tops.set(x+','+z,h)}}
 function tree(x,z,tall=5,leaves='leaf'){const b=top(x,z);if(b===undefined)return;put(x,b,z,'dirt');
  if(leaves==='pine'){for(let j=2;j<=tall+2;j++){const r=j>tall+1?0:(tall+2-j)%2?1:Math.min(2,1+((tall+2-j)>>1));for(let a=-r;a<=r;a++)for(let c=-r;c<=r;c++)if(Math.abs(a)+Math.abs(c)<=r+(r>1?1:0))put(x+a,b+j,z+c,'pine')}}
  else for(let j=tall-2;j<=tall+1;j++){const r=j>=tall?1:2;for(let a=-r;a<=r;a++)for(let c=-r;c<=r;c++)if(!(Math.abs(a)===r&&Math.abs(c)===r&&(j===tall+1||hash(x+a,j,z+c)>.45)))put(x+a,b+j,z+c,leaves)}
  for(let j=1;j<=tall;j++)put(x,b+j,z,'log')}
 // home island: the garage floor is x -7.5..7.5, z -6.5..6.5, top at y 0
 const gap=(x,z)=>Math.max(-8-x,x-8,-7-z,z-7,0);
 island({x:1,z:1,y:-2,rx:16.5,rz:15,deep:15,seed:3,keep:(x,z)=>gap(x,z)<1.5?0:undefined,hill:(x,z,d)=>(z<-9||x<-11)&&d<.9?1.6:0});
 for(let x=-7;x<=7;x++)for(let z=-6;z<=6;z++)put(x,-1,z,'void');
 for(let x=-8;x<=7;x++)put(x,-1,-7,'brick');for(let z=-7;z<=6;z++)put(-8,-1,z,'brick');
 // stream that leaves the island on the front right
 const lip=12,bed=[10,11,12];for(const x of bed)for(let z=2;z<20;z++){const h=top(x,z);if(z>lip){for(let j=-24;j<4;j++)world.delete(key(x,j,z));tops.delete(x+','+z)}else{for(let j=-1;j<=(h??-2);j++)world.delete(key(x,j,z));world.delete(key(x,-2,z));for(let j=-3;j>-6;j--)if(!at(x,j,z))put(x,j,z,'stone');put(x,-3,z,'sand');tops.delete(x+','+z)}}
 for(let z=2;z<=lip;z++)for(const x of[9,13]){const h=top(x,z)??-2;for(let j=h;j>-2;j--)world.delete(key(x,j,z));put(x,-2,z,hash(x,z)>.5?'cobble':'sand');put(x,-3,z,at(x,-3,z)||'stone');tops.delete(x+','+z)}
 // path and steps from the garage to the front edge
 for(let z=7;z<=14;z++)for(const x of[2,3,4]){const h=top(x,z);if(h===undefined)continue;for(let j=h;j>-2;j--)world.delete(key(x,j,z));put(x,-2,z,hash(x,z,4)>.25?'cobble':'mossy');tops.delete(x+','+z)}
 box('planks',1.5,-1,6.5,4.5,-.5,7.1);
 // vegetable patch
 for(let x=-7;x<=-2;x++)for(let z=9;z<=12;z++){if(top(x,z)===undefined)continue;for(let j=1;j>-2;j--)world.delete(key(x,j,z));put(x,-2,z,'soil');tops.delete(x+','+z);put(x,-1,z,'wheat')}
 tree(12,-7,6);tree(8,-13,5);tree(-12,-8,6);tree(-12,4,5,'bloom');tree(15,-1,5);
 // neighbours, placed by distance from the camera and offset to the right of the view
 const spot=(ahead,right)=>[Math.round(18-.62*ahead+.79*right),Math.round(23-.79*ahead-.62*right)];
 const far1=(ahead,right,o)=>{const [x,z]=spot(ahead,right);island({x,z,...o});return[x,z]};
 const [ax,az]=far1(44,25,{y:-3,rx:5,rz:5,deep:7,seed:11,skin:'sand',fill:'sand'});for(const [a,c,h] of[[1,-1,3],[-2,1,2]]){const b=top(ax+a,az+c);if(b!==undefined)for(let j=1;j<=h;j++)put(ax+a,b+j,az+c,'cactus')}
 const [bx,bz]=far1(40,-25,{y:-6,rx:5,rz:5,deep:8,seed:21});tree(bx,bz,5,'bloom');
 const [sx,sz]=far1(122,14,{y:-6,rx:21,rz:17,deep:24,seed:31,skin:'snow',fill:'stone',hill:(x,z)=>Math.max(0,24-Math.hypot(x,z)*1.75)*(.62+smooth(x/3.4+9,z/3.4+9,77)*.62)+Math.max(0,11-Math.hypot(x+9,z-3)*1.7)});
 for(const [a,c] of[[-13,9],[-9,12],[12,9],[15,3],[-16,2],[3,14]])tree(sx+a,sz+c,5,'pine');
 const [fx1,fz1]=far1(104,-40,{y:-11,rx:14,rz:11,deep:17,seed:41,hill:(x,z,d)=>4*(1-d)});for(const [a,c,h] of[[-6,2,6],[0,-3,7],[5,3,5],[8,-2,6],[-2,6,5]])tree(fx1+a,fz1+c,h);
 const [cx1,cz1]=far1(92,52,{y:-4,rx:10,rz:9,deep:14,seed:51,hill:(x,z,d)=>3*(1-d)});for(const [a,c] of[[-4,1],[2,-3],[4,3]])tree(cx1+a,cz1+c,5,'bloom');
 const [dx1,dz1]=far1(150,-14,{y:-7,rx:13,rz:10,deep:18,seed:61});for(const [a,c] of[[-5,0],[1,3],[6,-2]])tree(dx1+a,dz1+c,6,'pine');
 // ground cover on free grass
 for(const [k,h] of tops){const [x,z]=k.split(',').map(Number),near=Math.hypot(x,z)<34;if(at(x,h,z)!=='grass'||at(x,h+1,z)||(near&&gap(x,z)<1))continue;const r=hash(x,z,88);if(r>.74)put(x,h+1,z,r>.975?'poppy':r>.955?'daisy':r>.94?'blue':'tuft')}
 // props: fence, chest, lantern posts
 const floorAt=(x,z)=>{for(let j=6;j>-9;j--)if(solid(x,j,z))return j+1;return-1};
 const post=(x,z,y=floorAt(x,z))=>{world.delete(key(x,y,z));box('dark',x-.13,y,z-.13,x+.13,y+1.05,z+.13)};
 const rail=(x0,z0,x1,z1,y)=>{for(const h of[.4,.78])box('dark',Math.min(x0,x1)-(x0===x1?.06:0),y+h,Math.min(z0,z1)-(z0===z1?.06:0),Math.max(x0,x1)+(x0===x1?.06:0),y+h+.16,Math.max(z0,z1)+(z0===z1?.06:0),.94)};
 for(let x=-8;x<=-1;x++){const z=13;if(top(x,z)===undefined)continue;const y=floorAt(x,z);post(x,z,y);if(x<-1&&top(x+1,z)!==undefined&&floorAt(x+1,z)===y)rail(x,z,x+1,z,y)}
 {const x=6,z=9,y=floorAt(x,z);world.delete(key(x,y,z));box('planks',x-.44,y,z-.44,x+.44,y+.58,z+.44);box('planks',x-.44,y+.6,z-.44,x+.44,y+.88,z+.44,1.08);box('dark',x-.46,y+.54,z-.46,x+.46,y+.64,z+.46);box('gold',x-.08,y+.44,z+.44,x+.08,y+.72,z+.53,1.2)}
 const lights=[];const lantern=(x,z)=>{const y=floorAt(x,z);world.delete(key(x,y,z));box('dark',x-.14,y,z-.14,x+.14,y+2.5,z+.14);box('iron',x-.36,y+2.5,z-.36,x+.36,y+2.6,z+.36);box('lamp',x-.28,y+2.6,z-.28,x+.28,y+3.16,z+.28);box('iron',x-.36,y+3.16,z-.36,x+.36,y+3.28,z+.36);lights.push([x,y+2.9,z])};
 lantern(6,12);lantern(-9,9);lantern(10,-4);
 // windmill: the room is its ground floor, the tower rises behind the back wall
 const shell=(x0,x1,z0,z1,y0,y1,t,open)=>{for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){if(x>x0&&x<x1&&z>z0&&z<z1)continue;if(open?.(x,y,z))world.delete(key(x,y,z));else put(x,y,z,(x===x0||x===x1)&&(z===z0||z===z1)?'log':t)}};
 const deck=(x0,x1,z0,z1,y,t)=>{for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++)put(x,y,z,t)};
 shell(-8,7,-11,-8,-1,6,'brick',(x,y,z)=>z===-11&&x>=1&&x<=5&&y>=2&&y<=5);
 shell(-8,7,-11,-7,7,8,'brick');
 deck(-8,7,-11,-7,9,'dark');shell(-7,6,-11,-7,10,12,'white');shell(-6,5,-11,-7,13,17,'white');
 deck(-7,6,-12,-7,18,'dark');deck(-6,5,-12,-7,19,'dark');deck(-5,4,-11,-7,20,'planks');deck(-4,3,-11,-7,21,'planks');deck(-3,2,-11,-8,22,'planks');deck(-2,1,-10,-8,23,'planks');deck(-1,0,-10,-8,24,'dark');box('gold',-.62,25,-9.12,-.38,26.2,-8.88,1.2);
 box('dark',-9,9.75,-6.5,8,10,-6.1);for(let x=-9;x<=8;x+=2.4)box('dark',x-.1,10,-6.35,x+.1,11,-6.15);box('dark',-9,11,-6.35,8,11.16,-6.15);
 for(const x of[-5,4]){box('dark',x-.75,10.4,-6.52,x+.75,12.1,-6.42);box('lamp',x-.55,10.6,-6.45,x+.55,11.9,-6.36);box('dark',x-.06,10.6,-6.37,x+.06,11.9,-6.33)}
 // stone corners that widen the foot of the mill
 for(const [x,z] of[[-8,7],[8,-7]])for(let y=-1;y<=2;y++)put(x,y,z,y<1?'cobble':'brick');
 for(const x of[-7.25,7.25])box('dark',x-.22,0,-6.52,x+.22,7.1,-6.22);for(const z of[-2.4,2.4,6.28])box('dark',-7.52,0,z-.22,-7.22,7.1,z+.22);
 // millstone, drive shaft and flour sacks
 box('cobble',.3,0,-5.9,2.5,.5,-3.9);box('stone',.5,.5,-5.7,2.3,.95,-4.1,1.15);box('dark',1.2,.95,-5.1,1.6,7,-4.7);
 for(const [x,y,z,k] of[[5.2,0,-5.6,1],[5.9,0,-4.4,.94],[5.3,.9,-5.4,1.06]]){box('wool',x-.42,y,z-.38,x+.42,y+.85,z+.38,k);box('planks',x-.22,y+.85,z-.2,x+.22,y+1.05,z+.2)}
 // mesh the visible faces with baked corner shading
 const AO=[.5,.68,.84,1];
 for(const [k,t] of world){if(t==='void')continue;const [x,y,z]=k.split(',').map(Number);
  if(FLAT.has(t)){for(const [a,b] of[[.42,.42],[.42,-.42],[-.42,-.42],[-.42,.42]])quad(t,[[x-a,y,z-b],[x+a,y,z+b],[x+a,y+.94,z+b],[x-a,y+.94,z-b]],[0,1,0],UVS,[[.7,.7,.7],[.7,.7,.7],[1,1,1],[1,1,1]]);continue}
  const tint=t==='grass'||t==='leaf'?.9+smooth(x/5,z/5,5)*.22:1;
  for(const [n,u,v] of DIRS){if(solid(x+n[0],y+n[1],z+n[2]))continue;const f=FACES[t],name=f?f[n[1]>0?0:n[1]?2:1]:t;
   const ao=CORNERS.map(([a,b])=>{const q=(i,j)=>solid(...[x,y,z].map((w,m)=>w+n[m]+u[m]*i+v[m]*j))?1:0,s=q(a,0),r=q(0,b);return s&&r?0:3-s-r-q(a,b)});
   quad(name,CORNERS.map(([a,b])=>[x+(n[0]+u[0]*a+v[0]*b)/2,y+.5+(n[1]+u[1]*a+v[1]*b)/2,z+(n[2]+u[2]*a+v[2]*b)/2]),n,UVS,ao.map(a=>[AO[a]*tint*(tint>1?.97:1),AO[a]*tint,AO[a]*tint]),ao[0]+ao[2]<ao[1]+ao[3])}}
 const thin=[];const quiet=o=>{o.raycast=()=>{};return o};
 const build=b=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(b.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(b.n,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(b.u,2));g.setAttribute('color',new THREE.Float32BufferAttribute(b.c,3));g.setIndex(b.i);return g};
 const matte=(t,o={})=>new THREE.MeshLambertMaterial({map:TEX[t],vertexColors:true,...o});let lampMat;
 for(const [t,b] of Object.entries(buckets)){const m=matte(t,CUT.has(t)?{alphaTest:.5}:{});if(t==='lamp'){m.emissive.set(0xffb04a);m.emissiveMap=TEX.lamp;lampMat=m}
  const o=quiet(new THREE.Mesh(build(b),m));o.castShadow=t!=='lamp'&&!FLAT.has(t);o.receiveShadow=true;if(FLAT.has(t))thin.push(o);root.add(o)}
 // water: pool, stream and fall that fades into the void
 const flow=new THREE.MeshLambertMaterial({map:TEX.water,transparent:true,opacity:.82}),pool=quiet(new THREE.Mesh(new THREE.PlaneGeometry(3,lip-.58),flow));
 {const uv=pool.geometry.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*3,uv.getY(i)*(lip-.58))}
 pool.rotation.x=-Math.PI/2;pool.position.set(11,-1.14,(lip+.92+1.5)/2);pool.receiveShadow=true;root.add(pool);
 const drop=26,sheet={p:[],n:[],u:[],c:[],i:[]};
 {const y0=-1.14,w=1.42,rows=13,side=(a,b,n,len)=>{for(let j=0;j<rows;j++){const o=sheet.p.length/3,h=[j,j+1].map(q=>y0-drop*q/rows),f=[j,j+1].map(q=>.88*(1-(q/rows)**2));
   sheet.p.push(a[0],h[1],a[1],b[0],h[1],b[1],b[0],h[0],b[1],a[0],h[0],a[1]);for(let q=0;q<4;q++)sheet.n.push(...n);sheet.u.push(0,h[1],len,h[1],len,h[0],0,h[0]);sheet.c.push(1,1,1,f[1],1,1,1,f[1],1,1,1,f[0],1,1,1,f[0]);sheet.i.push(o,o+1,o+2,o,o+2,o+3)}};
  side([11-w,lip+.92],[11+w,lip+.92],[0,0,1],2*w);side([11+w,lip+.92],[11+w,lip+.52],[1,0,0],.4);side([11-w,lip+.52],[11-w,lip+.92],[-1,0,0],.4);
}
 {const g=build({...sheet,c:[]});g.setAttribute('color',new THREE.Float32BufferAttribute(sheet.c,4));const o=quiet(new THREE.Mesh(g,new THREE.MeshLambertMaterial({map:TEX.fall,vertexColors:true,transparent:true,depthWrite:false})));thin.push(o);root.add(o)}
 // spray cubes along the fall
 const spray=quiet(new THREE.InstancedMesh(new THREE.BoxGeometry(.16,.16,.16),new THREE.MeshLambertMaterial({color:0xd8efff}),36));spray.frustumCulled=false;thin.push(spray);root.add(spray);
 const part=(t,...b)=>{for(const n in buckets)delete buckets[n];box(t,...b);const o=quiet(new THREE.Mesh(build(buckets[t]),matte(t)));o.castShadow=o.receiveShadow=true;return o};
 // sails: the four blades of the KloutDevs mark, stepped in blocks
 const rotor=new THREE.Group(),STEP=.65;rotor.position.set(-.5,15.6,-5.7);root.add(rotor);
 for(let i=0;i<4;i++){const blade=new THREE.Group();blade.rotation.z=-i*Math.PI/2;
  for(let y=STEP;y<7.8-.01;y+=STEP){const mid=y+STEP/2,width=mid<3.9?mid:11.7-mid;blade.add(part('sail'+i,.18,y,-.09,Math.max(.6,Math.round(width/STEP)*STEP),y+STEP,.09))}
  blade.add(part('dark',-.18,0,-.16,.18,8,.16));for(const y of[2.6,5.2,7.74])blade.add(part('dark',.18,y-.06,.09,y<3.9?y:11.7-y,y+.06,.15));
  blade.traverse(o=>{o.castShadow=false});rotor.add(blade)}
 for(const [t,h,z0,z1] of[['dark',.75,-.9,.34],['iron',.38,.34,.52]])rotor.add(part(t,-h,-h,z0,h,h,z1));
 const cog=new THREE.Group();cog.position.set(1.4,5.6,-4.9);cog.add(part('planks',-.75,-.17,-.75,.75,.17,.75));
 for(let i=0;i<8;i++){const tooth=part('dark',.72,-.13,-.16,1.08,.13,.16),arm=new THREE.Group();arm.rotation.y=i*TAU/8;arm.add(tooth);cog.add(arm)}
 cog.traverse(o=>{o.castShadow=false});root.add(cog);
 // sheep: body stays, head grazes
 const heads=[];const sheep=(x,z,turn,s)=>{const y=floorAt(x,z);world.delete(key(x,y,z));const g=new THREE.Group();
  g.add(part('wool',-.36,.42,-.62,.36,1.12,.5));for(const [a,c] of[[-.2,-.42],[.2,-.42],[-.2,.3],[.2,.3]])g.add(part('skin',a-.1,0,c-.1,a+.1,.45,c+.1));
  const head=new THREE.Group();head.position.set(0,.98,.5);head.add(part('wool',-.24,-.12,-.05,.24,.32,.26),part('skin',-.19,-.18,.2,.19,.22,.44));for(const a of[-.13,.13])head.add(part('iron',a-.05,.02,.42,a+.05,.1,.455));g.add(head);
  g.position.set(x,y,z);g.rotation.y=turn;g.scale.setScalar(1.15);root.add(g);heads.push([head,s])};
 sheep(9,0,.9,0);sheep(-3,14,1.1,2.6);
 // clouds: a few block shapes, instanced, drifting; one layer under the islands and one above
 const shapes=[0,1,2,3].map(s=>{const parts=[];for(let a=-3;a<=3;a++)for(let c=-2;c<=2;c++)if(Math.hypot(a/3.4,c/2.5)+(hash(a,c,s+200)-.5)*.7<.95)parts.push([a,c]);const has=new Set(parts.map(String)),b={p:[],n:[],u:[],c:[],i:[]};
  for(const [a,c] of parts)for(const [n,u,v] of DIRS){if(!n[1]&&has.has([a+n[0],c+n[2]].join()))continue;const o=b.p.length/3;for(const [e,f] of CORNERS){b.p.push(4*a+2*(n[0]+u[0]*e+v[0]*f),1.4*(n[1]+u[1]*e+v[1]*f),4*c+2*(n[2]+u[2]*e+v[2]*f));b.n.push(...n);b.u.push(0,0);const k=n[1]>0?1:n[1]?.8:.9;b.c.push(k,k,k)}b.i.push(o,o+1,o+2,o,o+2,o+3)}return build(b)});
 const cloudMat=new THREE.MeshLambertMaterial({vertexColors:true}),clouds=shapes.map((g,s)=>{const o=quiet(new THREE.InstancedMesh(g,cloudMat,14));o.frustumCulled=false;o.userData.at=[...Array(14)].map((_,i)=>{const high=i<6,r=q=>hash(i,s,q+300);return[r(1)*420-210,high?15+r(2)*24:-30-r(2)*16,high?-135-r(3)*110:60-r(3)*250,high?.8+r(4)*.9:1+r(4)*1.4,.5+r(5)*.7]});root.add(o);return o});
 // sky: gradient, square sun and moon, square stars
 const gradient=stops=>{const c=document.createElement('canvas');c.width=4;c.height=512;const g=c.getContext('2d'),l=g.createLinearGradient(0,0,0,512);stops.forEach(([a,h])=>l.addColorStop(a,h));g.fillStyle=l;g.fillRect(0,0,4,512);const t=new THREE.CanvasTexture(c);t.mapping=THREE.EquirectangularReflectionMapping;t.colorSpace=THREE.SRGBColorSpace;t.generateMipmaps=false;t.minFilter=THREE.LinearFilter;return t};
 const SKY={day:gradient([[0,'#1f78ea'],[.4,'#3f9dff'],[.485,'#5fb8ff'],[.5,'#8fd2ff'],[.56,'#62b6ff'],[1,'#2f8ef0']]),night:gradient([[0,'#070a1c'],[.4,'#121935'],[.5,'#36426e'],[.56,'#232c50'],[1,'#0a0e20']])};
 const disc=(h,edge)=>{const t=pixels((x,y,r)=>x<1||y<1||x>14||y>14?rgb(edge):shade(h,step(r,.95,1)));const o=quiet(new THREE.Mesh(new THREE.PlaneGeometry(30,30),new THREE.MeshBasicMaterial({map:t,fog:false})));root.add(o);return o};
 const day=disc(0xfff2b0,0xffd75e),moon=disc(0xe6ecff,0xb9c5ea);day.material.color.setScalar(1.6);
 const starPos=[];for(let i=0;i<900;i++){const a=hash(i,1,9)*TAU,e=.02+hash(i,2,9)**1.6*1.3;starPos.push(330*Math.cos(a)*Math.cos(e),330*Math.sin(e)+10,330*Math.sin(a)*Math.cos(e))}
 const stars=quiet(new THREE.Points(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(starPos,3)),new THREE.PointsMaterial({color:0xdfe6ff,size:2.4,sizeAttenuation:false,fog:false})));root.add(stars);
 scene.fog=new THREE.Fog(0xffffff,60,330);
 const tmp=new THREE.Object3D();let time=0;
 const masonry=TEX.brick.clone();masonry.repeat.set(4,4);
 return{lights,thin,masonry,
  theme(light){scene.background=light?SKY.day:SKY.night;scene.fog.color.set(light?0x74c2ff:0x283258);day.visible=light;moon.visible=stars.visible=!light;cloudMat.color.set(light?0xffffff:0x8d95b5);cloudMat.emissive.set(light?0x8090a0:0x0c1020);lampMat.emissiveIntensity=light?.5:2.6},
  // seen from the start position: fog begins behind the island, sun and moon sit in the free part of the sky
  frame(eye,look,aspect){const d=eye.length(),c=new THREE.PerspectiveCamera(cam.fov,aspect,.5,700);scene.fog.near=d+22;scene.fog.far=d+260;c.position.copy(eye);c.lookAt(look);c.updateMatrixWorld();
   const tall=aspect<1;for(const o of[day,moon]){o.position.set(tall?-.46:.52,tall?.69:.85,.5).unproject(c).sub(eye).setLength(330).add(eye);o.quaternion.copy(c.quaternion);o.scale.setScalar((o===day?.8:.62)*(tall?.8:1))}},
  update(dt){time+=dt;rotor.rotation.z-=dt*.32;cog.rotation.y+=dt*.6;TEX.water.offset.y=time*.35%1;TEX.fall.offset.y=time*1.5%1;
   clouds.forEach((o,s)=>{o.userData.at.forEach(([x,y,z,k,v],i)=>{tmp.position.set((x+time*v+210)%420-210,y,z);tmp.scale.setScalar(k);tmp.updateMatrix();o.setMatrixAt(i,tmp.matrix)});o.instanceMatrix.needsUpdate=true});
   for(let i=0;i<36;i++){const f=(time*.42+hash(i,4))%1;tmp.position.set(11+(hash(i,5)-.5)*3.4,-1.2-f*f*20-f*2,lip+1+f*1.1*hash(i,6));tmp.scale.setScalar((1-f)*(.6+hash(i,7)));tmp.updateMatrix();spray.setMatrixAt(i,tmp.matrix)}spray.instanceMatrix.needsUpdate=true;
   for(const [h,s] of heads){const w=(time*.16+s)%1;h.rotation.x=1.05*Math.min(1,Math.max(0,Math.sin(w*TAU)*2.2))+(w<.5?Math.sin(time*9)*.05:0)}}}}
