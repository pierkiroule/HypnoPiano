import * as THREE from 'three';
import type {Episode} from './director.ts';
export const WORDS=['Brume','Cristal','Racine','Ressac','Éclat','Spirale','Mémoire','Souffle','Seuil','Suspension','Constellation','Dérive'] as const;
export type Word=typeof WORDS[number];
export type Layer={kind:'delay'|'freeze'|'grain'|'octave'|'reverse'|'tremolo';voice:number;bank:number;octave:number;delay:number;interval:number;repeats:number;duration:number;decay:number;amount:number;pan:number};
export type DNA={tags:Word[];seed:number;space:number;layers:Layer[];colors:number[];morph:number[];tempo:number};
export type Gesture={t:number;n:number;v:number};
export type Frame={t:number;energy:number;pitch:number;density:number;echo:number;scene?:number;scenePower?:number};
export type Odyssey={title:string;paragraphs:string[]};
export type Crossing={id:string;dna:DNA;seconds:number;date:string;story:Odyssey;frames:Frame[];gestures:Gesture[];audio?:Blob;audioInfo?:string;episodes?:Episode[]};
const layer=(kind:Layer['kind'],p:Partial<Layer>={}):Layer=>({kind,voice:0,bank:0,octave:0,delay:350,interval:450,repeats:3,duration:350,decay:.28,amount:.85,pan:64,...p});
const genes:Record<Word,{color:number;shape:number;space:number;motif:string;layer:Layer}>={
 Brume:{color:0x9ab8d2,shape:0,space:95,motif:'la brume',layer:layer('delay',{delay:480,interval:520,repeats:4,amount:.82})},
 Cristal:{color:0x91e5ed,shape:3,space:78,motif:'les cristaux',layer:layer('grain',{voice:11,octave:1,delay:140,interval:160,duration:100,repeats:4})},
 Racine:{color:0xc2a27a,shape:2,space:58,motif:'les racines',layer:layer('octave',{octave:-1,bank:6,delay:110,duration:650,amount:.75})},
 Ressac:{color:0x56bdb1,shape:2,space:85,motif:'le ressac',layer:layer('tremolo',{voice:4,delay:150,interval:300,repeats:4,duration:180})},
 Éclat:{color:0xffdba0,shape:3,space:64,motif:'les éclats',layer:layer('octave',{voice:11,octave:1,delay:100,duration:350})},
 Spirale:{color:0xb3a0ef,shape:1,space:77,motif:'la spirale',layer:layer('delay',{voice:4,delay:300,interval:380,repeats:4,duration:230})},
 Mémoire:{color:0xd9b477,shape:0,space:86,motif:'les traces',layer:layer('reverse',{delay:180,interval:290,repeats:4,duration:220})},
 Souffle:{color:0xc0e5c4,shape:2,space:82,motif:'le souffle',layer:layer('freeze',{voice:48,delay:170,duration:1750,amount:.45})},
 Seuil:{color:0x9d8bce,shape:1,space:76,motif:'le seuil',layer:layer('reverse',{voice:4,delay:200,interval:260,repeats:3})},
 Suspension:{color:0xc1b8ec,shape:0,space:98,motif:'la suspension',layer:layer('freeze',{voice:48,delay:250,duration:2200,amount:.48})},
 Constellation:{color:0x8db6ff,shape:3,space:90,motif:'les étoiles',layer:layer('delay',{voice:11,octave:1,delay:700,interval:620,repeats:3})},
 Dérive:{color:0xe5a77d,shape:1,space:80,motif:'les courants',layer:layer('grain',{voice:4,delay:120,interval:190,repeats:4,duration:130})}
};
export function rng(seed:number){let s=seed>>>0;return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);}
export const newSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0];
export const clamp=(n:number,a=0,b=1)=>Math.min(b,Math.max(a,n));
export function generate(tags:Word[],seed:number):DNA{
 const selected=tags.length?tags:['Brume'] as Word[],g=selected.map(t=>genes[t]),r=rng(seed);
 // All three tags contribute. Two MIDI layers; the third changes timing, decay and space.
 const a=g[0].layer,b=g[1%g.length].layer,c=g[2%g.length].layer;
 const blend=(m:Layer,pan:number):Layer=>({...m,pan,delay:Math.round(clamp(m.delay*.78+c.delay*.22+(r()-.5)*60,70,1000)),interval:Math.round(clamp(m.interval*.8+c.interval*.2,100,900)),duration:Math.round(clamp(m.duration*.87+c.duration*.13,90,2400)),decay:clamp((m.decay+c.decay)/2,.15,.6),amount:clamp(m.amount*(.80+r()*.16),.25,.9)});
 return {tags:[...selected],seed,space:Math.round(g.reduce((v,k)=>v+k.space,0)/g.length),layers:[blend(a,43),blend(b,85)],colors:g.map(k=>k.color),morph:g.map(k=>k.shape),tempo:0.75+r()*.5};
}
export function dramaturgy(p:number,density:number,tempo=1){
 p=clamp(p);const rise=clamp(p/.18),fall=clamp((1-p)/.19);
 return clamp((.38+.48*rise)*fall*(1-.18*clamp(density))+.07*Math.sin(p*15*tempo)*fall,0,1);
}
export function narrate(dna:DNA,gestures:Gesture[],seconds:number,encounters:{t:number;text:string}[]=[]):Odyssey{
 const r=rng(dna.seed^Math.floor(seconds*1000)^gestures.length),pick=(a:string[])=>a[Math.floor(r()*a.length)];
 const motifs=dna.tags.map(t=>genes[t].motif),a=motifs[0],b=motifs[1]||a,c=motifs[2]||b;
 if(!gestures.length)return {title:pick(['La forme du silence','Un espace encore ouvert','Le seuil immobile']),paragraphs:['Aucune note n’a traversé cet espace. '+pick(['Les formes sont restées en suspens.','Les lumières ont poursuivi leur lente dérive.']), 'Entre '+a+' et '+b+', un univers est demeuré disponible.']};
 const lo=Math.min(...gestures.map(g=>g.n)),hi=Math.max(...gestures.map(g=>g.n)),avg=gestures.reduce((s,g)=>s+g.v,0)/gestures.length;
 const events:{t:number;text:string}[]=[];
 let gap=gestures[0].t,at=gap/2;const seen=new Map<number,number>();let returned:Gesture|undefined;
 for(let i=0;i<gestures.length;i++){const g=gestures[i],prev=gestures[i-1];if(prev&&g.t-prev.t>gap){gap=g.t-prev.t;at=prev.t+gap/2;}if((seen.get(g.n)??Infinity)<g.t-6&&!returned)returned=g;if(!seen.has(g.n))seen.set(g.n,g.t);}
 if(seconds-gestures.at(-1)!.t>gap){gap=seconds-gestures.at(-1)!.t;at=seconds-gap/2;}
 if(gap>2.5)events.push({t:at,text:pick(['Un intervalle sans notes a laissé passer '+b+'.','Entre deux gestes, le silence a dessiné une ouverture.'])});
 if(returned)events.push({t:returned.t,text:pick(['Une note déjà rencontrée est revenue, comme une trace déplacée.','Un ancien point lumineux a reparu dans la matière.'])});
 if(hi-lo>=24){const edge=gestures.find(g=>g.n===hi||g.n===lo)!;events.push({t:edge.t,text:pick(['Les notes ont relié des régions éloignées, des graves aux aigus.','Le clavier a étendu ses frontières : '+c+' a pris de l’ampleur.'])});}
 const mid=seconds/2,first=gestures.filter(g=>g.t<mid).length,second=gestures.length-first;
 if(second>first*1.6&&second>6)events.push({t:mid,text:'Dans la seconde moitié, les gestes se sont rapprochés, comme les points d’une constellation.'});
 else if(first>second*1.6&&first>6)events.push({t:mid,text:'Peu à peu, les notes se sont espacées, laissant leurs traces flotter.'});
 const stem=gap>5?pick(['Les silences','Le seuil']):hi-lo>=24?pick(['L’autre rive','L’horizon']):returned?pick(['La mémoire','Le retour']):pick(['Les chemins','La lumière']);const title=stem+' '+(c.startsWith('les ')?'des '+c.slice(4):c.startsWith('le ')?'du '+c.slice(3):'de '+c);
 return {title,paragraphs:[pick(['Les premières notes ont effleuré '+a+'.','Un premier geste a mis en mouvement '+a+'.'])+' '+(avg<65?'Les attaques étaient plutôt douces.':'Leurs accents ont donné du relief à la matière.'),...[...events.slice(0,2),...encounters.filter((_,i)=>i===0||i===Math.floor(encounters.length/2)||i===encounters.length-1)].sort((x,y)=>x.t-y.t).map(e=>e.text),'Au terme de la traversée, '+b+' et '+c+' se sont rencontrés. '+pick(['Il reste une forme que l’on peut garder, ou laisser s’éloigner.','Les dernières traces se déposent sans appeler de conclusion.'])]};
}
export class Orb{
 renderer:THREE.WebGLRenderer;scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(42,1,.1,100);group=new THREE.Group();
 geo=new THREE.BufferGeometry();material:THREE.PointsMaterial;points:THREE.Points;base:Float32Array;pos:Float32Array;lines:THREE.LineLoop[]=[];dna:DNA;reduced=false;
 constructor(dna:DNA,canvas?:HTMLCanvasElement){
  this.dna=dna;this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false});this.renderer.setClearColor(0x080b13);this.camera.position.z=7.6;this.scene.add(this.group);
  const r=rng(dna.seed),n=4200;this.base=new Float32Array(n*3);this.pos=new Float32Array(n*3);const cols=new Float32Array(n*3);
  for(let i=0;i<n;i++){const y=1-2*(i+.5)/n,a=i*2.399963+(r()-.5)*.12,rad=(1.35+r()*.65)*Math.sqrt(1-y*y),k=i*3;this.base[k]=rad*Math.cos(a);this.base[k+1]=y*(1.55+r()*.48);this.base[k+2]=rad*Math.sin(a);const color=new THREE.Color(dna.colors[i%dna.colors.length]);cols.set([color.r,color.g,color.b],k);}
  this.geo.setAttribute('position',new THREE.BufferAttribute(this.pos,3));this.geo.setAttribute('color',new THREE.BufferAttribute(cols,3));
  this.material=new THREE.PointsMaterial({vertexColors:true,size:.026,transparent:true,opacity:.78,blending:THREE.AdditiveBlending,depthWrite:false});this.points=new THREE.Points(this.geo,this.material);this.group.add(this.points);
  for(let k=0;k<3;k++){const vertices=Array.from({length:160},(_,i)=>{const a=i/160*Math.PI*2;return new THREE.Vector3(Math.cos(a)*1.8,Math.sin(a)*1.8,0)});const line=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(vertices),new THREE.LineBasicMaterial({color:dna.colors[k%dna.colors.length],transparent:true,opacity:.10,blending:THREE.AdditiveBlending}));line.rotation.set(k*.9,k*1.4,k*.7);this.lines.push(line);this.group.add(line);}
 }
 size(w:number,h:number,ratio=1){this.renderer.setPixelRatio(ratio);this.renderer.setSize(Math.max(1,w),Math.max(1,h),false);this.camera.aspect=w/Math.max(1,h);this.camera.updateProjectionMatrix();}
 draw(time:number,frame:Frame,progress:number){
  const t=this.reduced?0:time*this.dna.tempo,e=this.reduced?0:clamp(frame.energy),pitch=clamp(frame.pitch),echo=clamp(frame.echo),p=clamp(progress),birth=.82+.18*clamp(p/.12),fade=1-.18*clamp((p-.85)/.15),scene=frame.scene||0,q=this.reduced?0:clamp(frame.scenePower||0);
  for(let i=0;i<this.base.length;i+=3){let x=this.base[i],y=this.base[i+1],z=this.base[i+2];const m=this.dna.morph[(i/3)%this.dna.morph.length],a=t*.45+y*2+z;
   const wave=.10*Math.sin(a+x*3)+e*.14*Math.sin(t*1.4+y*4)+clamp(frame.density)*.045*Math.sin(x*5+z*4+t),scale=(1+wave+echo*.055)*birth*fade;
   if(m===1){const rot=.4*y*Math.sin(t*.3)+e*.25*y;[x,z]=[x*Math.cos(rot)-z*Math.sin(rot),x*Math.sin(rot)+z*Math.cos(rot)];}
   else if(m===2){y+=.19*Math.sin(x*2+t*.65);z+=.10*Math.cos(y*3+t);}
   else if(m===3){x*=1+.065*Math.sin(i*.17+t);z*=1+.065*Math.sin(i*.13-t);}
   else {x+=.09*Math.sin(z*3+t);y+=.09*Math.cos(x*3+t*.8);}
   // Every encounter has its own spatial gesture; q eases into and out of it.
   let X=x,Y=y,Z=z;
   switch(scene){
    case 1:Y=y*(1+q*.5);X=x+q*.22*Math.sin(y*5+t);break;
    case 2:{const a=q*.7*Math.sin(y*2+t*.25);X=x*Math.cos(a)-z*Math.sin(a);Z=x*Math.sin(a)+z*Math.cos(a);break;}
    case 3:Y=y*(1-q*.48)+q*.32*Math.sin(x*3+t*.8);X=x*(1+q*.25);Z=z*(1+q*.25);break;
    case 4:{const burst=1+q*.5*(.5+.5*Math.sin(i*.72+t*.45));X=x*burst;Y=y*burst;Z=z*burst;break;}
    case 5:X=x+q*.46*Math.sign(x)*Math.sin(y*2+t*.45);Y=y+q*.22*Math.sin(z*3);break;
    case 6:{const pulse=1+q*.14*Math.sin(t*2.7+y*2);X=x*pulse;Y=y*pulse;Z=z*pulse;break;}
    case 7:X=x*(1-q*.38);Y=y*(1-q*.38);Z=z*(1-q*.38);break;
    case 8:X=x*(1-q*.22);Y=y*(1+q*.27);Z=z*(1-q*.22);break;
   }
   this.pos[i]=X*scale;this.pos[i+1]=Y*scale*(.90+.18*pitch);this.pos[i+2]=Z*scale;
  }
  this.geo.attributes.position.needsUpdate=true;this.group.rotation.y=t*.13;this.group.rotation.x=.14*Math.sin(t*.21);this.material.opacity=scene===7?(.65+e*.22)*(1-.55*q):.65+e*.22;this.material.size=.026*(1+(scene===4?.65:scene===7?-.4:.16)*q);
  this.lines.forEach((l,i)=>{l.scale.setScalar(birth*fade*(1+echo*.12));l.rotation.z=t*.1*(i+1);(l.material as THREE.LineBasicMaterial).opacity=(.06+echo*.13)*(scene===7?1-.8*q:1+q*.6);});
  this.renderer.render(this.scene,this.camera);
 }
 dispose(){this.geo.dispose();this.material.dispose();for(const l of this.lines){l.geometry.dispose();(l.material as THREE.Material).dispose();}this.renderer.dispose();}
}
export const still:Frame={t:0,energy:0,pitch:.5,density:0,echo:0};
