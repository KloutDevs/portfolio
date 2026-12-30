// Preview: shows a PDF page by page, with zoom, the file itself one click away and its links working.
let lib;
async function pdfjs(){if(!lib){const [p,w]=await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'),import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')]);p.GlobalWorkerOptions.workerSrc=w.default;lib=p}return lib}

export function viewer(body,url,name){
 body.innerHTML=`<div class="tools"><span class="count">Abriendo…</span><button class="less" aria-label="Reducir">−</button><button class="more" aria-label="Ampliar">+</button><a href="${url}" target="_blank" rel="noopener">Abrir en pestaña</a><a href="${url}" download="${name}">Descargar</a></div><div class="pages"></div>`;
 const pages=body.querySelector('.pages'),count=body.querySelector('.count');let doc,zoom=1,width=0,turn=0,timer;
 async function draw(){
  const mine=++turn,avail=Math.min(720,pages.clientWidth-28);if(!doc||avail<100)return;width=pages.clientWidth;const out=[];
  for(let n=1;n<=doc.numPages;n++){
   const page=await doc.getPage(n),scale=avail*zoom/page.getViewport({scale:1}).width,view=page.getViewport({scale}),dpr=Math.min(2,devicePixelRatio||1);
   const sheet=document.createElement('div'),c=document.createElement('canvas');sheet.className='page';sheet.style.width=view.width+'px';sheet.style.height=view.height+'px';
   c.width=Math.floor(view.width*dpr);c.height=Math.floor(view.height*dpr);c.setAttribute('role','img');c.setAttribute('aria-label',`Página ${n} de ${doc.numPages}`);sheet.append(c);
   await page.render({canvas:c,viewport:view,transform:dpr===1?null:[dpr,0,0,dpr,0,0]}).promise;
   for(const a of await page.getAnnotations()){if(!a.url)continue;const [x1,y1]=view.convertToViewportPoint(a.rect[0],a.rect[1]),[x2,y2]=view.convertToViewportPoint(a.rect[2],a.rect[3]),el=document.createElement('a');el.href=a.url;el.target='_blank';el.rel='noopener';el.setAttribute('aria-label',a.url);
    Object.assign(el.style,{left:Math.min(x1,x2)+'px',top:Math.min(y1,y2)+'px',width:Math.abs(x2-x1)+'px',height:Math.abs(y2-y1)+'px'});sheet.append(el)}
   if(mine!==turn)return;out.push(sheet);
  }
  pages.replaceChildren(...out);
 }
 body.querySelector('.less').onclick=()=>{zoom=Math.max(.5,zoom/1.2);draw()};
 body.querySelector('.more').onclick=()=>{zoom=Math.min(2.5,zoom*1.2);draw()};
 new ResizeObserver(()=>{if(pages.clientWidth&&Math.abs(pages.clientWidth-width)>8){clearTimeout(timer);timer=setTimeout(draw,160)}}).observe(pages);
 (async()=>{try{doc=await(await pdfjs()).getDocument({url}).promise;count.textContent=doc.numPages===1?'1 página':`${doc.numPages} páginas`;await draw()}
  catch(e){console.warn(e);count.textContent='No se pudo mostrar. Usa «Abrir en pestaña».'}})();
}
