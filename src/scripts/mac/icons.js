// Dock and desktop icons, drawn here as SVG.
// The real ones come from the Mac that builds the site (scripts/sync-mac-icons.mjs); they are optional.
const files=import.meta.glob('../../assets/mac/*.png',{eager:true,query:'?url',import:'default'});
export const real=Object.fromEntries(Object.entries(files).map(([p,u])=>[p.split('/').pop().slice(0,-4),u]));
const pic=name=>`<img src="${real[name]}" alt="" draggable="false">`;
let n=0;
const tile=(a,b,body)=>{const id='g'+(n++);return `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect x="3" y="3" width="58" height="58" rx="14" fill="url(#${id})"/><rect x="3.5" y="3.5" width="57" height="57" rx="13.5" fill="none" stroke="#fff" stroke-opacity=".28"/>${body}</svg>`};
export const ICON={
 finder:()=>tile('#5cc0ff','#1668dd','<path d="M10 20a6 6 0 0 1 6-6h10l5 6h17a6 6 0 0 1 6 6v18a6 6 0 0 1-6 6H16a6 6 0 0 1-6-6z" fill="#fff" fill-opacity=".95"/><path d="M10 29h44v15a6 6 0 0 1-6 6H16a6 6 0 0 1-6-6z" fill="#d7ecff"/>'),
 cv:()=>tile('#ffffff','#d9dde4','<path d="M18 11h21l9 9v33H18z" fill="#fff" stroke="#9aa3b2"/><path d="M39 11v9h9z" fill="#c3cad6"/><circle cx="27" cy="25" r="5" fill="#2f6fe0"/><path d="M35 23h9M35 28h7M23 36h20M23 41h20M23 46h13" stroke="#5b6474" stroke-width="2.4" stroke-linecap="round"/>'),
 term:()=>tile('#4a4d55','#14151a','<rect x="10" y="12" width="44" height="40" rx="6" fill="#0b0c10"/><path d="M17 23l8 7-8 7" fill="none" stroke="#7dffa1" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M29 40h13" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>'),
 notes:()=>tile('#fffdf4','#f4ead0','<path d="M3 17C3 9 9 3 17 3h30c8 0 14 6 14 14v3H3z" fill="#ffc933"/><path d="M13 31h38M13 40h38M13 49h24" stroke="#a89c7c" stroke-width="2.6" stroke-linecap="round"/>'),
 mail:()=>tile('#6fd0ff','#1b74ee','<rect x="11" y="18" width="42" height="29" rx="4" fill="#fff"/><path d="M12 20l20 16 20-16" fill="none" stroke="#3b8ae8" stroke-width="2.8" stroke-linejoin="round"/>'),
 skills:()=>tile('#b08bff','#5b2fc0','<path d="M25 20l-12 12 12 12M39 20l12 12-12 12" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>'),
 settings:()=>tile('#c9ced8','#6c7380',`<circle cx="32" cy="32" r="17" fill="none" stroke="#2b2f38" stroke-width="7" stroke-dasharray="7 6.35"/><circle cx="32" cy="32" r="13" fill="#e9ecf1" stroke="#2b2f38" stroke-width="3"/><circle cx="32" cy="32" r="4.5" fill="#2b2f38"/>`),
};
for(const k of Object.keys(ICON))if(real[k]){ICON[k]=()=>pic(k)}
export const folder=()=>real.folder?pic('folder'):`<svg viewBox="0 0 64 52" aria-hidden="true"><path d="M3 10a6 6 0 0 1 6-6h15l6 6h25a6 6 0 0 1 6 6v4H3z" fill="#3f97dd"/><rect x="3" y="15" width="58" height="34" rx="6" fill="#6dc0f5"/><rect x="3" y="15" width="58" height="3" rx="1.5" fill="#b8e2ff"/></svg>`;
export const doc=ext=>real.doc?`<span class="sheeticon">${pic('doc')}<b>${ext}</b></span>`:`<svg viewBox="0 0 52 64" aria-hidden="true"><path d="M5 6a4 4 0 0 1 4-4h25l13 13v43a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z" fill="#fff" stroke="#aab1bd"/><path d="M34 2v13h13z" fill="#d3d8e0"/><path d="M13 24h26M13 31h26M13 38h18" stroke="#98a0ae" stroke-width="2.6" stroke-linecap="round"/><text x="26" y="55" font-size="11" font-weight="700" text-anchor="middle" fill="#2f6fe0">${ext}</text></svg>`;
