// panels, filled with the approved CV text, whole
const $=s=>document.querySelector(s),body=$('#body');
const DATA=JSON.parse($('#cv').textContent);
export const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;');
const jobHtml=(j,keys)=>`<article><h3>${esc(j.role)}</h3><small>${esc([j.dates,j.subtitle].filter(Boolean).join(', '))}</small><ul>${(keys||Object.keys(j.items)).filter(k=>j.items[k]).map(k=>`<li>${esc(j.items[k])}</li>`).join('')}</ul></article>`;
export const job=k=>DATA.jobs.find(j=>j.key===k);
const APPS={'Trading':[['devologic',['trading','trading_liderazgo','migraciones','pagos']],['auditoria_pagos']],'Oficina virtual':[['tricolors']],'Trucardo':[['escalia',['trucardo']]],'Escalia One':[['escalia',['one']]],'Veterinaria':[['crearven',['veterinaria']]],'Simulador':[['simulador']],'Toda mi experiencia':DATA.jobs.map(j=>[j.key])};
export const visited=[];
let replay;
export const onReplay=fn=>replay=fn;
export function computer(app='Trading'){body.innerHTML=`<div class="apps">${Object.keys(APPS).map(a=>`<button aria-pressed="${a===app}">${a}</button>`).join('')}<button id="rec">Ver mi recorrido</button></div>${APPS[app].map(([k,keys])=>jobHtml(job(k),keys)).join('')}<p>${DATA.contact}</p>`;
 body.querySelectorAll('.apps button:not(#rec)').forEach(b=>b.onclick=()=>computer(b.textContent));$('#rec').onclick=replay;$('#rec').disabled=!visited.length}
export function stack(){body.innerHTML=Object.values(DATA.skills).map(([n,v])=>`<article><h3>${esc(n)}</h3><p>${esc(v)}</p></article>`).join('')}
export function characters(sel=0){const C=[['El capitán','Liderazgo','crearven',['liderazgo','equipo']],['El de la interfaz','Frontend','tricolors',['lider','refactor']],['El de los pagos','Backend','auditoria_pagos'],['El que lo publica','Despliegue','crearven',['ventas_servidor']]];
 const [n,,k,keys]=C[sel];body.innerHTML=`<p>Elige tu personaje. Todos soy yo.</p><div class="row chars">${C.map((c,i)=>`<button aria-pressed="${i===sel}">${c[0]}<br><small>${c[1]}</small></button>`).join('')}</div>${jobHtml(job(k),keys)}`;
 body.querySelectorAll('.chars button').forEach((b,i)=>b.onclick=()=>characters(i))}
