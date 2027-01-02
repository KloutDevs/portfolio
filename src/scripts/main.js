import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {GTAOPass} from 'three/addons/postprocessing/GTAOPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {createLandscape} from './landscape.js';
import {art,icon,ICONS} from './icons.js';
import {visited,onReplay,stack,characters,esc,job} from './panels.js';
import {createMac} from './mac/mac.js';
import {wallpaper} from './mac/wallpaper.js';
import {volleyGame} from './games/volley.js';
import {rideGame} from './games/ride.js';
import {trucoGame} from './games/truco.js';
import {available as hasTruco} from '#trucardo';
import garageUrl from '../assets/models/garage.glb?url';
import gamesUrl from '../assets/models/games.glb?url';
const cardFiles=import.meta.glob('../assets/cards/*.webp',{eager:true,query:'?url',import:'default'});
const CARDS=Object.fromEntries(Object.entries(cardFiles).map(([path,url])=>[path.split('/').pop().replace(/^card_|\.webp$/g,''),url]));
const $=s=>document.querySelector(s),dlg=$('dialog');
const R=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});R.setPixelRatio(Math.min(devicePixelRatio,1.75));R.setSize(innerWidth,innerHeight);R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;R.toneMapping=THREE.ACESFilmicToneMapping;document.body.prepend(R.domElement);
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(38,innerWidth/innerHeight,.5,700);
const HOME={p:new THREE.Vector3(35,20,46),t:new THREE.Vector3(0,6.8,-1)};
const orbit=new OrbitControls(cam,R.domElement);orbit.enablePan=false;orbit.minDistance=8;orbit.maxDistance=110;orbit.maxPolarAngle=1.62;orbit.minAzimuthAngle=-.1;orbit.maxAzimuthAngle=1.4;orbit.enableDamping=true;
const far=()=>Math.max(1,.86/(innerWidth/innerHeight));
cam.position.copy(HOME.p).multiplyScalar(far());orbit.target.copy(HOME.t);
scene.environment=new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(),.04).texture;
const loader=window.loader;
const gltf=await new GLTFLoader().loadAsync(garageUrl,event=>loader.progress(event.loaded/loader.size*.9)).catch(error=>{loader.fail();throw error});scene.add(gltf.scene);
let games;
const loadGames=()=>games??=new GLTFLoader().loadAsync(gamesUrl).then(file=>file.scene).catch(error=>{games=undefined;throw error});
const pristine=gltf.scene.clone(true);
gltf.scene.traverse(o=>{if(o.isMesh){o.castShadow=!(o.material.emissiveIntensity>2);o.receiveShadow=true;if(o.material.map)o.material.map.anisotropy=8}});
const LABELS={pc:'La computadora: proyectos',truco:'La mesa: juega al truco',moto:'La moto: sal a la carretera',stack:'Las herramientas: tecnologías',tv:'La tele: elige tu personaje',volley:'La pelota: juega vóley'};
for(const [id,label] of Object.entries(LABELS))if(gltf.scene.getObjectByName(id))gltf.scene.getObjectByName(id).userData={id,label};
{const hit=new THREE.Mesh(new THREE.BoxGeometry(3.2,2.2,.6),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));hit.position.set(-3.9,4.5,-6.2);hit.userData={id:'stack',label:LABELS.stack};scene.add(hit)}
// the computer: what its screen shows from across the room, and the desktop you use once seated
const display=gltf.scene.getObjectByName('display'),chair=gltf.scene.getObjectByName('chair');
const screenArt=new THREE.MeshBasicMaterial({toneMapped:false});display.material=screenArt;
function paintDisplay(light){const c=wallpaper(light,1024,640),g=c.getContext('2d'),box=(x,y,w,h,col,r=8)=>{g.fillStyle=col;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()};
 box(0,0,1024,26,light?'#ffffffaa':'#23242cbb',0);box(214,110,596,366,light?'#f7f7f9':'#1f2027',16);box(214,146,140,330,light?'#e6e7ec':'#2a2b34',0);
 ['#ff5f57','#febc2e','#28c840'].forEach((col,i)=>box(230+i*24,120,15,15,col,8));for(let i=0;i<8;i++){const x=386+(i%4)*104,y=180+(i>>2)*110;box(x,y+10,64,44,'#6dc0f5');box(x,y,30,20,'#3f97dd');box(x+4,y+68,56,8,'#9a9cab',4)}
 box(304,556,416,66,light?'#ffffffaa':'#23242ccc',18);['#1668dd','#f2f3f6','#ffc933','#202127','#7a46d8','#1b74ee','#8a909c'].forEach((col,i)=>box(318+i*56,564,50,50,col,12));
 screenArt.map?.dispose();screenArt.map=new THREE.CanvasTexture(c);screenArt.map.colorSpace=THREE.SRGBColorSpace;screenArt.map.anisotropy=8;screenArt.map.flipY=false;screenArt.color.setScalar(light?.92:.85);screenArt.needsUpdate=true}
const ball=gltf.scene.getObjectByName('volley'),ballY=ball.position.y;
const hemi=new THREE.HemisphereLight(0x8fa4ff,0x3a2418,.4),sun=new THREE.DirectionalLight(0xb9c8ff,1);sun.position.set(10,17,9);sun.castShadow=true;sun.shadow.mapSize.set(4096,4096);sun.shadow.bias=-.0002;sun.shadow.normalBias=.03;sun.shadow.radius=4;Object.assign(sun.shadow.camera,{left:-25,right:25,top:25,bottom:-25});scene.add(hemi,sun);
const point=(c,i,x,y,z,cast)=>{const l=new THREE.PointLight(c,i,20,1.7);l.position.set(x,y,z);l.castShadow=cast;l.shadow.mapSize.set(1024,1024);l.shadow.bias=-.002;l.shadow.radius=6;scene.add(l);return l};
const lamps=[point(0xffb866,55,3,5.2,1.5,true),point(0xffb866,32,-2.6,5.2,-2,true),point(0xffc27a,7,-3.9,3.5,-5,false)],glow=[point(0x5aa8ff,9,-2.6,3.3,-4.6,false),point(0x8a6bff,6,-5.2,2.6,-1.7,false)];
const land=createLandscape(scene,cam);
gltf.scene.traverse(o=>{if(o.material?.name==='brick'){o.material.map=land.masonry;o.material.needsUpdate=true}});
const posts=land.lights.map(p=>point(0xffae55,0,...p,false));
// nothing that casts a shadow moves here, so shadows are drawn once per theme
const still=[sun,...lamps.filter(l=>l.castShadow)];still.forEach(l=>l.shadow.autoUpdate=false);
const target=new THREE.WebGLRenderTarget(innerWidth,innerHeight,{samples:4,type:THREE.HalfFloatType});
const fx=new EffectComposer(R,target);fx.addPass(new RenderPass(scene,cam));
const ao=new GTAOPass(scene,cam,innerWidth,innerHeight);ao.updateGtaoMaterial({radius:.7,thickness:1.2,scale:1.1});// see-through sprites and water would leave solid boxes in the occlusion pass
const hideLines=ao.overrideVisibility.bind(ao);ao.overrideVisibility=()=>{hideLines();land.thin.forEach(o=>o.visible=false)};fx.addPass(ao);
const bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.32,.5,1.05);fx.addPass(bloom);fx.addPass(new OutputPass());
const fit=()=>{land.frame(HOME.p.clone().multiplyScalar(far()),HOME.t,innerWidth/innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();R.setSize(innerWidth,innerHeight);fx.setSize(innerWidth,innerHeight);if(game&&!game.dom)game.resize(innerWidth,innerHeight)};addEventListener('resize',fit);fx.setSize(innerWidth,innerHeight);land.frame(HOME.p.clone().multiplyScalar(far()),HOME.t,innerWidth/innerHeight);
function theme(light){document.documentElement.dataset.theme=light?'light':'dark';land.theme(light);bloom.threshold=light?1.7:1.05;scene.environmentIntensity=light?.5:.18;hemi.color.set(light?0xdcefff:0x8fa4ff);hemi.groundColor.set(light?0x8a7a5c:0x2a2440);hemi.intensity=light?1.5:.75;sun.color.set(light?0xfff0d4:0x9db4ff);sun.intensity=light?2.5:1;still.forEach(l=>l.shadow.needsUpdate=true);lamps.forEach((l,i)=>l.intensity=(light?[5,4,2]:[55,32,7])[i]);posts.forEach(l=>l.intensity=light?0:26);R.toneMappingExposure=light?.95:1.1;document.querySelector('#theme').textContent=light?'De noche':'De día';paintDisplay(light);mac?.theme();if(seat)seat.still=0}
document.querySelector('#theme').onclick=()=>theme(document.documentElement.dataset.theme!=='light');
const VIEWS={stack:['Con qué trabajo',stack,[-1.5,5.5,3],[-3.9,4.3,-6]],tv:['Elige tu personaje',()=>characters(),[3,4.2,1],[-6.4,2.3,-1.7]]};
let fly=null,timer,game=null,starting=0;
const GAMES={truco:[trucoGame,[6.4,7,8.6],[3,1.7,1.4]],volley:[volleyGame,[9,4,3],[5.6,.8,-2.6]],moto:[rideGame,[-.5,4.5,13],[-4.3,1.4,3]]};
const assets={renderer:R,garage:pristine,games:null,cards:CARDS,about:esc(job('escalia').items.trucardo),quit};
function play(id){if(game||starting||seat)return;if(dlg.open)dlg.close();const [make,p,t]=GAMES[id];goto(p,t);tip.style.display='none';
 starting=setTimeout(async()=>{assets.games=await loadGames().catch(()=>null);starting=0;if(!assets.games)return quitStart();document.activeElement?.blur();$('#hud').innerHTML='';$('#game').classList.add('on');document.body.classList.add('playing');game=make($('#hud'),assets);window.__game=game;if(!game.dom){R.toneMappingExposure=1;game.resize(innerWidth,innerHeight)}},600)}
function quitStart(){document.body.classList.remove('playing');theme(document.documentElement.dataset.theme==='light');home()}
function quit(){if(!game)return;game.dispose();game=window.__game=null;$('#game').classList.remove('on');document.body.classList.remove('playing');$('#hud').innerHTML='';theme(document.documentElement.dataset.theme==='light');home()}
$('#exit').onclick=quit;addEventListener('hashchange',()=>{const id=location.hash.slice(1).split(',')[0];if(GAMES[id])open(id)});addEventListener('keydown',e=>{if(game){if(e.key==='Escape')quit()}else if(seat){if(seat.awake)mac.key(e);else if(e.key==='Escape')stand()}});
const goto=(p,t)=>fly={p:new THREE.Vector3(...p),t:new THREE.Vector3(...t),k:0,fp:cam.position.clone(),ft:orbit.target.clone()};
function open(id,record=true){if(game||starting||seat||(id==='truco'&&!hasTruco))return;if(GAMES[id])return play(id);if(id==='pc'){if(record)visited.push(id);return sit()}const v=VIEWS[id];if(!v)return;if(record)visited.push(id);clearTimeout(timer);if(dlg.open)dlg.close();goto(v[2],v[3]);timer=setTimeout(()=>{$('#title').textContent=v[0];v[1]();dlg.showModal()},700)}
function home(){goto(HOME.p.clone().multiplyScalar(far()).toArray(),HOME.t.toArray())}
async function replay(){if(dlg.open)dlg.close();for(const id of[...visited]){const v=VIEWS[id]||{2:[-.4,5,3.6],3:[-2.6,2.9,-5]};goto(v[2],v[3]);await new Promise(r=>setTimeout(r,1400))}home()}
$('#close').onclick=()=>dlg.close();dlg.addEventListener('close',home);
onReplay(replay);
// ---- sitting at the desk: the camera walks behind the chair, sits down and faces the screen
const SCREEN={c:new THREE.Vector3(-2.6,3.55,-5.492),w:2.9,h:1.8125};
let seat=null;
const small=()=>innerWidth<760||innerWidth/innerHeight<1.05;
function seatPose(){const W=innerWidth,H=innerHeight,k=Math.min((small()?.94:.82)*W/SCREEN.w,.82*H/SCREEN.h),d=H/(2*Math.tan(THREE.MathUtils.degToRad(cam.fov/2))*k),eye=SCREEN.c.y+.32,cy=H*.47;
 return {p:new THREE.Vector3(SCREEN.c.x,eye,SCREEN.c.z+d),t:new THREE.Vector3(SCREEN.c.x,eye,SCREEN.c.z),off:H/2+.32*k-cy,rect:{left:W/2-SCREEN.w*k/2,top:cy-SCREEN.h*k/2,width:SCREEN.w*k,height:SCREEN.h*k}}}
function place(){const r=seatPose().rect,el=$('#mac');el.classList.toggle('small',small());for(const [k,v] of Object.entries(r))el.style[k]=v+'px'}
const mac=createMac($('#mac'),{canPlay:id=>!!GAMES[id]&&(id!=='truco'||hasTruco),onPlay:id=>{stand();setTimeout(()=>play(id),1900)},data:JSON.parse($('#cv').textContent),onStandUp:()=>stand(),onTheme:()=>theme(document.documentElement.dataset.theme!=='light'),isLight:()=>document.documentElement.dataset.theme==='light',canReplay:()=>visited.length>1,onReplay:()=>{stand();setTimeout(replay,900)}});
function sit(){if(dlg.open)dlg.close();clearTimeout(timer);fly=null;tip.style.display='none';R.domElement.style.cursor='';document.body.classList.add('seated');
 seat={k:0,dir:1,fp:cam.position.clone(),ft:orbit.target.clone(),awake:false}}
function stand(){if(!seat||seat.dir<0)return;mac.sleep();seat={k:1,dir:-1,fp:HOME.p.clone().multiplyScalar(far()),ft:HOME.t.clone(),awake:false}}
function moveSeat(dt){const to=seatPose();seat.k=THREE.MathUtils.clamp(seat.k+seat.dir*(calm?1:dt/1.7),0,1);
 const k=seat.k,e=k*k*(3-2*k),a=(1-e)**2,b=2*e*(1-e),c=e*e,mid=new THREE.Vector3(SCREEN.c.x+.5,5.3,1.6);
 cam.position.set(0,0,0).addScaledVector(seat.fp,a).addScaledVector(mid,b).addScaledVector(to.p,c);orbit.target.lerpVectors(seat.ft,to.t,Math.min(1,e*1.5));cam.lookAt(orbit.target);
 cam.setViewOffset(innerWidth,innerHeight,0,to.off*e**3,innerWidth,innerHeight);chair.visible=e<.55;
 if(seat.dir>0&&k===1&&!seat.awake){seat.awake=true;place();mac.wake()}
 if(seat.dir<0&&k===0){seat=null;chair.visible=true;cam.clearViewOffset();document.body.classList.remove('seated')}}
addEventListener('resize',()=>{if(seat){seat.still=0;place()}});
for(const [id,t] of[['pc','Proyectos'],['stack','Tecnologías'],['tv','Personajes'],...(hasTruco?[['truco','Jugar truco']]:[]),['volley','Jugar vóley'],['moto','Andar en moto']]){const b=document.createElement('button');b.textContent=t;b.style.setProperty('--icon',icon(ICONS[id]));b.onclick=()=>open(id);$('nav').append(b)}
const ray=new THREE.Raycaster(),ptr=new THREE.Vector2(),tip=$('#tip');let down;
function pick(e){ptr.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);ray.setFromCamera(ptr,cam);let o=ray.intersectObjects(scene.children,true)[0]?.object;while(o&&!o.userData.id)o=o.parent;return o}
R.domElement.addEventListener('pointermove',e=>{if(game||starting||seat){tip.style.display='none';R.domElement.style.cursor='';return}const o=pick(e);R.domElement.style.cursor=o?'pointer':'grab';tip.style.display=o?'block':'none';if(o){tip.textContent=o.userData.label;tip.style.left=e.clientX+14+'px';tip.style.top=e.clientY+14+'px'}});
R.domElement.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];fly=null});
R.domElement.addEventListener('pointerup',e=>{if(!game&&!seat&&down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])<6){const o=pick(e);if(o)open(o.userData.id)}});
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
const clock=new THREE.Clock();
R.setAnimationLoop(()=>{const dt=Math.min(.05,clock.getDelta());
 if(game){if(!game.dom){game.update(dt);R.render(game.scene,game.camera)}return}
 if(seat){if(seat.still>2)return;moveSeat(dt);if(!seat)return;if(seat.awake)seat.still=(seat.still||0)+1;land.update(calm?0:dt);fx.render();return}
 if(fly){fly.k=Math.min(1,fly.k+(calm?1:.022));const e=fly.k*fly.k*(3-2*fly.k);cam.position.lerpVectors(fly.fp,fly.p,e);orbit.target.lerpVectors(fly.ft,fly.t,e);if(fly.k===1)fly=null}
 // limits apply only to the free view
 orbit.enabled=!fly&&!dlg.open;if(orbit.enabled)orbit.update();else cam.lookAt(orbit.target);land.update(calm?0:dt);fx.render()});
const hash=location.hash.slice(1).split(',');theme(hash.includes('light'));
loader.progress(.92);await R.compileAsync(scene,cam);fx.render();loader.done();loadGames().catch(()=>{});
for(const h of hash)if(h==='pc'||VIEWS[h]||GAMES[h])open(h);
