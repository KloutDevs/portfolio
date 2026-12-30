// The computer's documents, written as real PDFs when the site is built.
import {PDFDocument,StandardFonts,rgb,PDFName,PDFString} from 'pdf-lib';
import cv from '../../data/cv.json';
import {PROJECTS,slug} from '../../data/projects.js';

// the garage goes by the name its owner uses, not the one on the formal CV
const NAME='Nahuel Schmidt';
const job=k=>cv.jobs.find(j=>j.key===k);
const lines=html=>html.replace(/<\/(p|section)>/g,'\n').replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').split('\n').map(s=>s.trim()).filter(Boolean);
const profile=cv.profiles.base;
const contact=b=>lines(cv.contact).forEach(t=>b.text(t,{size:9.5,color:'mut',after:1}));
const entry=(b,j,keys)=>{b.text(j.role,{size:12,bold:true,after:1,keep:60});b.text([j.dates,j.subtitle].filter(Boolean).join(' · '),{size:9,color:'mut',after:5});
 for(const k of keys||Object.keys(j.items))if(j.items[k])b.text(j.items[k],{bullet:true,after:4});b.gap(9)};
const skills=b=>Object.values(cv.skills).forEach(([n,v])=>{b.text(n,{bold:true,after:1,keep:30});b.text(v,{after:8})});
const head=(b,title,sub)=>{b.text(title,{size:21,bold:true,after:3});if(sub)b.text(sub,{size:11,color:'accent',after:5});contact(b);b.rule()};

const DOCS={
 curriculum:{title:`Currículum de ${NAME}`,write:b=>{head(b,NAME,profile.title);b.text(cv.availability,{size:9.5,color:'mut'});
  b.heading('Perfil');b.text(profile.summary);b.heading('Experiencia');cv.jobs.forEach(j=>entry(b,j));b.heading('Tecnologías');skills(b);b.heading('Formación');lines(cv.education).forEach(t=>b.text(t,{after:5}))}},
 'sobre-mi':{title:`Sobre ${NAME}`,write:b=>{head(b,NAME,profile.title);b.heading('Sobre mí');b.text(profile.summary);b.text(cv.availability,{color:'mut'});b.heading('Formación');lines(cv.education).forEach(t=>b.text(t,{after:5}))}},
 'session-replay':{title:'Session Replay para Grafana',write:b=>{head(b,'Session Replay para Grafana',NAME);lines(cv.projects).forEach(t=>b.text(t))}},
};
for(const [name,parts] of PROJECTS)DOCS[slug(name)]={title:name,write:b=>{head(b,name,`Proyecto de ${NAME}`);parts.forEach(([k,keys])=>entry(b,job(k),keys))}};
for(const j of cv.jobs)DOCS['empleo-'+slug(j.key)]={title:j.role,write:b=>{head(b,NAME,profile.title);entry(b,j)}};

export const getStaticPaths=()=>Object.keys(DOCS).map(doc=>({params:{doc}}));

export async function GET({params}){
 const doc=DOCS[params.doc],pdf=await PDFDocument.create();pdf.setTitle(doc.title);pdf.setAuthor(NAME);pdf.setLanguage('es');
 const font=await pdf.embedFont(StandardFonts.Helvetica),strong=await pdf.embedFont(StandardFonts.HelveticaBold);
 const W=595.28,H=841.89,M=54,COL={ink:rgb(.11,.11,.13),mut:rgb(.38,.4,.45),accent:rgb(.12,.37,.77),line:rgb(.82,.83,.86)};
 let page,y;const add=()=>{page=pdf.addPage([W,H]);y=H-M};add();
 const room=h=>{if(y-h<M)add()};
 const link=(x,base,w,size,url)=>{const a=pdf.context.register(pdf.context.obj({Type:'Annot',Subtype:'Link',Rect:[x,base-2,x+w,base+size],Border:[0,0,0],A:{Type:'Action',S:'URI',URI:PDFString.of(url)}}));
  const list=page.node.lookup(PDFName.of('Annots'));if(list)list.push(a);else page.node.set(PDFName.of('Annots'),pdf.context.obj([a]))};
 const b={
  gap:h=>{y-=h},
  rule(){y-=8;page.drawLine({start:{x:M,y},end:{x:W-M,y},thickness:.7,color:COL.line});y-=16},
  heading(t){room(80);y-=10;b.text(t,{size:13.5,bold:true,after:3});page.drawLine({start:{x:M,y},end:{x:W-M,y},thickness:.7,color:COL.line});y-=12},
  text(t,{size=10.5,bold=false,color='ink',after=6,bullet=false,keep=0}={}){
   const f=bold?strong:font,x=M+(bullet?12:0),max=W-M-x,step=size*1.42,rows=[''];
   for(const word of String(t).replace(/\s+/g,' ').trim().split(' ')){const next=rows.at(-1)?rows.at(-1)+' '+word:word;if(f.widthOfTextAtSize(next,size)>max&&rows.at(-1))rows.push(word);else rows[rows.length-1]=next}
   room(keep||Math.min(rows.length,2)*step);
   rows.forEach((row,i)=>{room(step);y-=step;const base=y+size*.3;
    if(bullet&&!i)page.drawText('–',{x:M,y:base,size,font,color:COL.mut});
    page.drawText(row,{x,y:base,size,font:f,color:COL[color]});
    for(const m of row.matchAll(/(?:linkedin\.com|github\.com|https:\/\/)\S*[\w/-]/g))link(x+f.widthOfTextAtSize(row.slice(0,m.index),size),base,f.widthOfTextAtSize(m[0],size),size,m[0].startsWith('http')?m[0]:'https://'+m[0])});
   y-=after;
  },
 };
 doc.write(b);
 pdf.getPages().forEach((p,i,all)=>{if(all.length>1)p.drawText(`${i+1} de ${all.length}`,{x:W-M-34,y:28,size:8.5,font,color:COL.mut})});
 return new Response(await pdf.save(),{headers:{'content-type':'application/pdf'}});
}
