import type {DNA,Gesture} from './universe.ts';

export const KINDS=['appel','memoire','maree','constellation','contrechant','pulsation','eclipse','retour'] as const;
export type Kind=typeof KINDS[number];
export type Episode={kind:Kind;t:number;end:number;cause:string;phrase:Gesture[];character:number};
export type ResponseNote={n:number;v:number;delay:number;len:number;lane:0|1};
const bound=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const rng=(seed:number)=>{let s=seed>>>0;return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);};
const pitch=(n:number)=>{while(n<21)n+=12;while(n>108)n-=12;return n;};
const affinities:Record<string,Kind[]>={
 Brume:['eclipse','memoire','maree'],Cristal:['constellation','appel'],Racine:['maree','pulsation'],
 Ressac:['maree','pulsation','contrechant'],Éclat:['constellation','appel'],Spirale:['pulsation','contrechant'],
 Mémoire:['memoire','retour'],Souffle:['eclipse','maree'],Seuil:['appel','eclipse','contrechant'],
 Suspension:['maree','eclipse'],Constellation:['constellation','contrechant'],Dérive:['appel','memoire','contrechant']
};
export const SCENES:Record<Kind,{label:string;voices:[number,number];space:number;description:string;shape:number}>={
 appel:{label:'Un appel lointain',voices:[11,0],space:91,description:'Une petite phrase est apparue en réponse aux premières notes.',shape:1},
 memoire:{label:'Une trace qui revient',voices:[0,48],space:89,description:'Un fragment déjà joué est revenu, transformé par le temps.',shape:2},
 maree:{label:'Une marée suspendue',voices:[48,4],space:94,description:'Des notes longues se sont déposées sous le jeu.',shape:3},
 constellation:{label:'Une pluie d’éclats',voices:[11,0],space:75,description:'Des éclats ont traversé plusieurs hauteurs du clavier.',shape:4},
 contrechant:{label:'Une présence',voices:[4,0],space:75,description:'Une seconde ligne a proposé un chemin à côté des notes.',shape:5},
 pulsation:{label:'Un courant',voices:[0,4],space:65,description:'Une pulsation a fait revenir quelques notes familières.',shape:6},
 eclipse:{label:'Une éclipse',voices:[0,0],space:55,description:'L’univers s’est retiré, laissant le piano seul.',shape:7},
 retour:{label:'Le dernier écho',voices:[0,48],space:96,description:'Un fragment de la traversée est revenu pour la dernière fois.',shape:8}
};
export class Director{
 readonly seconds:number;readonly dna:DNA;readonly random:()=>number;readonly slots:number[];events:Episode[]=[];current:Episode|null=null;index=0;lastResponse=-Infinity;
 constructor(dna:DNA,seconds:number,sessionSeed:number){
  this.seconds=seconds;this.dna=dna;this.random=rng(dna.seed^sessionSeed);
  const count=bound(Math.round(seconds/23)+2,4,13);
  // Irregular windows, separated enough to hear the musical change.
  this.slots=Array.from({length:count},(_,i)=>i===count-1?seconds*.86:(.10+i*.59/(count-2)+(this.random()-.5)*.045)*seconds);
 }
 tick(t:number,notes:Gesture[]):Episode|null{
  if(this.current&&t>=this.current.end)this.current=null;
  if(this.index>=this.slots.length||!notes.length||t>=this.seconds-3)return null;
  const target=this.slots[this.index],final=this.index===this.slots.length-1;
  if(this.current&&t<this.current.end)return null;
  if(t<target)return null;
  const last=notes.at(-1)!,silence=t-last.t,recent=notes.filter(n=>n.t>=t-3);
  const sparse=silence>.9,dense=recent.length>=10;
  // Prefer openings in the playing; with continuous playing the window still resolves.
  if(!final&&!sparse&&!dense&&t<target+Math.min(3,this.seconds*.045))return null;
  const prev=this.events.at(-1)?.kind;
  const preferred=this.dna.tags.flatMap(w=>affinities[w]||[]);
  const palette:Kind[]=['appel','memoire','maree','constellation','contrechant','pulsation','eclipse'];
  const choices=palette.filter(k=>k!==prev&&!(k==='memoire'&&notes.length<3)&&!(k==='eclipse'&&silence>3));
  const score=(k:Kind)=>1+preferred.filter(x=>x===k).length*2+(sparse&&['appel','memoire','contrechant'].includes(k)?4:0)+(dense&&['maree','eclipse'].includes(k)?5:0)-(this.events.some(e=>e.kind===k)?0.85:0);
  let kind:Kind='retour';
  if(!final){
   // First meeting is deliberately not a permanent effect. Rotate unused events first.
   const unused=choices.filter(k=>!this.events.some(e=>e.kind===k));
   const pool=unused.length?unused:choices;
   let roll=this.random()*pool.reduce((a,k)=>a+score(k),0);
   kind=pool.find(k=>(roll-=score(k))<=0)||pool[0]||'appel';
  }
  const earlier=notes.filter(n=>n.t<t-5);
  const pool=kind==='retour'?notes.slice(0,Math.min(notes.length,8)):kind==='memoire'&&earlier.length?earlier.slice(Math.max(0,earlier.length-12)):notes.slice(-10);
  let phrase=pool.slice(-4);
  if(pool.length>4&&kind==='memoire'){const i=Math.floor(this.random()*(pool.length-3));phrase=pool.slice(i,i+4);}
  const next=this.slots[this.index+1]??this.seconds-.5;
  const end=Math.min(this.seconds-.7,Math.max(t+1,next-.2),t+(kind==='eclipse'?Math.min(7,this.seconds*.10):Math.min(13,this.seconds*.17)));
  const ep:Episode={kind,t,end,cause:sparse?'silence':dense?'densite':'seuil',phrase:phrase.map(n=>({...n})),character:this.random()};
  this.index++;this.current=ep;this.lastResponse=t;this.events.push(ep);return ep;
 }
 // Sparse exchanges while an episode is alive; never echo every key.
 react(t:number,n:number,v:number):ResponseNote[]{
  const ep=this.current;if(!ep||t>=ep.end||['eclipse','retour','memoire','appel','pulsation'].includes(ep.kind))return [];
  const gap=ep.kind==='maree'?3:ep.kind==='constellation'?1.1:2.4;
  if(t-this.lastResponse<gap)return [];
  this.lastResponse=t;
  if(ep.kind==='maree')return [{n:pitch(n-12),v:bound(v*.38,25,48),delay:250,len:1700,lane:0}];
  if(ep.kind==='constellation')return [{n:pitch(n+12),v:bound(v*.55,27,65),delay:450,len:180,lane:0},{n:pitch(n),v:bound(v*.35,22,44),delay:920,len:280,lane:1}];
  const anchor=ep.phrase[0]?.n??n;
  return [{n:pitch(anchor+(n>anchor?0:12)),v:bound(v*.43,25,56),delay:650,len:530,lane:0}];
 }
}
export function eventNotes(ep:Episode):ResponseNote[]{
 const p=ep.phrase;if(!p.length||ep.kind==='eclipse')return [];
 const n=p.at(-1)!.n,vel=(x:number)=>bound(x*.63,32,72);
 const out:ResponseNote[]=[];const add=(n:number,v:number,delay:number,len:number,lane:0|1=0)=>out.push({n:pitch(n),v:Math.round(v),delay:Math.round(delay),len:Math.round(len),lane});
 const spacing=bound(p.length>1?(p.at(-1)!.t-p[0].t)/(p.length-1)*1000:500,260,850);
 switch(ep.kind){
  case 'appel':p.forEach((g,i)=>add(g.n+12,vel(g.v),300+i*spacing,330,0));break;
  case 'memoire':p.forEach((g,i)=>add(g.n,vel(g.v),350+i*spacing*1.35,550,0));add(p[0].n-12,35,450,1800,1);break;
  case 'maree':add(n-12,44,300,3400);add(n,35,1000,2900,1);break;
  case 'constellation':p.forEach((g,i)=>add(g.n+(i%2===0?12:0),vel(g.v),200+i*260,180,i%2 as 0|1));break;
  case 'contrechant':p.slice().reverse().forEach((g,i)=>add(g.n+(ep.character>.5?-12:0),vel(g.v),450+i*spacing,440,0));break;
  case 'pulsation':for(let i=0;i<6;i++)add(p[i%p.length].n-(i%2===0?12:0),i%2===0?54:37,250+i*bound(spacing,320,680),200,i%2 as 0|1);break;
  case 'retour':p.forEach((g,i)=>add(g.n,vel(g.v)*(.87-i*.1),350+i*spacing*1.25,650,0));add(p[0].n-12,32,500,2400,1);break;
 }
 return out.filter(x=>x.delay+x.len<=(ep.end-ep.t)*1000);
}
