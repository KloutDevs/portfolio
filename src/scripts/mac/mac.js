// A small desktop system that runs on the garage computer: windows, dock, menu bar, search and apps.
import {ICON,folder,doc,real} from './icons.js';
import {wallpaper} from './wallpaper.js';
import {viewer} from './pdf.js';
import {PROJECTS,slug} from '../../data/projects.js';

const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const el=(tag,cls,html='')=>{const e=document.createElement(tag);if(cls)e.className=cls;if(html)e.innerHTML=html;return e};

export function createMac(root,{data,onStandUp,onTheme,onReplay,canReplay,isLight,onPlay,canPlay}){
 const D=data,job=k=>D.jobs.find(j=>j.key===k);
 const text=html=>{const d=el('div','',html.replace(/<\/p>/g,'</p>\n'));return d.textContent.trim()};
 const jobHtml=(j,keys)=>`<article><h3>${esc(j.role)}</h3><small>${esc([j.dates,j.subtitle].filter(Boolean).join(' · '))}</small><ul>${(keys||Object.keys(j.items)).filter(k=>j.items[k]).map(k=>`<li>${esc(j.items[k])}</li>`).join('')}</ul></article>`;
 // what "open" does for each project: only public addresses that answer, or the game at the table
 const LINKS={'Veterinaria':{demo:'/demos/vaxvan/index.html',wide:1366,title:'Veterinaria',address:'Sistema de atención'},'Sistema de ventas':{demo:'/demos/galderma/index.html',wide:1366,title:'Sistema de ventas',address:'iScala Extension'},'Paneles fintech':{demo:'/demos/bliim/index.html',wide:1366,title:'Paneles fintech',address:'Panel de administración'},'QuickAction':{demo:'/demos/quickaction/index.html',wide:1366,title:'Quickaction',address:'Oficina virtual'},'Plataforma de trading':{demo:'/demos/honor/index.html',wide:1366,title:'Plataforma de trading',address:'Plataforma de usuarios'},'Escalia One':{url:'https://erp.escalia.tech'},'Session Replay':{url:'https://github.com/KloutDevs/grafana-session-replay-app'},'Trucardo':{play:'truco'},'Blockchain':{demo:'/demos/uni2chain/index.html',title:'Uni2Chain',address:'uni2chain.org'}};
 const projectHtml=parts=>parts.map(([k,keys])=>jobHtml(job(k),keys)).join('');
 const skillsHtml=Object.values(D.skills).map(([n,v])=>`<article><h3>${esc(n)}</h3><p class="chips">${v.split(/,\s*(?![^()]*\))/).map(s=>`<span>${esc(s)}</span>`).join('')}</p></article>`).join('');
 const email=(D.contact.match(/[\w.+-]+@[\w-]+\.\w+/)||[''])[0];

 root.innerHTML=`<div class="mac-screen">
  <div class="mac-bar" role="menubar"></div>
  <div class="mac-desk"><div class="mac-icons"></div></div>
  <div class="mac-dock" role="toolbar" aria-label="Dock"></div>
  <div class="mac-menu" hidden></div>
  <div class="mac-alert" hidden></div>
  <div class="mac-spot" hidden><input type="text" placeholder="Buscar apps y proyectos" aria-label="Buscar apps y proyectos" autocomplete="off" spellcheck="false"><ul></ul></div>
  <div class="mac-lock"><p class="when"></p><p class="time"></p><div class="who">NS</div><p>Nahuel Schmidt</p><button>Entrar</button></div>
 </div>`;
 const $=s=>root.querySelector(s);
 const screen=$('.mac-screen'),bar=$('.mac-bar'),desk=$('.mac-desk'),dock=$('.mac-dock'),menu=$('.mac-menu'),spot=$('.mac-spot'),lock=$('.mac-lock'),ask=$('.mac-alert');
 const wins=new Map();let z=10,active=null,unlockTimer;
 const compact=()=>screen.clientWidth<700;

 // ---- windows
 function win(id,{title,app='Finder',w=640,h=430,cls='',build}){
  let s=wins.get(id);
  if(s){s.el.hidden=false;s.el.classList.remove('min');focus(id);return s}
  const e=el('section','mac-win '+cls);e.setAttribute('role','dialog');e.setAttribute('aria-label',title);
  e.innerHTML=`<div class="mac-title"><div class="lights"><button class="l-close" aria-label="Cerrar">×</button><button class="l-min" aria-label="Minimizar">−</button><button class="l-zoom" aria-label="Ampliar">+</button></div><h2></h2></div><div class="mac-body"></div><i class="mac-grip"></i>`;
  e.querySelector('h2').textContent=title;
  const W=desk.clientWidth,H=desk.clientHeight-86,n=wins.size%5;
  w=Math.min(w,W-24);h=Math.min(h,H-12);
  Object.assign(e.style,{width:w+'px',height:h+'px',left:Math.max(8,(W-w)/2+n*26-40)+'px',top:Math.max(6,(H-h)/2+n*22-20)+'px'});
  desk.append(e);
  s={el:e,app,title,body:e.querySelector('.mac-body')};wins.set(id,s);
  e.addEventListener('pointerdown',()=>focus(id),true);
  e.querySelector('.l-close').onclick=()=>close(id);
  e.querySelector('.l-min').onclick=()=>minimize(id);
  e.querySelector('.l-zoom').onclick=()=>e.classList.toggle('zoomed');
  const bartitle=e.querySelector('.mac-title');
  bartitle.ondblclick=ev=>{if(!ev.target.closest('button'))e.classList.toggle('zoomed')};
  drag(bartitle,(dx,dy,o)=>{if(compact()||e.classList.contains('zoomed'))return;e.style.left=Math.min(desk.clientWidth-80,Math.max(80-e.offsetWidth,o.x+dx))+'px';e.style.top=Math.min(desk.clientHeight-40,Math.max(0,o.y+dy))+'px'},()=>({x:e.offsetLeft,y:e.offsetTop}));
  drag(e.querySelector('.mac-grip'),(dx,dy,o)=>{e.style.width=Math.max(320,o.w+dx)+'px';e.style.height=Math.max(220,o.h+dy)+'px'},()=>({w:e.offsetWidth,h:e.offsetHeight}));
  build(s.body,s);focus(id);return s;
 }
 function drag(handle,move,start){
  handle.addEventListener('pointerdown',ev=>{if(ev.button||ev.target.closest('button'))return;const o=start(),x=ev.clientX,y=ev.clientY;handle.setPointerCapture(ev.pointerId);
   handle.onpointermove=m=>move(m.clientX-x,m.clientY-y,o);handle.onpointerup=handle.onpointercancel=()=>{handle.onpointermove=null}});
 }
 function focus(id){const s=wins.get(id);if(!s)return;active=id;s.el.style.zIndex=++z;wins.forEach((o,k)=>o.el.classList.toggle('active',k===id));renderBar();renderDock()}
 function top(){let best=null;wins.forEach((s,k)=>{if(!s.el.hidden&&!s.el.classList.contains('min')&&(!best||+s.el.style.zIndex>+wins.get(best).el.style.zIndex))best=k});return best}
 function next(){const t=top();if(t)focus(t);else{active=null;renderBar();renderDock()}}
 function close(id){const s=wins.get(id);if(!s)return;s.el.remove();wins.delete(id);next()}
 function minimize(id){const s=wins.get(id);if(!s)return;const b=dock.querySelector(`[data-app="${s.app}"]`),r=s.el.getBoundingClientRect(),t=b.getBoundingClientRect();
  s.el.style.setProperty('--mx',t.left+t.width/2-(r.left+r.width/2)+'px');s.el.style.setProperty('--my',t.top-(r.top+r.height/2)+'px');s.el.classList.add('min');
  setTimeout(()=>{if(s.el.classList.contains('min'))s.el.hidden=true},320);next()}

 // ---- apps
 function finder(where='Proyectos'){
  const s=win('finder',{title:where,app:'Finder',w:700,h:440,cls:'finder',build:()=>{}});
  const places=['Proyectos','Experiencia','Documentos'];
  s.el.querySelector('h2').textContent=s.title=where;
  const items=where==='Proyectos'?[...PROJECTS.map(([n])=>n),'Session Replay'].map(n=>[n,folder(),()=>confirmProject(n)])
   :where==='Experiencia'?D.jobs.map(j=>[j.role.split(' · ').pop(),doc('PDF'),()=>jobDoc(j),j.dates])
   :[['Currículum.pdf',doc('PDF'),cv],['Sobre mí.pdf',doc('PDF'),notes],['Tecnologías',ICON.skills(),skills],['Contacto',ICON.mail(),mail]];
  s.body.innerHTML=`<div class="side"><p>Favoritos</p>${places.map(p=>`<button aria-pressed="${p===where}">${p}</button>`).join('')}</div><div class="grid"></div>`;
  s.body.querySelectorAll('.side button').forEach(b=>b.onclick=()=>finder(b.textContent));
  const g=s.body.querySelector('.grid');
  for(const [name,svg,open,note] of items){const b=el('button','file',`${svg}<span>${esc(name)}</span>${note?`<small>${esc(note)}</small>`:''}`);b.onclick=open;g.append(b)}
  focus('finder');
 }
 const pdf=(file,name,title=name)=>win('pdf-'+file,{title,app:'Vista Previa',w:660,h:540,cls:'preview',build:b=>viewer(b,`/pdf/${file}.pdf`,name.replace(/\.pdf$/,'')+'.pdf')});
 const info=n=>pdf(slug(n),n+'.pdf');
 const jobDoc=j=>pdf('empleo-'+slug(j.key),j.role.split(' · ').pop()+'.pdf');
 const demo=l=>{
  const id='demo-'+slug(l.title);
  const s=win(id,{title:`${l.title} · demostración con datos de ejemplo`,app:'Navegador',w:1100,h:700,cls:'browser',build:b=>{
   b.innerHTML=`<p class="address">${esc(l.address)}</p><div class="stage"><iframe src="${l.demo}" title="${esc(l.title)}" allow="autoplay; fullscreen" allowfullscreen></iframe></div>`;
   const stage=b.querySelector('.stage'),frame=b.querySelector('iframe');
   frame.onload=()=>frame.contentDocument.addEventListener('pointerdown',()=>focus(id));
   if(l.wide)new ResizeObserver(()=>{const scale=compact()?1:Math.min(1,stage.clientWidth/l.wide);Object.assign(frame.style,scale<1?{width:l.wide+'px',height:stage.clientHeight/scale+'px',transform:`scale(${scale})`}:{width:'',height:'',transform:''})}).observe(stage);
  }});
  if(l.wide)s.el.classList.add('zoomed');
 };
 function confirmProject(n){
  hideMenu();spot.hidden=true;const l=LINKS[n],can=!!l&&(!l.play||canPlay(l.play));
  const why=!can?'Este proyecto no tiene una versión pública para abrir. Puedes ver su información.':l.play?'Se abrirá una partida en la mesa de truco. También puedes ver su información.':l.demo?`Se abrirá ${l.title} en una ventana, con datos de ejemplo. También puedes ver su información.`:`Se abrirá ${new URL(l.url).hostname} en otra pestaña. También puedes ver su información.`;
  ask.innerHTML=`<div role="alertdialog" aria-modal="true" aria-labelledby="ask-title" aria-describedby="ask-why"><div class="badge">${folder()}${real.caution?`<img src="${real.caution}" alt="">`:''}</div><h3 id="ask-title">¿Quieres abrir «${esc(n)}» o ver su información?</h3><p id="ask-why">${esc(why)}</p><button class="go" ${can?'':'disabled'}>${l?.play?'Jugar una mano':'Abrir proyecto'}</button><button class="see">Ver información</button><button class="no">Cancelar</button></div>`;
  ask.hidden=false;const done=()=>{ask.hidden=true};
  ask.querySelector('.go').onclick=()=>{done();if(l.play)onPlay(l.play);else if(l.demo)demo(l);else open(l.url,'_blank','noopener')};
  ask.querySelector('.see').onclick=()=>{done();info(n)};ask.querySelector('.no').onclick=done;
  ask.querySelector(can?'.go':'.see').focus();
 }
 const cv=()=>pdf('curriculum','Currículum.pdf');
 const notes=()=>pdf('sobre-mi','Sobre mí.pdf');
 const skills=()=>win('skills',{title:'Tecnologías',app:'Tecnologías',w:640,h:440,build:b=>b.innerHTML=skillsHtml});
 const links=b=>b.querySelectorAll('a[href^=http]').forEach(a=>{a.target='_blank';a.rel='noreferrer'});
 async function copy(t){try{await navigator.clipboard.writeText(t);return true}catch{const a=el('textarea');a.value=t;a.style.cssText='position:fixed;opacity:0';root.append(a);a.select();const ok=document.execCommand('copy');a.remove();return ok}}
 const mail=()=>win('mail',{title:'Contacto',app:'Correo',w:520,h:330,cls:'mailw',build:b=>{b.innerHTML=`<p class="to">Para: <b>${esc(email)}</b></p>${D.contact}<div class="actions"><a class="btn" href="mailto:${esc(email)}">Escribir un correo</a><button class="btn2">Copiar dirección</button></div>`;links(b);
  const c=b.querySelector('.btn2');c.onclick=async()=>{c.textContent=await copy(email)?'Dirección copiada':'Selecciona la dirección y cópiala'}}});
 const techs=Object.values(D.skills).map(([n,v])=>[n,v.split(/,\s*(?![^()]*\))/).length]),total=techs.reduce((a,[,c])=>a+c,0);
 const imac=()=>real.imac?`<img class="machine" src="${real.imac}" alt="">`:`<div class="who">NS</div>`;
 const rows=list=>`<dl>${list.map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
 const specs=()=>[['Chip','Full Stack Semi Senior'],['Memoria',`${total} tecnologías`],['Disco de arranque','Managua HD'],['Número de serie','KLOUTDEVS'],['macOS','KloutDevs 27']];
 const settings=(where='Información')=>{const s=win('settings',{title:'Ajustes del Sistema',app:'Ajustes',w:640,h:430,cls:'prefs',build:()=>{}});
  const draw=at=>{s.body.innerHTML=`<div class="side"><div class="account"><div class="who">NS</div><p><b>Nahuel Schmidt</b><small>Cuenta personal</small></p></div>${['Información','Almacenamiento','Apariencia'].map(p=>`<button aria-pressed="${p===at}">${p}</button>`).join('')}</div><div class="pane"><h3>${at}</h3></div>`;
   s.body.querySelectorAll('.side button').forEach(b=>b.onclick=()=>draw(b.textContent));const pane=s.body.querySelector('.pane');
   if(at==='Información')pane.insertAdjacentHTML('beforeend',`${imac()}${rows([['Nombre','La computadora de Nahuel'],...specs(),['Pantalla',`${screen.clientWidth} × ${screen.clientHeight}`],['Ubicación','Managua, Nicaragua (GMT-6)'],['Hecha con','Astro, Three.js y Blender']])}`);
   else if(at==='Almacenamiento')pane.insertAdjacentHTML('beforeend',`<p><b>Managua HD</b><br><small>${total} tecnologías guardadas</small></p><div class="storage">${techs.map(([,c],i)=>`<i style="flex:${c};--c:var(--k${i})"></i>`).join('')}</div><ul class="legend">${techs.map(([n,c],i)=>`<li><i style="--c:var(--k${i})"></i><span>${esc(n)}</span><b>${c}</b></li>`).join('')}</ul><button class="btn2">Ver todas</button>`);
   else pane.insertAdjacentHTML('beforeend',`<p>Cambia el escritorio y también la hora de la página.</p><div class="looks">${[[true,'De día'],[false,'De noche']].map(([l,n])=>`<button data-light="${l}" aria-pressed="${isLight()===l}"><img src="${paper(l)}" alt=""><span>${n}</span></button>`).join('')}</div>`);
   pane.querySelector('.btn2')?.addEventListener('click',skills);
   pane.querySelectorAll('.looks button').forEach(x=>x.onclick=()=>{if(String(isLight())!==x.dataset.light)onTheme();draw(at)})};
  draw(where)};
 const about=()=>win('about',{title:'',app:'Finder',w:300,h:470,cls:'about',build:b=>{b.innerHTML=`${imac()}<h3>iMac</h3><small>Modelado en Blender, 2026</small>${rows(specs())}<button class="btn2">Más información…</button><p class="legal">Nahuel Schmidt · Argentino en Managua</p>`;b.querySelector('.btn2').onclick=()=>settings()}});

 function terminal(){
  win('term',{title:'nahuel — zsh',app:'Terminal',w:620,h:390,cls:'term',build:b=>{
   b.innerHTML=`<div class="out"></div><label><span class="ps">nahuel@kloutdevs ~ %</span><input type="text" aria-label="Comando" autocomplete="off" autocapitalize="off" spellcheck="false"></label>`;
   const out=b.querySelector('.out'),inp=b.querySelector('input'),ps=b.querySelector('.ps'),past=[];let at=0,cwd=[];
   const print=(t,c='')=>{const p=el('p',c);p.textContent=t;out.append(p)};
   const plain=parts=>parts.map(([k,keys])=>{const j=job(k);return `${j.role} (${j.dates})\n`+(keys||Object.keys(j.items)).map(i=>`  - ${j.items[i]}`).join('\n')}).join('\n\n');
   // a tiny file system: one folder per project, each with its info and, when there is one, its link
   const ROOT={};
   for(const [n,parts] of[...PROJECTS,['Session Replay',null]])ROOT[slug(n)]={name:n,dir:{'info.txt':()=>parts?plain(parts):text(D.projects),...(LINKS[n]?.url?{'enlace.txt':()=>LINKS[n].url}:{})}};
   ROOT['sobre-mi.txt']=()=>D.summary;ROOT['contacto.txt']=()=>text(D.contact);
   const resolve=path=>{let parts=[...cwd],s=(path||'').trim();if(/^(~|\/)/.test(s)){parts=[];s=s.replace(/^~?\/?/,'')}for(const x of s.split('/')){if(!x||x==='.')continue;if(x==='..')parts.pop();else parts.push(slug(x.replace(/\.txt$/,''))+(/\.txt$/.test(x)?'.txt':''))}
    let node={dir:ROOT};for(const x of parts){node=node.dir?.[x];if(!node)return {parts}}return {node,parts}};
   const names=node=>Object.entries(node.dir).map(([k,v])=>v.dir?k+'/':k);
   const where=()=>cwd.length?cwd[cwd.length-1]:'~';
   const HELP='Comandos:\n  ls [carpeta]      lista lo que hay\n  cd <carpeta>      entra en una carpeta (cd .. para volver)\n  cat <archivo>     lee un archivo o el resumen de un proyecto\n  open <nombre>     abre un proyecto o una app\n  pwd               dónde estás\n  whoami            quién soy\n  experiencia       todos mis empleos\n  skills            tecnologías\n  contacto          cómo escribirme\n  neofetch          datos de la computadora\n  history           comandos anteriores\n  clear             limpia la pantalla\n  exit              cierra la terminal';
   const APPNAMES={finder:()=>finder(),cv,notas:notes,correo:mail,ajustes:()=>settings(),tecnologias:skills};
   const run={help:()=>HELP,ayuda:()=>HELP,
    ls:a=>{const r=resolve(a);return !r.node?`ls: ${a}: no existe`:r.node.dir?names(r.node).join('   '):a},
    cd:a=>{const r=resolve(a||'~');if(!r.node)return `cd: no existe la carpeta: ${a}`;if(!r.node.dir)return `cd: no es una carpeta: ${a}`;cwd=r.parts;ps.textContent=`nahuel@kloutdevs ${where()} %`;return ''},
    cat:a=>{if(!a)return 'cat: escribe el nombre de un archivo';const r=resolve(a);if(!r.node)return `cat: ${a}: no existe. Escribe ls para ver los nombres.`;return r.node.dir?(r.node.dir['info.txt']?.()||`cat: ${a}: es una carpeta`):r.node()},
    open:a=>{const app=APPNAMES[norm(a||'')];if(app){setTimeout(app);return ''}if(/^sobre-mi/.test(norm(a||''))){setTimeout(notes);return ''}const r=resolve(a||'.');if(r.node?.name){setTimeout(()=>confirmProject(r.node.name));return ''}return `open: ${a||'.'}: no hay nada para abrir. Prueba con una carpeta o con ${Object.keys(APPNAMES).join(', ')}`},
    pwd:()=>'/Users/nahuel'+cwd.map(x=>'/'+x).join(''),
    whoami:()=>`${D.name}\n${D.title}`,contacto:()=>text(D.contact),skills:()=>Object.values(D.skills).map(([n,v])=>`${n}: ${v}`).join('\n\n'),
    experiencia:()=>plain(D.jobs.map(j=>[j.key])),date:()=>new Date().toLocaleString('es'),echo:a=>a||' ',
    history:()=>past.map((l,i)=>`${String(i+1).padStart(3)}  ${l}`).join('\n'),
    neofetch:()=>`nahuel@kloutdevs\n-------------\nSistema: macOS KloutDevs 27\nBase:    Astro + Three.js\nModelo:  hecho en Blender\nZona:    GMT-6, Managua\nEstado:  ${D.availability}`,
    sudo:()=>'Buen intento. Aquí no hace falta: todo está a la vista.',
    clear:()=>{out.innerHTML='';return ''},exit:()=>{setTimeout(()=>close('term'));return ''}};
   print('Escribe help para ver los comandos.','dim');
   inp.onkeydown=e=>{
    if(e.key==='Enter'){const line=inp.value.trim();inp.value='';print(ps.textContent+' '+line,'cmd');if(line){past.push(line);at=past.length;const [c,...a]=line.split(/\s+/);const f=run[c.toLowerCase()];const r=f?f(a.join(' ')):`zsh: comando no encontrado: ${c}`;if(r)print(r)}b.scrollTop=b.scrollHeight}
    else if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();at=Math.max(0,Math.min(past.length,at+(e.key==='ArrowUp'?-1:1)));inp.value=past[at]||''}
    else if(e.key==='Tab'){e.preventDefault();const cut=inp.value.lastIndexOf(' ')+1,word=inp.value.slice(cut);
     const slash=word.lastIndexOf('/')+1,base=word.slice(0,slash),dir=resolve(base||'.').node;
     const pool=cut?(dir?.dir?names(dir):[]):Object.keys(run).map(x=>x+' ');const hit=pool.find(x=>x.startsWith(word.slice(slash)));if(hit)inp.value=inp.value.slice(0,cut)+base+hit}};
   b.onclick=()=>{if(!getSelection().toString())inp.focus()};
  }});
  if(matchMedia('(pointer:fine)').matches)wins.get('term').body.querySelector('input').focus();
 }

 // ---- dock
 const APPS=[['Finder','finder',()=>finder()],['Vista Previa','cv',cv],['Notas','notes',()=>win('notes',{title:'Notas',app:'Notas',w:460,h:320,cls:'notes',build:b=>{b.innerHTML=`<h3>Sobre mí</h3><p>${esc(D.summary)}</p><button class="btn2">Abrir en PDF</button>`;b.querySelector('button').onclick=notes}})],['Terminal','term',terminal],['Tecnologías','skills',skills],['Correo','mail',mail],['Ajustes','settings',()=>settings()]];
 for(const [app,icon,open] of APPS){const b=el('button','app',`${ICON[icon]()}<span>${app==='Vista Previa'?'Currículum':app}</span>`);b.dataset.app=app;b.setAttribute('aria-label',app==='Vista Previa'?'Currículum':app);
  b.onclick=()=>{const mine=[...wins].filter(([,s])=>s.app===app);if(mine.length){const [id,s]=mine.sort((a,c)=>c[1].el.style.zIndex-a[1].el.style.zIndex)[0];s.el.hidden=false;s.el.classList.remove('min');focus(id)}else{b.classList.remove('jump');void b.offsetWidth;b.classList.add('jump');open()}};dock.append(b)}
 function renderDock(){dock.querySelectorAll('.app').forEach(b=>b.classList.toggle('running',[...wins.values()].some(s=>s.app===b.dataset.app)))}
 if(matchMedia('(pointer:fine)').matches&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  dock.addEventListener('pointermove',e=>dock.querySelectorAll('.app').forEach(b=>{const r=b.getBoundingClientRect(),d=Math.abs(e.clientX-(r.left+r.width/2));b.style.setProperty('--s',1+.42*Math.max(0,1-d/120)**2)}));
  dock.addEventListener('pointerleave',()=>dock.querySelectorAll('.app').forEach(b=>b.style.setProperty('--s',1)));
 }

 // ---- desktop icons
 for(const [name,svg,open] of[['Proyectos',folder(),()=>finder('Proyectos')],['Currículum.pdf',doc('PDF'),cv],['Sobre mí.pdf',doc('PDF'),notes]]){const b=el('button','file',`${svg}<span>${name}</span>`);b.onclick=open;$('.mac-icons').append(b)}

 // ---- menu bar
 const MENUS={
  logo:()=>[['Acerca de esta computadora',about],['Ajustes del Sistema…',()=>settings()],['—'],['Ver mi recorrido',onReplay,!canReplay()],['Bloquear pantalla',()=>showLock(false)],['—'],['Levantarse del escritorio',onStandUp]],
  Archivo:()=>[['Nueva ventana del Finder',()=>finder()],['Buscar',()=>search()],['Cerrar ventana',()=>close(active),!active]],
  Ver:()=>[[isLight()?'Modo de noche':'Modo de día',onTheme],[root.classList.contains('full')?'Salir de pantalla completa':'Pantalla completa',()=>root.classList.toggle('full'),root.classList.contains('small')]],
  Ventana:()=>[['Minimizar',()=>minimize(active),!active],['Ampliar',()=>wins.get(active)?.el.classList.toggle('zoomed'),!active],...(wins.size?[['—']]:[]),...[...wins].map(([id,s])=>[s.title,()=>{s.el.hidden=false;s.el.classList.remove('min');focus(id)}])],
 };
 function renderBar(){
  const name=active&&wins.get(active)?.app||'Finder',title=bar.querySelector('b');
  if(title){if(title.textContent!==name)title.textContent=name;return}
  bar.innerHTML=`<button class="m logo" data-m="logo" aria-label="Menú Apple">${real.apple?`<i class="apple" style="--logo:url(${real.apple})"></i>`:'NS'}</button><b>${name}</b>${['Archivo','Ver','Ventana'].map(m=>`<button class="m" data-m="${m}">${m}</button>`).join('')}<span class="sp"></span><button class="r" data-r="search" aria-label="Buscar"><svg viewBox="0 0 16 16"><circle cx="6.5" cy="6.5" r="4.5"/><path d="M10 10l4 4"/></svg></button><button class="r leave" data-r="leave">Levantarse</button><time></time>`;
  bar.querySelectorAll('.m').forEach(b=>{b.onclick=e=>{e.stopPropagation();openMenu===b.dataset.m?hideMenu():showMenu(b.dataset.m)};b.onpointerenter=()=>{if(openMenu&&openMenu!==b.dataset.m)showMenu(b.dataset.m)}});
  bar.querySelector('[data-r=search]').onclick=e=>{e.stopPropagation();search()};
  bar.querySelector('[data-r=leave]').onclick=onStandUp;tick();
 }
 let openMenu=null;
 function showMenu(m){openMenu=m;spot.hidden=true;const b=bar.querySelector(`[data-m="${m}"]`);menu.innerHTML='';
  for(const [label,run,off] of MENUS[m]()){if(label==='—'){menu.append(el('hr'));continue}const x=el('button','',esc(label));x.disabled=!!off;x.onclick=()=>{hideMenu();run()};menu.append(x)}
  menu.hidden=false;menu.style.left=Math.min(b.offsetLeft,screen.clientWidth-240)+'px';bar.querySelectorAll('.m').forEach(x=>x.classList.toggle('on',x===b))}
 function hideMenu(){openMenu=null;menu.hidden=true;bar.querySelectorAll('.m').forEach(x=>x.classList.remove('on'))}
 function tick(){const d=new Date(),day=d.toLocaleDateString('es',{weekday:'short',day:'numeric',month:'short'}).replace(/[.,]/g,''),hm=d.toLocaleTimeString('es',{hour:'2-digit',minute:'2-digit'});const t=bar.querySelector('time');if(t)t.innerHTML=`<span>${day}</span> ${hm}`;$('.mac-lock .time').textContent=hm;$('.mac-lock .when').textContent=d.toLocaleDateString('es',{weekday:'long',day:'numeric',month:'long'})}
 setInterval(tick,5000);

 // ---- search
 const input=spot.querySelector('input'),results=spot.querySelector('ul');let hits=[],sel=0;
 const INDEX=[...APPS.map(([a,,open])=>[a==='Vista Previa'?'Currículum':a,'App',open,a]),...PROJECTS.map(([n,p])=>[n,'Proyecto',()=>confirmProject(n),projectHtml(p)]),['Session Replay','Proyecto',()=>confirmProject('Session Replay'),D.projects],...D.jobs.map(j=>[j.role,'Empleo',()=>jobDoc(j),jobHtml(j)])];
 function find(){const q=norm(input.value.trim());hits=q?INDEX.filter(x=>norm(x[0]).includes(q)).concat(INDEX.filter(x=>!norm(x[0]).includes(q)&&norm(x[3]).includes(q))).slice(0,7):[];sel=0;paint()}
 function paint(){results.innerHTML='';hits.forEach((h,i)=>{const li=el('li');const b=el('button',i===sel?'on':'',`<span>${esc(h[0])}</span><small>${h[1]}</small>`);b.onclick=()=>choose(i);li.append(b);results.append(li)});if(input.value.trim()&&!hits.length)results.innerHTML='<li class="none">No hay resultados</li>'}
 function choose(i){const h=hits[i];if(!h)return;spot.hidden=true;h[2]()}
 function search(){hideMenu();spot.hidden=false;input.value='';find();input.focus()}
 input.oninput=find;
 input.onkeydown=e=>{if(e.key==='Enter')choose(sel);else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();sel=(sel+(e.key==='ArrowDown'?1:hits.length-1))%(hits.length||1);paint()}};
 screen.addEventListener('pointerdown',e=>{if(!e.target.closest('.mac-menu,.mac-bar'))hideMenu();if(!e.target.closest('.mac-spot,[data-r=search]'))spot.hidden=true});

 // ---- look, lock, keys
 const papers={};const paper=l=>papers[l]??=wallpaper(l).toDataURL('image/jpeg',.9);
 function theme(){screen.classList.toggle('light',isLight());const img=`url(${paper(isLight())})`;if(screen.style.backgroundImage.length!==img.length+2){screen.style.backgroundImage=img;lock.style.backgroundImage=`linear-gradient(#0a0c1866,#0a0c1866),${img}`}}
 function showLock(auto=true){hideMenu();spot.hidden=true;lock.classList.remove('gone');clearTimeout(unlockTimer);if(auto)unlockTimer=setTimeout(unlock,1300)}
 function unlock(){clearTimeout(unlockTimer);lock.classList.add('gone');if(!wins.size){finder('Proyectos')}}
 lock.querySelector('button').onclick=unlock;
 function key(e){
  if(e.key==='Escape'){if(!ask.hidden)ask.hidden=true;else if(openMenu)hideMenu();else if(!spot.hidden)spot.hidden=true;else onStandUp();return}
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();search()}
 }
 renderBar();renderDock();theme();
 return {
  wake(){root.classList.add('on');theme();renderBar();tick();showLock(true)},
  sleep(){root.classList.remove('on');hideMenu();spot.hidden=true;ask.hidden=true;clearTimeout(unlockTimer);document.activeElement?.blur()},
  theme,key,
 };
}
