import React,{useEffect,useMemo,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {getPianoMidiAccess,chooseMidiPort} from './pianoProfile';
import {WORDS,generate,newSeed,dramaturgy,narrate,Orb,still,clamp,type Word,type DNA,type Crossing,type Frame,type Gesture} from './universe';
import {Recorder,audioInputs,loadCrossings,storeCrossing,removeCrossing,download,slug,exportUniverse,exportFilm,exportMp3} from './media';
import {Director,SCENES,eventNotes,type Episode,type ResponseNote} from './director';
import './style.css';
const TEST:Pick<DNA,'space'|'layers'>={space:72,layers:[{kind:'delay',voice:0,bank:0,octave:0,delay:420,interval:420,repeats:4,duration:280,decay:.18,amount:1,pan:64}]};
class JourneyMidi{
 onNoteSent?:()=>void;
 onSendError?:()=>void;
 onMessage?:(data:number[])=>void;
 port:MIDIOutput|null=null;active=false;profile:Pick<DNA,'space'|'layers'>=TEST;test=false;mix=.72;
 timers=new Set<ReturnType<typeof setTimeout>>();
 notes=new Map<number,ReturnType<typeof setTimeout>>();
 held=new Map<number,number>();released=new Set<number>();sustain=false;
 channels=[1,2]; // zero-based; configurable starting channel
 recent=new Map<string,number>();
 isReturned(d:Uint8Array){const t=this.recent.get(Array.from(d).join(','));return t!==undefined&&performance.now()-t<300;}
 send(d:number[]){try{if(this.port?.state!=='connected'){this.onSendError?.();return;}if((d[0]&240)===144||(d[0]&240)===128){const now=performance.now();for(const [key,t] of this.recent)if(now-t>=300)this.recent.delete(key);this.recent.set(d.join(','),now);}this.port.send(d);this.onMessage?.(d);if((d[0]&240)===144&&d[2]>0)this.onNoteSent?.();}catch{this.onSendError?.();}}
 start(port:MIDIOutput|null,profile:Pick<DNA,'space'|'layers'>,base=1,test=false){this.stop();this.channels=[base,(base+1)%16];this.port=port;if(!port||port.state!=='connected')return false;
  this.profile=profile;this.test=test;this.active=true;this.expression=-1;const j=profile,yamaha=/yamaha|clavinova|clp/i.test((port.name||'')+' '+(port.manufacturer||''));
  j.layers.forEach((m,i)=>{const c=this.channels[i];this.send([176+c,0,yamaha?108:0]);this.send([176+c,32,yamaha?m.bank:0]);this.send([192+c,m.voice]);this.send([176+c,7,100]);this.send([176+c,10,m.pan]);this.send([176+c,91,j.space]);this.send([176+c,64,0]);});
  this.setMix(.72);return true;
 }
 setMix(x:number){this.mix=Math.max(0,Math.min(1,x));const v=Math.round(127*Math.sin(this.mix*Math.PI/2));if(v===this.expression)return;this.expression=v;for(const c of this.channels)this.send([176+c,11,v]);}
 expression=-1;
 playResponses(notes:ResponseNote[]){for(const n of notes)this.grain(this.channels[n.lane],n.n,n.v,n.delay,n.len);}
 enter(ep:Episode){const port=this.port,base=this.channels[0];if(!port)return;const scene=SCENES[ep.kind];const profile={space:scene.space,layers:scene.voices.map((voice,i)=>({...TEST.layers[0],voice,pan:i===0?48:80}))};if(!this.start(port,profile,base))return;this.setMix(ep.kind==='eclipse'?0:.94);this.playResponses(eventNotes(ep));}
 later(fn:()=>void,ms:number){if(this.timers.size>=96)return;const t=setTimeout(()=>{this.timers.delete(t);if(this.active&&!document.hidden)fn();},Math.max(0,ms));this.timers.add(t);}
 grain(c:number,n:number,v:number,delay:number,len:number){if(n<21||n>108||v<1)return;this.later(()=>{if(this.port?.state!=='connected')return;const key=c*128+n;const old=this.notes.get(key);
  if(this.notes.size>=16&&!old)return;if(old){clearTimeout(old);this.timers.delete(old);this.send([128+c,n,0]);}
  this.send([144+c,n,Math.max(1,Math.min(110,Math.round(v)))]);const t=setTimeout(()=>{this.timers.delete(t);if(this.notes.get(key)!==t)return;this.notes.delete(key);this.send([128+c,n,0]);},Math.max(60,len));this.notes.set(key,t);this.timers.add(t);
 },delay);}
 input(d:Uint8Array){if(!this.active||d.length<3||d[0]>=240||this.isReturned(d))return;const k=d[0]&240,n=d[1],v=d[2];
  if(k===176&&n===64){this.sustain=v>=64;if(!this.sustain){for(const p of this.released)this.held.delete(p);this.released.clear();}return;}
  if(k===128||(k===144&&!v)){if(this.sustain)this.released.add(n);else this.held.delete(n);return;}if(k!==144||!v)return;
  this.released.delete(n);this.held.set(n,v);const busy=Math.min(1,(this.held.size-1)/7),soft=1-v/127;
  this.profile.layers.forEach((m,i)=>{const c=this.channels[i],p=n+m.octave*12,vel=v*m.amount*(1-.35*busy),count=this.test?4:Math.max(1,Math.round(m.repeats*(1-.5*busy)));const play=(pitch:number,w:number,delay:number,len=m.duration)=>this.grain(c,pitch,w,delay,len);
   switch(m.kind){
   case 'delay':for(let j=0;j<count;j++)play(p,vel*Math.pow(1-m.decay,j),m.delay+j*(m.interval+(this.test?0:soft*100)));break;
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

type MidiTrace={t:number;data:number[]};
type Session={dna:DNA;seconds:number;start:number;gestures:Gesture[];frames:Frame[];midi:MidiTrace[];rec:Recorder|null;last:number;energy:number;pitch:number;density:number;echo:number;director:Director};
type Phase='home'|'preparing'|'travel'|'finishing'|'result'|'gallery';
type Entry=Crossing & {midi?:MidiTrace[];episodes?:Episode[]};
function OrbView({dna,frame,progress,active=false}:{dna:DNA;frame:React.MutableRefObject<Frame>;progress:React.MutableRefObject<number>;active?:boolean}){
 const host=useRef<HTMLDivElement>(null),[fallback,setFallback]=useState(false);
 useEffect(()=>{const el=host.current!;let orb:Orb;try{orb=new Orb(dna);}catch{setFallback(true);return;}setFallback(false);orb.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;el.appendChild(orb.renderer.domElement);
 const size=()=>orb.size(el.clientWidth||1,el.clientHeight||1,Math.min(devicePixelRatio,1.5));const ro=new ResizeObserver(size);ro.observe(el);size();let raf=0;const epoch=performance.now();const draw=()=>{const t=active?frame.current.t:(performance.now()-epoch)/1000;orb.draw(t,frame.current,active?progress.current:.35);raf=requestAnimationFrame(draw);};draw();return()=>{cancelAnimationFrame(raf);ro.disconnect();orb.dispose();orb.renderer.domElement.remove();};
 },[dna,active,frame,progress]);return <div ref={host} className={'orb '+(active?'orb-full':'')}>{fallback&&<div className="fallback-orb"/>}</div>;
}
function AudioPlayer({blob}:{blob:Blob}){const [url,setUrl]=useState('');useEffect(()=>{const u=URL.createObjectURL(blob);setUrl(u);return()=>URL.revokeObjectURL(u);},[blob]);return url?<audio controls preload="metadata" src={url}/>:null;}
const durationText=(s:number)=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
function midiFile(events:MidiTrace[]){
 const data:number[]=[];let last=0;const vlq=(n:number)=>{const a=[n&127];while((n>>=7)>0)a.unshift((n&127)|128);return a;};
 for(const e of [...events].sort((a,b)=>a.t-b.t)){if(!e.data.length||e.data[0]<128||e.data[0]>=240)continue;const tick=Math.max(last,Math.round(e.t*960));data.push(...vlq(tick-last),...e.data);last=tick;}
 data.push(0,255,47,0);const n=data.length;return new Blob([new Uint8Array([77,84,104,100,0,0,0,6,0,0,0,1,1,224,77,84,114,107,(n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255]),new Uint8Array(data)],{type:'audio/midi'});
}
function App(){
 const [phase,setPhase]=useState<Phase>('home'),[tags,setTags]=useState<Word[]>([]),[seed,setSeed]=useState(newSeed),[duration,setDuration]=useState(3),[elapsed,setElapsed]=useState(0),[encounter,setEncounter]=useState(''),[result,setResult]=useState<Entry|null>(null),[gallery,setGallery]=useState<Entry[]>([]),[notice,setNotice]=useState(''),[saved,setSaved]=useState(false),[busySave,setBusySave]=useState(false);
 const preview=useMemo(()=>generate(tags,seed),[tags,seed]),dna=result&&(phase==='result')?result.dna:preview;
 const frame=useRef<Frame>({...still}),progress=useRef(0),session=useRef<Session|null>(null),preparing=useRef<Recorder|null>(null),launch=useRef(0),running=useRef(false),timer=useRef<number>(0),phaseRef=useRef<Phase>('home');
 const fx=useRef(new JourneyMidi()),access=useRef<MIDIAccess|null>(null),input=useRef<MIDIInput|null>(null),output=useRef<MIDIOutput|null>(null),token=useRef(0),connecting=useRef(false);
 const [status,setStatus]=useState('Piano non relié'),[connected,setConnected]=useState(false),[outReady,setOutReady]=useState(false),[connectingUI,setConnectingUI]=useState(false),[midiCount,setMidiCount]=useState(0),[messages,setMessages]=useState(0),[lastMidi,setLastMidi]=useState('Aucune note reçue'),[outChannel,setOutChannel]=useState(2),[portList,setPortList]=useState<{inputs:MIDIInput[];outputs:MIDIOutput[]}>({inputs:[],outputs:[]}),[inId,setInId]=useState(''),[outId,setOutId]=useState('');
 const testActive=useRef(false),previewTimer=useRef<number>(0),[testing,setTesting]=useState(false),[testSent,setTestSent]=useState(0),[testReceived,setTestReceived]=useState(0),[testError,setTestError]=useState(false);
 const [record,setRecord]=useState(false),[devices,setDevices]=useState<MediaDeviceInfo[]>([]),[audioId,setAudioId]=useState(''),[audioStatus,setAudioStatus]=useState(''),[videoProgress,setVideoProgress]=useState<number|null>(null),[exportKind,setExportKind]=useState<'video'|'mp3'>('video'),videoAbort=useRef<AbortController|null>(null),videoCanvas=useRef<HTMLCanvasElement>(null);
 function go(p:Phase){phaseRef.current=p;setPhase(p);}
 function stopTest(){clearTimeout(previewTimer.current);testActive.current=false;setTesting(false);fx.current.onNoteSent=undefined;fx.current.onSendError=undefined;fx.current.onMessage=undefined;fx.current.stop();}
 function event(e:MIDIMessageEvent){const d=e.data;if(!d?.length||d[0]>=240)return;setMessages(x=>x+1);if(d.length<3||fx.current.isReturned(d))return;const note=(d[0]&240)===144&&d[2]>0;
  if(note){setLastMidi('Canal '+((d[0]&15)+1)+' · note '+d[1]+' · vélocité '+d[2]);setMidiCount(x=>x+1);if(testActive.current)setTestReceived(x=>x+1);}
  if(testActive.current){fx.current.input(d);if(note)frame.current={...frame.current,energy:.9,pitch:d[1]/127};return;}
  const s=session.current;if(!running.current||!s)return;const t=(performance.now()-s.start)/1000;
  if(s.midi.length<100000)s.midi.push({t,data:Array.from(d)});
  if(note){if(s.gestures.length<30000)s.gestures.push({t,n:d[1],v:d[2]});s.last=t;s.energy=clamp(s.energy+.18+d[2]/250);s.pitch=s.pitch*.7+d[1]/127*.3;fx.current.playResponses(s.director.react(t,d[1],d[2]));}
 }
 async function releasePorts(){
 const i=input.current,o=output.current;input.current=null;output.current=null;
 if(i)i.onmidimessage=null;
 setConnected(false);setOutReady(false);setInId('');setOutId('');
 await Promise.allSettled([i?.close(),o?.close()]);
}
async function disconnect(){
 if(connecting.current)return;connecting.current=true;setConnectingUI(true);token.current++;
 try{stopTest();if(access.current)access.current.onstatechange=null;await releasePorts();setStatus('Piano libéré. Tu peux le reconnecter.');}
 finally{connecting.current=false;setConnectingUI(false);}
}
function listPorts(a:MIDIAccess){const inputs=[...a.inputs.values()].filter(p=>p.state==='connected'),outputs=[...a.outputs.values()].filter(p=>p.state==='connected');setPortList({inputs,outputs});return {inputs,outputs};}
 async function bindPorts(a:MIDIAccess,i:MIDIInput|undefined,o:MIDIOutput|undefined,k:number){
  await releasePorts();if(k!==token.current)return;setMidiCount(0);setMessages(0);setLastMidi('Aucune note reçue');setInId(i?.id||'');setOutId(o?.id||'');
  if(!i){setStatus('Choisis une entrée MIDI.');return;}await i.open();if(k!==token.current){void i.close().catch(()=>{});return;}input.current=i;i.onmidimessage=event;
  if(o){await o.open();if(k!==token.current){void o.close().catch(()=>{});return;}output.current=o;}setConnected(true);setOutReady(!!o);setStatus((i.name||'Piano')+(o?' · MIDI entrée/sortie':' · entrée seule'));
 }
 async function connect(){
  if(connecting.current)return;connecting.current=true;setConnectingUI(true);const k=++token.current;stopTest();setStatus('Initialisation MIDI…');
  try{if(access.current)access.current.onstatechange=null;await releasePorts();const a=await getPianoMidiAccess(true);if(k!==token.current)return;if(access.current)access.current.onstatechange=null;access.current=a;
   const {inputs,outputs}=listPorts(a),i=chooseMidiPort(inputs,undefined,''),o=chooseMidiPort(outputs,undefined,'',i?.name||'');
   a.onstatechange=()=>{listPorts(a);if(input.current?.state==='disconnected'||output.current?.state==='disconnected'){if(running.current)void finish(true);else if(phaseRef.current==='preparing')cancelPrepare();else stopTest();void releasePorts();setStatus('Piano déconnecté : reconnecte-le.');}};
   await bindPorts(a,i,o,k);
  }catch(e){if(k===token.current){await releasePorts();setStatus(e instanceof Error?e.message:String(e));}}finally{connecting.current=false;setConnectingUI(false);}
 }
 async function selectPorts(inKey:string,outKey:string){const a=access.current;if(!a||connecting.current)return;connecting.current=true;setConnectingUI(true);const k=++token.current;stopTest();try{await bindPorts(a,a.inputs.get(inKey),a.outputs.get(outKey),k);}catch(e){await releasePorts();setStatus(e instanceof Error?e.message:String(e));}finally{connecting.current=false;setConnectingUI(false);}}
 function testMidi(){if(testActive.current){stopTest();return;}setTestSent(0);setTestReceived(0);setTestError(false);if(!output.current||output.current.state!=='connected'){setStatus('Connecte une sortie MIDI.');return;}fx.current.onNoteSent=()=>{if(testActive.current)setTestSent(x=>x+1);};fx.current.onSendError=()=>setTestError(true);if(!fx.current.start(output.current,TEST,outChannel-1,true)){stopTest();return;}fx.current.setMix(1);testActive.current=true;setTesting(true);previewTimer.current=window.setTimeout(stopTest,300000);}
 function testDo(){if(!testActive.current)return;fx.current.grain(fx.current.channels[0],60,80,0,280);for(let i=1;i<=4;i++)fx.current.grain(fx.current.channels[0],60,80*Math.pow(.82,i-1),420*i,280);}
 async function scanAudio(){try{const list=await audioInputs();setDevices(list);setAudioStatus(list.some(x=>x.deviceId&&x.label)?'Choisis l’entrée USB exacte.':'Autorise l’accès audio dans les paramètres du site puis actualise. Aucun micro n’est ouvert automatiquement.');}catch(e){setAudioStatus(String(e));}}
 function choose(t:Word){stopTest();setResult(null);setTags(old=>old.includes(t)?old.filter(x=>x!==t):old.length<3?[...old,t]:old);setSeed(newSeed());}
 function surprise(){stopTest();const a=[...WORDS];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}setTags(a.slice(0,3));setSeed(newSeed());}
 function cancelPrepare(){launch.current++;preparing.current?.abort();preparing.current=null;go('home');}
 async function begin(){
  if(running.current||phaseRef.current!=='home'||tags.length!==3||!input.current||!output.current){setNotice('Choisis trois mots et relie ton piano en MIDI.');return;}
  stopTest();setNotice('');setResult(null);setSaved(false);const k=++launch.current;go('preparing');let rec:Recorder|null=null;
  try{
   if(record){rec=new Recorder();preparing.current=rec;rec.onLost=()=>{setNotice('Entrée audio déconnectée. Traversée arrêtée.');if(running.current)void finish(true);else cancelPrepare();};await rec.start(audioId);}
   if(k!==launch.current){rec?.abort();return;}preparing.current=null;
   const s:Session={dna:preview,seconds:duration*60,start:performance.now(),gestures:[],frames:[{...still}],midi:[],rec,last:0,energy:0,pitch:.5,density:0,echo:0,director:new Director(preview,duration*60,newSeed())};
   session.current=s;fx.current.onMessage=d=>{if(session.current===s&&s.midi.length<100000)s.midi.push({t:Math.max(0,(performance.now()-s.start)/1000),data:[...d]});};fx.current.onNoteSent=()=>{s.echo=clamp(s.echo+.18);};fx.current.onSendError=()=>setNotice('La sortie MIDI est indisponible.');
   if(!fx.current.start(output.current,s.dna,outChannel-1))throw Error('Sortie MIDI indisponible.');fx.current.setMix(0);running.current=true;setElapsed(0);setEncounter('');frame.current={...still};progress.current=0;go('travel');
   timer.current=window.setInterval(()=>{if(!running.current||session.current!==s)return;const t=(performance.now()-s.start)/1000,p=clamp(t/s.seconds);s.energy*=.87;s.echo*=.84;
    let recent=0;for(let i=s.gestures.length-1;i>=0&&s.gestures[i].t>t-2;i--)recent++;s.density=clamp(recent/20);
    const ep=s.director.tick(t,s.gestures);
    if(ep){fx.current.enter(ep);setEncounter(SCENES[ep.kind].label);}
    const active=s.director.current,age=active?t-active.t:0,remain=active?active.end-t:0;
    const intensity=active?Math.min(1,age/.8,remain/1.2):0;
    if(!active)setEncounter('');
    const f={t,energy:Math.max(s.energy,s.rec?.level()??0),pitch:s.pitch,density:s.density,echo:s.echo,scene:active?SCENES[active.kind].shape:0,scenePower:Math.max(0,intensity)};
    frame.current=f;progress.current=p;s.frames.push(f);
    fx.current.setMix(active&&active.kind!=='eclipse'?(.72+.24*intensity)*Math.min(1,Math.max(0,(s.seconds-t)/3)):0);
    setElapsed(Math.min(s.seconds,Math.floor(t)));
    if(t>=s.seconds)void finish(true);
   },100);
  }catch(e){rec?.abort();preparing.current=null;session.current=null;stopTest();if(k===launch.current){setNotice(String(e));go('home');}}
 }
 async function finish(keep:boolean){
  if(!running.current)return;running.current=false;clearInterval(timer.current);const s=session.current;if(!s){go('home');return;}
  const seconds=Math.min(s.seconds,Math.max(0,(performance.now()-s.start)/1000));fx.current.stop();fx.current.onMessage=undefined;fx.current.onNoteSent=undefined;fx.current.onSendError=undefined;session.current=null;
  if(!keep){s.rec?.abort();go('home');return;}go('finishing');let audio:Blob|undefined,audioInfo:string|undefined;
  try{const a=await s.rec?.finish();if(a){audio=a.blob;audioInfo=a.info;}}catch(e){setNotice('Audio non conservé : '+String(e));}
  const entry:Entry={id:crypto.randomUUID(),dna:s.dna,seconds,date:new Date().toISOString(),story:narrate(s.dna,s.gestures,seconds,s.director.events.filter(e=>e.t<=seconds).map(e=>({t:e.t,text:SCENES[e.kind].description}))),episodes:s.director.events,frames:s.frames,gestures:s.gestures,midi:s.midi,audio,audioInfo};setResult(entry);setSaved(false);go('result');
 }
 useEffect(()=>{loadCrossings().then(x=>setGallery(x)).catch(()=>setNotice('Galerie locale indisponible.'));const hide=()=>{if(document.hidden){stopTest();if(running.current)void finish(true);if(phaseRef.current==='preparing')cancelPrepare();videoAbort.current?.abort();}};const unload=()=>{launch.current++;clearInterval(timer.current);fx.current.stop();preparing.current?.abort();session.current?.rec?.abort();videoAbort.current?.abort();if(access.current)access.current.onstatechange=null;void releasePorts();};const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){if(testActive.current)stopTest();if(running.current)void finish(true);if(phaseRef.current==='preparing')cancelPrepare();}};
  document.addEventListener('visibilitychange',hide);window.addEventListener('pagehide',unload);window.addEventListener('keydown',key);return()=>{unload();token.current++;if(access.current)access.current.onstatechange=null;void releasePorts();document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',unload);window.removeEventListener('keydown',key);};
 },[]);
 async function save(){if(!result||busySave||saved)return;setBusySave(true);try{await storeCrossing(result);setGallery(old=>[result,...old.filter(x=>x.id!==result.id)]);setSaved(true);setNotice('Univers conservé sur cet appareil.');}catch(e){setNotice('Sauvegarde impossible : '+String(e));}finally{setBusySave(false);}}
 async function remove(id:string){try{await removeCrossing(id);setGallery(old=>old.filter(x=>x.id!==id));}catch(e){setNotice(String(e));}}
 function revisit(c:Entry){stopTest();setResult(null);setTags(c.dna.tags);setSeed(c.dna.seed);setDuration(Math.max(1,Math.min(6,Math.round(c.seconds/60))));setNotice('Même univers, nouvelle traversée.');go('home');}
 async function film(){if(!result?.audio||videoAbort.current)return;setExportKind('video');const ac=new AbortController();videoAbort.current=ac;setVideoProgress(0);setNotice('');await new Promise<void>(r=>requestAnimationFrame(()=>r()));try{if(!videoCanvas.current)throw Error('Canvas indisponible');const format=await exportFilm(result,videoCanvas.current,setVideoProgress,ac.signal);setNotice('Film '+format+' exporté.');}catch(e){setNotice(String(e));}finally{videoAbort.current=null;setVideoProgress(null);}}
 async function mp3(){if(!result?.audio||videoAbort.current)return;setExportKind('mp3');const ac=new AbortController();videoAbort.current=ac;setVideoProgress(0);setNotice('');try{await exportMp3(result,setVideoProgress,ac.signal);setNotice('MP3 320 kbps exporté.');}catch(e){setNotice(String(e));}finally{videoAbort.current=null;setVideoProgress(null);}}
 function home(){stopTest();setResult(null);setTags([]);setSeed(newSeed());setNotice('');go('home');}
 return <main className={phase==='travel'?'immersive':''}>
 {phase==='home'&&<section className="screen home">
  <header><span>HypnoPiano<em>•°</em></span><button className="text-button" onClick={()=>{stopTest();go('gallery');}}>Ma constellation <small>{gallery.length}</small></button></header>
  <div className="intro"><p className="eyebrow">L’art de la dérive hypnomusicale</p><h1>Qu’est-ce qui t’appelle ?</h1><p>Choisis trois mots. Un univers va naître.</p></div>
  <OrbView dna={preview} frame={frame} progress={progress}/>
  <div className="tag-grid">{WORDS.map(t=><button key={t} aria-pressed={tags.includes(t)} className={tags.includes(t)?'selected':''} disabled={tags.length===3&&!tags.includes(t)} onClick={()=>choose(t)}>{t}</button>)}</div>
  <div className="between"><small>{tags.length}/3 mots</small><button className="text-button" onClick={surprise}>Laisser le hasard choisir</button></div>
  <div className="duration"><label>Durée de la traversée</label><div className="segments">{[1,2,3,4,5,6].map(n=><button key={n} className={duration===n?'selected':''} aria-pressed={duration===n} onClick={()=>setDuration(n)}>{n} min</button>)}</div></div>
  <div className="connection"><button onClick={connect} disabled={connectingUI}>{connectingUI?'Connexion…':connected?'Piano relié · reconnecter':'Relier mon piano'}</button><small role="status">{status} · {midiCount} notes</small>{connected&&<button className="text-button" disabled={connectingUI} onClick={()=>void disconnect()}>Libérer le piano</button>}{/service MIDI|initialisation|initialization|permission|refusé/i.test(status)&&<div className="settings"><small>Ferme MorphoPiano et les autres applications MIDI. Ferme complètement Chrome ou Edge, rebranche le piano, puis ouvre cette page seule. Si nécessaire, autorise MIDI dans les paramètres du site.</small><button onClick={()=>location.reload()} disabled={connectingUI}>Recharger la page</button></div>}</div>
  <details><summary>Test delay & connexion MIDI</summary><div className="settings">{portList.inputs.length>0&&<label>Entrée<select value={inId} disabled={connectingUI} onChange={e=>void selectPorts(e.target.value,outId)}><option value="">Choisir</option>{portList.inputs.map(p=><option key={p.id} value={p.id}>{p.name||p.id}</option>)}</select></label>}{portList.outputs.length>0&&<label>Sortie<select value={outId} disabled={connectingUI} onChange={e=>void selectPorts(inId,e.target.value)}><option value="">Choisir</option>{portList.outputs.map(p=><option key={p.id} value={p.id}>{p.name||p.id}</option>)}</select></label>}<small>{messages} messages · {lastMidi}</small><label>Canal de sortie<select disabled={testing} value={outChannel} onChange={e=>setOutChannel(Number(e.target.value))}>{Array.from({length:16},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}</select></label><button onClick={testMidi} disabled={!outReady&&!testing}>{testing?'Arrêter le test':'Tester le delay MIDI'}</button>{testing&&<><small>Joue quelques notes. Quatre échos à 420 ms.</small><button onClick={testDo}>Écouter un Do + échos</button></>}<small>{testReceived} notes jouées · {testSent} envoyées{testError?' · Erreur de sortie':''}</small></div></details>
  <details open={record||undefined}><summary>Enregistrement de la traversée</summary><div className="settings"><label className="check"><input type="checkbox" checked={record} onChange={e=>{setRecord(e.target.checked);if(e.target.checked)void scanAudio();}}/> Enregistrer le son USB du piano</label>{record&&<><button onClick={scanAudio}>Actualiser les entrées audio</button><select value={audioId} onChange={e=>setAudioId(e.target.value)}><option value="">Choisir l’entrée USB</option>{devices.filter(d=>d.deviceId&&d.label).map(d=><option key={d.deviceId} value={d.deviceId}>{d.label}</option>)}</select><small>{audioStatus} Aucun retour audio vers le piano.</small></>}</div></details>
  <button className="primary" disabled={tags.length!==3||!connected||!outReady||connectingUI||(record&&!audioId)} onClick={()=>void begin()}>Entrer dans l’univers</button>
  <p className="quiet">Sans voix. Sans partition. Sans performance.</p>
 </section>}
 {phase==='preparing'&&<section className="screen centered"><h1>Naissance…</h1><p>Préparation du piano et de la capture.</p><button onClick={cancelPrepare}>Annuler</button></section>}
 {phase==='travel'&&<><OrbView dna={session.current!.dna} frame={frame} progress={progress} active/><div className="travel-top"><small>{session.current?.dna.tags.join(' · ')}</small><button className="text-button" onClick={()=>void finish(true)}>Terminer</button></div><div className="travel-bottom"><small>{durationText(elapsed)} / {durationText(session.current?.seconds||duration*60)} {record?' · REC':''}</small><progress max={session.current?.seconds||duration*60} value={elapsed}/><p aria-live="off" style={{minHeight:'1.6em',opacity:encounter?.85:.45}}>{encounter||'Improvise. Écoute. Laisse venir.'}</p></div></>}
 {phase==='finishing'&&<section className="screen centered"><h1>Les dernières résonances…</h1><p>Composition de ton odyssée et préparation de l’enregistrement.</p></section>}
 {phase==='result'&&result&&<section className="screen result"><p className="eyebrow">Ton univers s’est révélé</p><OrbView dna={dna} frame={frame} progress={progress}/><h1 className="revealed">{result.story.title}</h1><small>{result.dna.tags.join(' · ')} · {durationText(result.seconds)}</small><div className="story">{result.story.paragraphs.map((p,i)=><p key={i}>{p}</p>)}</div>
 {result.audio&&<><AudioPlayer blob={result.audio}/><small>{result.audioInfo}</small></>}
 <button className="primary" disabled={saved||busySave||videoProgress!==null} onClick={()=>void save()}>{saved?'Univers conservé':busySave?'Conservation…':'Conserver cet univers'}</button>
 <div className="export-row">{result.audio&&<button disabled={videoProgress!==null} onClick={()=>download(result.audio!,slug(result.story.title)+'.wav')}>WAV 24 bits</button>}{result.audio&&<button disabled={videoProgress!==null} onClick={()=>void mp3()}>MP3 320 kbps</button>}{result.audio&&<button disabled={videoProgress!==null} onClick={()=>void film()}>Film MP4 / WebM</button>}{!!result.midi?.length&&<button onClick={()=>download(midiFile(result.midi!),slug(result.story.title)+'.mid')}>MIDI</button>}<button onClick={()=>exportUniverse(result)}>Univers .hypno</button></div>
 {videoProgress!==null&&<div className="settings">{exportKind==='video'&&<canvas ref={videoCanvas} className="film-preview"/>}<progress max={1} value={videoProgress}/><small>{exportKind==='video'?'Rendu du film en temps réel':'Encodage MP3 local'} · {Math.round(videoProgress*100)} %</small><button onClick={()=>videoAbort.current?.abort()}>Annuler le rendu</button></div>}
 <button disabled={videoProgress!==null||busySave} className="text-button" onClick={()=>revisit(result)}>Revisiter cet univers</button><button disabled={videoProgress!==null||busySave} className="text-button" onClick={home}>{saved?'Nouvelle traversée':'Laisser se dissoudre'}</button>{Boolean(result.episodes?.length)&&<details><summary>Les rencontres de ta traversée · {result.episodes?.length}</summary><div className="settings">{result.episodes?.map((e,i)=><small key={i}>{durationText(e.t)} · {SCENES[e.kind].label}</small>)}</div></details>}<small>Une évocation poétique, sans diagnostic ni interprétation de la personnalité.</small>
 </section>}
 {phase==='gallery'&&<section className="screen gallery"><header><span>Ma constellation</span><button className="text-button" onClick={home}>Retour</button></header><h1>Les univers conservés</h1>{!gallery.length&&<p>Les univers que tu choisiras de garder apparaîtront ici.</p>}{gallery.map(c=><article key={c.id} className="universe-card"><div className="mini-orb" style={{background:'radial-gradient(circle at 35% 35%,#fff8, #'+c.dna.colors[0].toString(16).padStart(6,'0')+'66 35%,#080b13 70%)'}}/><div><strong>{c.story.title}</strong><small>{c.dna.tags.join(' · ')} · {durationText(c.seconds)}</small><div className="export-row"><button onClick={()=>{setResult(c);setSaved(true);go('result');}}>Ouvrir</button><button onClick={()=>revisit(c)}>Revisiter</button><button className="text-button" onClick={()=>{if(window.confirm('Retirer cet univers de ta constellation ?'))void remove(c.id);}}>Retirer</button></div></div></article>)}</section>}
 {notice&&<p className="notice" role="status">{notice}</p>}
 {phase!=='travel'&&<footer>HypnoPiano •° · V0.3 · Local, sans LLM · <a href="./licenses/">Licences</a></footer>}
 </main>;
}
createRoot(document.getElementById('root')!).render(<App/>);
