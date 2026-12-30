// stone grain and 16 x 16 icons, drawn here so nothing is downloaded or borrowed
export const art=(size,paint)=>{const c=document.createElement('canvas');c.width=c.height=size;paint(c.getContext('2d'));return `url(${c.toDataURL()})`};
document.documentElement.style.setProperty('--grain',art(16,x=>{for(let i=0;i<256;i++){const v=(i*73+(i>>4)*151)%97;x.fillStyle=v<30?'#00000022':v>72?'#ffffff1c':'#00000000';x.fillRect(i%16,i>>4,1,1)}}));
const INK={k:'#15161c',w:'#f4f1ea',g:'#8d929e',b:'#4aa3e8',r:'#d9402f',y:'#ffd451',n:'#8a5a32',s:'#e3ad82',h:'#4a2e1c',o:'#e8832c'};
export const ICONS={
 pc:['kkkkkkkkkkkkkk','kbbbbbbbbbbbbk','kbwwbbbbbbbbbk','kbbbbbbbbbbbbk','kbwwwwbbbbbbbk','kbbbbbbbbbbbbk','kkkkkkkkkkkkkk','.....kggk.....','...kkkkkkkk...','...kggggggk...'],
 stack:['.........ggg..','........ggg...','........ggg..g','........gggggg','.......ggggggg','......gggg....','.....nnn......','....nnn.......','...nnn........','..nnn.........','.nnn..........','.nn...........'],
 tv:['..hhhhhhhhhh..','..hhhhhhhhhh..','..hssssssssh..','..ssssssssss..','..swbsssbwss..','..ssssssssss..','..ssssnnssss..','..sshhhhhhss..','..ssssssssss..'],
 truco:['...kkkkkkk....','...kwwwwwk....','kkkkkkkwwk....','kwwwwwkrwk....','kwrwrwkwwk....','kwrrrwkwwk....','kwwrwwkwwk....','kwwwwwkkkk....','kwwwwwk.......','kkkkkkk.......'],
 volley:['....kkkkkk....','..kkwwwbwwkk..','.kwwwwbbwwwwk.','.kyywwbwwwbbk.','kwwyywbwbbwwwk','kwwwyyybbwwwwk','kwwwwwbywwwwwk','kbbwwbwwyywwwk','.kwbbwwwwwyyk.','.kwwwwwwwwwwk.','..kkwwwwwwkk..','....kkkkkk....'],
 moto:['........kk....','.......kgk....','...rrrrrrgk...','..kkrrrrrr.g..','.rrrggggg..g..','.kkk.ggg..kkk.','kgggk.....kgggk','kgkgk.....kgkgk','kgggk.....kgggk','.kkk.......kkk.']};
export const icon=rows=>art(16,x=>{const top=16-rows.length>>1;rows.forEach((r,j)=>[...r].forEach((c,i)=>{if(!INK[c])return;x.fillStyle=INK[c];x.fillRect(i+(16-Math.max(...rows.map(l=>l.length))>>1),j+top,1,1)}))});
