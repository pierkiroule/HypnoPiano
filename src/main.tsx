import React,{useState,useRef,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import * as THREE from 'three';
import {getPianoMidiAccess,chooseMidiPort} from './pianoProfile';
import './style.css';
const voyages=[
{name:'Au-delà de la brume',color:0x9ab8d2,shape:0,delay:480,interval:0,words:'Comme une brume qui laisse entrevoir un paysage, certaines notes peuvent rester sans contour précis.',poem:'Une forme peut rester incertaine sans cesser d’exister.'},
{name:'La mémoire des arbres',color:0xd9b477,shape:1,delay:620,interval:-12,words:'Peut-être entendrez-vous une note revenir, comme une branche qui retrouve le vent.',poem:'Ce qui revient ne revient jamais tout à fait au même endroit.'},
{name:'Les eaux profondes',color:0x52c9bb,shape:2,delay:360,interval:12,words:'Vous pouvez laisser les sons se déposer, comme des ondulations à la surface de l’eau.',poem:'Une ondulation suffit parfois à déplacer tout un reflet.'},
{name:'La nuit des possibles',color:0xb3a0ef,shape:3,delay:730,interval:7,words:'Entre deux notes, il reste peut-être une constellation à inventer.',poem:'Les points éloignés peuvent dessiner une figure que personne n’avait prévue.'},
{name:'Le souffle des dunes',color:0xe5a77d,shape:4,delay:290,interval:0,words:'Un même geste peut dessiner des traces différentes, comme le vent sur le sable.',poem:'Le paysage se transforme sans avoir besoin de retenir chaque trace.'},
{name:'L’autre horizon',color:0x80b6eb,shape:5,delay:850,interval:12,words:'Et si vous laissiez une note ouvrir un espace, sans chercher à le remplir ?',poem:'Un horizon n’est pas une destination, mais une ouverture.'}];

/* Adapted from MyPianow/MorphoPiano: native bank selection, bounded MIDI grains,
   polyphony, adaptive density, per-layer expression and note-off recovery.
   The original keyboard stays local. No microphone or software audio routing. */
type Layer={kind:'delay'|'freeze'|'grain'|'octave'|'reverse'|'tremolo';voice:number;bank:number;octave:number;delay:number;interval:number;repeats:number;duration:number;decay:number;amount:number;pan:number};
const layer=(kind:Layer['kind'],p:Partial<Layer>={}):Layer=>({kind,voice:0,bank:0,octave:0,delay:350,interval:450,repeats:3,duration:350,decay:.28,amount:.85,pan:64,...p});
const journeys=[
 {space:90,layers:[layer('delay',{delay:480,interval:480,repeats:4,pan:42}),layer('freeze',{voice:48,octave:0,delay:220,duration:1800,amount:.42,pan:86})]},
 {space:72,layers:[layer('octave',{octave:-1,bank:6,delay:60,duration:650,pan:44}),layer('delay',{voice:4,delay:620,interval:620,repeats:3,amount:.70,pan:82})]},
 {space:84,layers:[layer('grain',{voice:11,octave:1,delay:100,interval:140,repeats:4,duration:110,pan:45}),layer('freeze',{voice:48,delay:380,duration:2100,amount:.40,pan:84})]},
 {space:95,layers:[layer('delay',{voice:11,octave:1,delay:730,interval:600,repeats:3,duration:420,pan:44}),layer('reverse',{voice:4,delay:110,interval:210,repeats:4,amount:.65,pan:85})]},
 {space:65,layers:[layer('tremolo',{voice:4,delay:160,interval:230,repeats:4,duration:140,pan:45}),layer('delay',{delay:290,interval:350,repeats:3,amount:.70,pan:84})]},
 {space:100,layers:[layer('freeze',{voice:48,delay:180,duration:2400,amount:.68,pan:42}),layer('delay',{voice:11,octave:1,delay:850,interval:780,repeats:3,duration:450,amount:.65,pan:86})]}
];
// Fixed reference patch, independent of the selected hypnotic voyage.
journeys.push({space:72,layers:[layer('delay',{voice:0,bank:0,delay:420,interval:420,repeats:4,duration:280,decay:.18,amount:1,pan:64})]});
const TEST_JOURNEY=journeys.length-1;
class JourneyMidi{
 onNoteSent?:()=>void;
 onSendError?:()=>void;
 port:MIDIOutput|null=null;active=false;index=0;mix=.72;
 timers=new Set<ReturnType<typeof setTimeout>>();
 notes=new Map<number,ReturnType<typeof setTimeout>>();
 held=new Map<number,number>();released=new Set<number>();sustain=false;
 channels=[1,2]; // zero-based; configurable starting channel
 recent=new Map<string,number>();
 isReturned(d:Uint8Array){const t=this.recent.get(Array.from(d).join(','));return t!==undefined&&performance.now()-t<300;}
 send(d:number[]){try{if(this.port?.state!=='connected'){this.onSendError?.();return;}if((d[0]&240)===144||(d[0]&240)===128){const now=performance.now();for(const [key,t] of this.recent)if(now-t>=300)this.recent.delete(key);this.recent.set(d.join(','),now);}this.port.send(d);if((d[0]&240)===144&&d[2]>0)this.onNoteSent?.();}catch{this.onSendError?.();}}
 start(port:MIDIOutput|null,index:number,base=1){this.stop();this.channels=[base,(base+1)%16];this.port=port;if(!port||port.state!=='connected')return false;
  this.index=index;this.active=true;const j=journeys[index],yamaha=/yamaha|clavinova|clp/i.test((port.name||'')+' '+(port.manufacturer||''));
  j.layers.forEach((m,i)=>{const c=this.channels[i];this.send([176+c,0,yamaha?108:0]);this.send([176+c,32,yamaha?m.bank:0]);this.send([192+c,m.voice]);this.send([176+c,7,100]);this.send([176+c,10,m.pan]);this.send([176+c,91,j.space]);this.send([176+c,64,0]);});
  this.setMix(.72);return true;
 }
 setMix(x:number){this.mix=Math.max(0,Math.min(1,x));for(const c of this.channels)this.send([176+c,11,Math.round(127*Math.sin(this.mix*Math.PI/2))]);}
 later(fn:()=>void,ms:number){if(this.timers.size>=96)return;const t=setTimeout(()=>{this.timers.delete(t);if(this.active&&!document.hidden)fn();},Math.max(0,ms));this.timers.add(t);}
 grain(c:number,n:number,v:number,delay:number,len:number){if(n<21||n>108||v<1)return;this.later(()=>{if(this.port?.state!=='connected')return;const key=c*128+n;const old=this.notes.get(key);
  if(this.notes.size>=16&&!old)return;if(old){clearTimeout(old);this.timers.delete(old);this.send([128+c,n,0]);}
  this.send([144+c,n,Math.max(1,Math.min(110,Math.round(v)))]);const t=setTimeout(()=>{this.timers.delete(t);if(this.notes.get(key)!==t)return;this.notes.delete(key);this.send([128+c,n,0]);},Math.max(60,len));this.notes.set(key,t);this.timers.add(t);
 },delay);}
 input(d:Uint8Array){if(!this.active||d.length<3||d[0]>=240||this.isReturned(d))return;const k=d[0]&240,n=d[1],v=d[2];
  if(k===176&&n===64){this.sustain=v>=64;if(!this.sustain){for(const p of this.released)this.held.delete(p);this.released.clear();}return;}
  if(k===128||(k===144&&!v)){if(this.sustain)this.released.add(n);else this.held.delete(n);return;}if(k!==144||!v)return;
  this.released.delete(n);this.held.set(n,v);const busy=Math.min(1,(this.held.size-1)/7),soft=1-v/127;
  journeys[this.index].layers.forEach((m,i)=>{const c=this.channels[i],p=n+m.octave*12,vel=v*m.amount*(1-.35*busy),count=Math.max(1,Math.round(m.repeats*(1-.5*busy)));const play=(pitch:number,w:number,delay:number,len=m.duration)=>this.grain(c,pitch,w,delay,len);
   switch(m.kind){
   case 'delay':for(let j=0;j<count;j++)play(p,vel*Math.pow(1-m.decay,j),m.delay+j*(m.interval+(this.index===TEST_JOURNEY?0:soft*100)));break;
   case 'freeze':play(p,vel,m.delay,m.duration*(.75+.25*soft));break;
   case 'grain':for(let j=0;j<count;j++)play(p,vel*Math.pow(1-m.decay,j),m.delay+j*m.interval+Math.random()*65);break;
   case 'octave':play(p,vel,m.delay);break;
   case 'reverse':for(let j=0;j<count;j++)play(p,vel*(j+1)/count,m.delay+j*m.interval);break;
   case 'tremolo':for(let j=0;j<count;j++)play(p,vel*(j%2?.48:1)*Math.pow(1-m.decay,j),m.delay+j*m.interval);break;
   }
  });
 }
 stop(){this.active=false;for(const t of this.timers)clearTimeout(t);this.timers.clear();for(const key of this.notes.keys())this.send([128+Math.floor(key/128),key%128,0]);this.notes.clear();if(this.port){for(const c of this.channels){this.send([176+c,64,0]);this.send([176+c,123,0]);}}this.port=null;this.held.clear();this.released.clear();this.sustain=false;}
}

function speak(text:string){if(!('speechSynthesis' in window))return;const voice=speechSynthesis.getVoices().find(v=>v.localService&&v.lang.toLowerCase().startsWith('fr'));if(!voice)return;const u=new SpeechSynthesisUtterance(text);u.voice=voice;u.lang='fr-FR';u.rate=.83;u.pitch=.95;speechSynthesis.speak(u);}
function cancelVoice(){if('speechSynthesis' in window)speechSynthesis.cancel();}
function Landscape({v,energy,seed}:{v:typeof voyages[number],energy:React.MutableRefObject<number>,seed:number}){const host=useRef<HTMLDivElement>(null);useEffect(()=>{const el=host.current!;let renderer:THREE.WebGLRenderer;try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});}catch{return;}renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));el.appendChild(renderer.domElement);const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(48,1,.1,100);camera.position.z=7;const n=2600,arr=new Float32Array(n*3),base=new Float32Array(n*3);let s=seed>>>0;const rand=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);for(let i=0;i<n;i++){const a=rand()*Math.PI*2,b=rand()*2-1,r=.5+rand()*2;const q=Math.sqrt(1-b*b);base[i*3]=r*q*Math.cos(a);base[i*3+1]=r*b;base[i*3+2]=r*q*Math.sin(a);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(arr,3));const m=new THREE.PointsMaterial({color:v.color,size:.027,transparent:true,opacity:.75,blending:THREE.AdditiveBlending,depthWrite:false});const points=new THREE.Points(g,m);scene.add(points);const resize=()=>{const w=el.clientWidth||1,h=el.clientHeight||1;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();};const ro=new ResizeObserver(resize);ro.observe(el);resize();let frame=0;const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;const draw=(ms:number)=>{const t=reduced?0:ms*.00022;energy.current*=.975;const e=reduced?0:energy.current;for(let i=0;i<n;i++){const j=i*3,x=base[j],y=base[j+1],z=base[j+2];const a=t+z*.8+v.shape;arr[j]=x*(1+e*.15)+Math.sin(a+y)*(.15+v.shape*.05);arr[j+1]=y*(v.shape===5?.35:1)+Math.sin(x*2+a)*(.25+e*.2);arr[j+2]=z+Math.cos(y+a)*.3;}g.attributes.position.needsUpdate=true;points.rotation.y=t*.35;renderer.render(scene,camera);frame=requestAnimationFrame(draw);};frame=requestAnimationFrame(draw);return()=>{cancelAnimationFrame(frame);ro.disconnect();g.dispose();m.dispose();renderer.dispose();renderer.domElement.remove();};},[v,seed,energy]);return <div className="landscape" ref={host}/>;}
function App(){const [selected,select]=useState(0),[phase,setPhase]=useState('home'),[status,setStatus]=useState('Piano non relié'),[connected,setConnected]=useState(false),[elapsed,setElapsed]=useState(0),[seed,setSeed]=useState(42),[voice,setVoice]=useState(true),[caption,setCaption]=useState(''),[result,setResult]=useState('');const v=voyages[selected],energy=useRef(0),access=useRef<MIDIAccess|null>(null),input=useRef<MIDIInput|null>(null),output=useRef<MIDIOutput|null>(null),running=useRef(false),start=useRef(0),timer=useRef<number>(0),stats=useRef({count:0,sum:0,low:127,high:0,last:0}),ctx=useRef<AudioContext|null>(null),token=useRef(0),fx=useRef(new JourneyMidi()),[midiCount,setMidiCount]=useState(0),[outReady,setOutReady]=useState(false),previewTimer=useRef<number>(0),testActive=useRef(false),[testing,setTesting]=useState(false),[testSent,setTestSent]=useState(0),[testReceived,setTestReceived]=useState(0),[testError,setTestError]=useState(false),[lastMidi,setLastMidi]=useState('Aucune note reçue'),[messages,setMessages]=useState(0),[outChannel,setOutChannel]=useState(2),[portList,setPortList]=useState<{inputs:MIDIInput[];outputs:MIDIOutput[]}>({inputs:[],outputs:[]}),[inId,setInId]=useState(''),[outId,setOutId]=useState(''),connecting=useRef(false),[connectingUI,setConnectingUI]=useState(false);
function stopTest(){clearTimeout(previewTimer.current);testActive.current=false;setTesting(false);fx.current.onNoteSent=undefined;fx.current.onSendError=undefined;fx.current.stop();}
function cleanup(){running.current=false;clearInterval(timer.current);stopTest();cancelVoice();void ctx.current?.close().catch(()=>{});ctx.current=null;}
function finish(done:boolean){cleanup();if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});const s=stats.current;setResult(s.count===0?'Le silence aussi peut laisser un espace ouvert.':s.high-s.low>30?'Des notes éloignées ont partagé un même paysage. '+v.poem:s.count>90?'De nombreux gestes ont traversé ce paysage. '+v.poem:v.poem);setPhase(done?'result':'home');setCaption('');}
function event(e:MIDIMessageEvent){const d=e.data;if(!d||!d.length||d[0]>=240)return;setMessages(x=>x+1);if(d.length<3||fx.current.isReturned(d))return;const note=(d[0]&240)===144&&d[2]>0;if(note){setLastMidi('Canal '+((d[0]&15)+1)+' · note '+d[1]+' · vélocité '+d[2]);setMidiCount(x=>x+1);if(testActive.current)setTestReceived(x=>x+1);}if(testActive.current&&!running.current){fx.current.input(d);if(note)energy.current=Math.min(1,energy.current+.35);return;}if(!running.current)return;fx.current.input(d);if(!note)return;const n=d[1],vel=d[2],s=stats.current;s.count++;s.sum+=vel;s.low=Math.min(s.low,n);s.high=Math.max(s.high,n);s.last=performance.now();energy.current=Math.min(1,energy.current+.2+vel/250);}
function listPorts(a:MIDIAccess){const inputs=[...a.inputs.values()].filter(p=>p.state==='connected'),outputs=[...a.outputs.values()].filter(p=>p.state==='connected');setPortList({inputs,outputs});return {inputs,outputs};}
async function bindPorts(a:MIDIAccess,i:MIDIInput|undefined,o:MIDIOutput|undefined,k:number){
 if(input.current)input.current.onmidimessage=null;
 input.current=null;output.current=null;setConnected(false);setOutReady(false);setMidiCount(0);setMessages(0);setLastMidi('Aucune note reçue');
 setInId(i?.id||'');setOutId(o?.id||'');
 if(!i){setStatus('Choisis une entrée MIDI.');return;}
 await i.open();if(k!==token.current)return;
 input.current=i;i.onmidimessage=event;
 if(o){await o.open();if(k!==token.current)return;output.current=o;}
 setConnected(true);setOutReady(!!o);setStatus((i.name||'Piano')+(o?' · MIDI entrée/sortie':' · entrée seule'));
}
async function connect(){
 if(connecting.current)return;connecting.current=true;setConnectingUI(true);const k=++token.current;stopTest();
 try{const a=await getPianoMidiAccess(true);if(k!==token.current)return;if(access.current)access.current.onstatechange=null;access.current=a;
 const {inputs,outputs}=listPorts(a),i=chooseMidiPort(inputs,undefined,''),o=chooseMidiPort(outputs,undefined,'',i?.name||'');
 a.onstatechange=()=>{listPorts(a);if(input.current?.state==='disconnected'||output.current?.state==='disconnected'){cleanup();if(input.current)input.current.onmidimessage=null;input.current=null;output.current=null;setPhase('home');setConnected(false);setOutReady(false);setStatus('Piano déconnecté : reconnecte-le.');}};
 await bindPorts(a,i,o,k);
 }catch(e){if(k===token.current){setStatus(String(e));setConnected(false);setOutReady(false);}}finally{connecting.current=false;setConnectingUI(false);}
}
async function selectPorts(inKey:string,outKey:string){
 const a=access.current;if(!a||connecting.current)return;connecting.current=true;setConnectingUI(true);const k=++token.current;stopTest();
 try{await bindPorts(a,a.inputs.get(inKey),a.outputs.get(outKey),k);}catch(e){setStatus(String(e));setConnected(false);setOutReady(false);}finally{connecting.current=false;setConnectingUI(false);}
}
function testMidi(){
 if(testActive.current){stopTest();return;}
 setTestSent(0);setTestReceived(0);setTestError(false);
 if(!output.current||output.current.state!=='connected'){setStatus('Connecte le piano et sa sortie MIDI avant le test.');return;}
 fx.current.onNoteSent=()=>{if(testActive.current)setTestSent(x=>x+1);};
 fx.current.onSendError=()=>setTestError(true);
 if(!fx.current.start(output.current,TEST_JOURNEY,outChannel-1)){stopTest();setStatus('Sortie MIDI indisponible');return;}
 fx.current.setMix(1);testActive.current=true;setTesting(true);
 previewTimer.current=window.setTimeout(stopTest,300000);
}
function testDo(){if(!testActive.current)return;fx.current.grain(fx.current.channels[0],60,80,0,280);fx.current.input(new Uint8Array([144,60,80]));}
function begin(){if(running.current)return;stopTest();if(connected&&!fx.current.start(output.current,selected,outChannel-1)){setStatus('Connecte une sortie MIDI pour entendre les effets.');return;}setSeed(Math.floor(Math.random()*2147483647));setElapsed(0);setPhase('travel');stats.current={count:0,sum:0,low:127,high:0,last:0};running.current=true;start.current=performance.now();const say=(t:string)=>{setCaption(t);if(voice)speak(t);};say('Prenez le temps de rencontrer quelques notes, sans chercher à jouer quoi que ce soit de particulier.');let induction=false,suggestion=false,returning=false;timer.current=window.setInterval(()=>{const t=(performance.now()-start.current)/1000;setElapsed(Math.min(300,Math.floor(t)));if(fx.current.active){const mix=t<45?.65+.30*t/45:t<245?.85+.10*Math.sin(t/24):Math.max(0,.85*(300-t)/55);fx.current.setMix(mix);}if(t>=300){finish(true);return;}if(t>=30&&!induction){induction=true;say('Vous pouvez continuer à regarder ce paysage, ou laisser vos yeux se fermer, si vous le souhaitez.');}if(t>=110&&!suggestion&&(performance.now()-stats.current.last>1200||t>=145)){suggestion=true;say(v.words);}if(t>=265&&!returning){returning=true;cancelVoice();say('Laissez votre musique trouver sa fin. Retrouvez les sensations de vos mains, de vos pieds, et revenez tranquillement à votre environnement.');}},250);if(document.documentElement.requestFullscreen)void document.documentElement.requestFullscreen().catch(()=>{});}
useEffect(()=>{if(input.current)input.current.onmidimessage=event;},[selected]);
useEffect(()=>{const hide=()=>{if(document.hidden){cleanup();setPhase('home');setCaption('');}};const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&(running.current||testActive.current)){cleanup();setPhase('home');}};document.addEventListener('visibilitychange',hide);window.addEventListener('pagehide',hide);window.addEventListener('keydown',key);return()=>{token.current++;cleanup();if(input.current)input.current.onmidimessage=null;if(access.current)access.current.onstatechange=null;document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',hide);window.removeEventListener('keydown',key);};},[]);
function demo(){if(!running.current)return;energy.current=1;try{ctx.current??=new AudioContext();const a=ctx.current;void a.resume();const o=a.createOscillator(),g=a.createGain();o.type='sine';o.frequency.value=220*Math.pow(2,[0,3,7,10,12][Math.floor(Math.random()*5)]/12);g.gain.setValueAtTime(.08,a.currentTime);g.gain.exponentialRampToValueAtTime(.0001,a.currentTime+1.5);o.connect(g).connect(a.destination);o.start();o.stop(a.currentTime+1.5);}catch{}}
return <main><Landscape v={v} energy={energy} seed={seed}/>{phase==='home'?<section className="panel"><header>HypnoPiano<span>•°</span></header><p className="tag">Laissez vos notes vous emmener ailleurs.</p><h1>{v.name}</h1><nav><button aria-label="Voyage précédent" onClick={()=>select((selected+5)%6)}>‹</button><small>{selected+1} / 6 · 5 minutes</small><button aria-label="Voyage suivant" onClick={()=>select((selected+1)%6)}>›</button></nav><button onClick={connect} disabled={connectingUI}>{connected?'Reconnecter le piano':'Relier mon piano'}</button><small role="status">{status}{connected?' · '+midiCount+' notes reçues':''}</small><details><summary>Diagnostic MIDI · v0.1.3</summary><div style={{display:'grid',gap:8,marginTop:8,textAlign:'left'}}>{portList.inputs.length>0&&<label>Entrée <select disabled={connectingUI} value={inId} onChange={e=>void selectPorts(e.target.value,outId)}><option value="">Choisir</option>{portList.inputs.map(p=><option key={p.id} value={p.id}>{p.name||p.id}</option>)}</select></label>}{portList.outputs.length>0&&<label>Sortie <select disabled={connectingUI} value={outId} onChange={e=>void selectPorts(inId,e.target.value)}><option value="">Choisir</option>{portList.outputs.map(p=><option key={p.id} value={p.id}>{p.name||p.id}</option>)}</select></label>}<small>{messages} messages MIDI · {lastMidi}</small><label>Canal de sortie <select disabled={testing} value={outChannel} onChange={e=>setOutChannel(Number(e.target.value))}>{Array.from({length:16},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}</select></label><small>Essaie le canal 1 si aucun son ne sort sur le canal 2. Pour les voyages, le second effet utilise le canal suivant.</small></div></details><section className="delay-test" style={{display:'grid',gap:8}} aria-label="Test MIDI"><button onClick={testMidi} disabled={!outReady&&!testing} aria-pressed={testing}>{testing?'Arrêter le test delay':'Tester le delay MIDI'}</button>{testing?<><small>Joue quelques notes sur ton piano : quatre échos espacés de 420 ms. Le test reste actif cinq minutes au maximum.</small><button onClick={testDo}>Écouter un Do + échos</button></>:<small>{outReady?'Vérifie les échos avant de partir en voyage.':'Relie le piano en entrée et sortie MIDI.'}</small>}{(testing||testSent>0||testReceived>0||testError)&&<small role="status">{testReceived} notes jouées · {testSent} notes transmises (son non vérifié){testError?' · Erreur de sortie MIDI':''}</small>}</section><label><input type="checkbox" checked={voice} onChange={e=>setVoice(e.target.checked)}/> Voix française locale</label><button className="primary" disabled={connected&&!outReady} onClick={begin}>Partir en voyage</button><small>Installez-vous confortablement. Pratique créative, sans objectif thérapeutique. Vous pouvez arrêter à tout moment.</small></section>:phase==='travel'?<section className="travel"><div className="top"><small>{v.name}</small><button onClick={()=>finish(false)}>Quitter</button></div><div className="bottom"><p aria-live="polite">{caption}</p>{!connected&&<button onClick={demo}>Éveiller une note</button>}<progress max={300} value={elapsed}/></div></section>:<section className="panel"><small>Votre résonance</small><h1>{v.name}</h1><p className="poem">{result}</p><small>Une proposition poétique, sans interprétation psychologique.</small><button className="primary" onClick={()=>setPhase('home')}>Revenir</button></section>}</main>;}
createRoot(document.getElementById('root')!).render(<App/>);