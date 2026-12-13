import {Orb,still,type Crossing,type Frame,clamp} from './universe';
const worklet=`
class Capture extends AudioWorkletProcessor{
 constructor(){super();this.l=new Float32Array(4096);this.r=new Float32Array(4096);this.n=0;this.done=false;this.port.onmessage=e=>{if(e.data==='stop'){this.flush();this.done=true;this.port.postMessage({done:true});}};}
 flush(){if(!this.n)return;const l=this.l.slice(0,this.n),r=this.r.slice(0,this.n);this.port.postMessage({l,r},[l.buffer,r.buffer]);this.n=0;}
 process(inputs){if(this.done)return false;const a=inputs[0];if(a?.length){for(let i=0;i<a[0].length;i++){this.l[this.n]=a[0][i];this.r[this.n]=a[1]?.[i]??a[0][i];if(++this.n===4096)this.flush();}}return true;}
}
registerProcessor('hypno-capture',Capture);
`;
export async function audioInputs(){return (await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput');}
export class Recorder{
 ctx:AudioContext|null=null;stream:MediaStream|null=null;node:AudioWorkletNode|null=null;source:MediaStreamAudioSourceNode|null=null;analyser:AnalyserNode|null=null;
 l:Float32Array[]=[];r:Float32Array[]=[];rate=48000;channels=0;label='';stopped=false;meter=new Float32Array(256);samples=0;onLost?:()=>void;
 async start(id:string){
  if(!id)throw Error('Choisis explicitement l’entrée USB de ton piano.');
  try{
   this.ctx=new AudioContext();await this.ctx.resume();
   this.stream=await navigator.mediaDevices.getUserMedia({audio:{deviceId:{exact:id},channelCount:{ideal:2},echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false});
   if(this.stopped){this.stream.getTracks().forEach(t=>t.stop());throw Error('Capture annulée.');}
   const track=this.stream.getAudioTracks()[0],settings=track.getSettings();if(settings.deviceId!==id)throw Error('Entrée audio différente de celle sélectionnée.');
   this.channels=settings.channelCount||0;this.label=track.label;this.rate=this.ctx.sampleRate;track.onended=()=>{if(!this.stopped)this.onLost?.();};
   const url=URL.createObjectURL(new Blob([worklet],{type:'text/javascript'}));try{await this.ctx.audioWorklet.addModule(url);}finally{URL.revokeObjectURL(url);}
   if(this.stopped)throw Error('Capture annulée.');
   this.source=this.ctx.createMediaStreamSource(this.stream);this.analyser=this.ctx.createAnalyser();this.analyser.fftSize=256;
   this.node=new AudioWorkletNode(this.ctx,'hypno-capture',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});
   this.node.port.onmessage=e=>{if(e.data.l&&this.samples<Math.ceil(this.rate*365)){this.l.push(e.data.l);this.r.push(e.data.r);this.samples+=e.data.l.length;}};
   const mute=this.ctx.createGain();mute.gain.value=0;this.source.connect(this.analyser);this.analyser.connect(this.node);this.node.connect(mute).connect(this.ctx.destination);
  }catch(e){this.abort();throw e;}
 }
 level(){if(!this.analyser)return 0;this.analyser.getFloatTimeDomainData(this.meter);let n=0;for(const x of this.meter)n+=x*x;return clamp(Math.sqrt(n/this.meter.length)*4);}
 async finish(){this.stopped=true;if(!this.node){this.abort();return null;}
  await new Promise<void>(resolve=>{const node=this.node!,old=node.port.onmessage;let done=false;const finish=()=>{if(done)return;done=true;clearTimeout(timer);resolve();};const timer=setTimeout(finish,700);node.port.onmessage=e=>{if(e.data.done)finish();else old?.call(node.port,e);};node.port.postMessage('stop');});
  this.close();if(!this.samples)return null;
  const l=new Float32Array(this.samples),r=new Float32Array(this.samples);let at=0;for(let i=0;i<this.l.length;i++){l.set(this.l[i],at);r.set(this.r[i],at);at+=this.l[i].length;}this.l=[];this.r=[];
  return master(l,r,this.rate);
 }
 close(){this.stream?.getTracks().forEach(t=>{t.onended=null;t.stop();});this.source?.disconnect();this.node?.disconnect();this.analyser?.disconnect();void this.ctx?.close().catch(()=>{});this.stream=null;this.ctx=null;this.node=null;this.analyser=null;}
 abort(){this.stopped=true;this.close();this.l=[];this.r=[];}
}
async function master(l:Float32Array,r:Float32Array,rate:number){
 const ctx=new OfflineAudioContext(2,l.length,rate),b=ctx.createBuffer(2,l.length,rate);
 let sidePower=0,power=0;for(let i=0;i<l.length;i++){const m=(l[i]+r[i])*.5,s=(l[i]-r[i])*.5;sidePower+=s*s;power+=m*m+s*s;l[i]=m+s*1.12;r[i]=m-s*1.12;}
 b.copyToChannel(l,0);b.copyToChannel(r,1);const src=ctx.createBufferSource();src.buffer=b;
 const hp=ctx.createBiquadFilter();hp.type='highpass';hp.frequency.value=30;hp.Q.value=.5;
 const eq=ctx.createBiquadFilter();eq.type='peaking';eq.frequency.value=260;eq.Q.value=.85;eq.gain.value=-1.2;
 const comp=ctx.createDynamicsCompressor();comp.threshold.value=-19;comp.knee.value=18;comp.ratio.value=1.8;comp.attack.value=.025;comp.release.value=.25;
 src.connect(hp).connect(eq).connect(comp).connect(ctx.destination);src.start();const rendered=await ctx.startRendering(),a=rendered.getChannelData(0),d=rendered.getChannelData(1);
 let peak=0,sum=0;for(let i=0;i<a.length;i++){peak=Math.max(peak,Math.abs(a[i]),Math.abs(d[i]));sum+=a[i]*a[i]+d[i]*d[i];}
 const rms=Math.sqrt(sum/(a.length*2)),gain=peak>1e-5?Math.min(.89/peak,.125/Math.max(rms,1e-6),3):1;
 const bytes=new ArrayBuffer(44+a.length*6),v=new DataView(bytes);const str=(off:number,s:string)=>{for(let i=0;i<s.length;i++)v.setUint8(off+i,s.charCodeAt(i));};
 str(0,'RIFF');v.setUint32(4,bytes.byteLength-8,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,2,true);v.setUint32(24,rate,true);v.setUint32(28,rate*6,true);v.setUint16(32,6,true);v.setUint16(34,24,true);str(36,'data');v.setUint32(40,a.length*6,true);
 let off=44;for(let i=0;i<a.length;i++){const fade=Math.min(1,i/(rate*.012),(a.length-1-i)/(rate*.06));for(const x of [a[i],d[i]]){const q=Math.round(clamp(x*gain*fade,-1,1)*8388607);v.setUint8(off++,q&255);v.setUint8(off++,(q>>8)&255);v.setUint8(off++,(q>>16)&255);}}
 return {blob:new Blob([bytes],{type:'audio/wav'}),info:rate+' Hz · WAV 24 bits · '+(sidePower<Math.max(power*1e-6,1e-10)?'source mono / canaux identiques':'stéréo enrichie')+(rms<.0001?' · signal très faible':''),silent:rms<.0001};
}
export function download(blob:Blob,name:string){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
export function slug(title:string){return title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'').toLowerCase()||'hypnopiano';}
export async function database(){return new Promise<IDBDatabase>((ok,fail)=>{const req=indexedDB.open('hypnopiano-univers-v1',1);req.onupgradeneeded=()=>req.result.createObjectStore('crossings',{keyPath:'id'});req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);});}
export async function loadCrossings(){const db=await database();try{return await new Promise<Crossing[]>((ok,fail)=>{const r=db.transaction('crossings').objectStore('crossings').getAll();r.onsuccess=()=>ok(r.result.sort((a,b)=>b.date.localeCompare(a.date)));r.onerror=()=>fail(r.error);});}finally{db.close();}}
export async function storeCrossing(c:Crossing){const db=await database();try{await new Promise<void>((ok,fail)=>{const tx=db.transaction('crossings','readwrite');tx.objectStore('crossings').put(c);tx.oncomplete=()=>ok();tx.onerror=()=>fail(tx.error);tx.onabort=()=>fail(tx.error);});}finally{db.close();}}
export async function removeCrossing(id:string){const db=await database();try{await new Promise<void>((ok,fail)=>{const tx=db.transaction('crossings','readwrite');tx.objectStore('crossings').delete(id);tx.oncomplete=()=>ok();tx.onerror=()=>fail(tx.error);tx.onabort=()=>fail(tx.error);});}finally{db.close();}}
export function exportUniverse(c:Crossing){download(new Blob([JSON.stringify({version:1,dna:c.dna,seconds:c.seconds,story:c.story,gestures:c.gestures,frames:c.frames,episodes:c.episodes})],{type:'application/json'}),slug(c.story.title)+'.hypno');}
export async function exportFilm(c:Crossing,canvas:HTMLCanvasElement,onProgress:(p:number)=>void,signal:AbortSignal){
 if(!c.audio)throw Error('Une capture audio est nécessaire pour le film.');
 if(!window.MediaRecorder||!canvas.captureStream)throw Error('Export vidéo indisponible sur ce navigateur.');
 const mime=['video/mp4;codecs=avc1.42001f,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
 if(!mime)throw Error('Aucun encodeur vidéo compatible.');
 const ctx=new AudioContext();let orb:Orb|undefined,stream:MediaStream|undefined,rec:MediaRecorder|undefined,raf=0;let src:AudioBufferSourceNode|undefined;
 try{await ctx.resume();const audio=await ctx.decodeAudioData(await c.audio.arrayBuffer());if(signal.aborted)throw Error('Export annulé.');
  orb=new Orb(c.dna);orb.size(1280,720);canvas.width=1280;canvas.height=720;const g=canvas.getContext('2d')!;const out=ctx.createMediaStreamDestination();src=ctx.createBufferSource();src.buffer=audio;src.connect(out);
  const video=canvas.captureStream(30);stream=new MediaStream([...video.getVideoTracks(),...out.stream.getAudioTracks()]);
  rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:6000000,audioBitsPerSecond:256000});
  const chunks:Blob[]=[];const recorder=rec;let ix=0;const actual=audio.duration;let start=ctx.currentTime+.12;
  const draw=()=>{const t=clamp(ctx.currentTime-start,0,actual);while(ix+1<c.frames.length&&c.frames[ix+1].t<=t)ix++;const f=c.frames[ix]||still;orb!.draw(t,f,t/actual);g.drawImage(orb!.renderer.domElement,0,0,1280,720);
   if(t<3||t>actual-3){g.fillStyle='rgba(8,11,19,.25)';g.fillRect(0,0,1280,720);g.font='34px Georgia';g.textAlign='center';g.fillStyle='#eee6d4';g.fillText(c.story.title,640,650,1150);}
   onProgress(t/actual);if(recorder.state!=='inactive')raf=requestAnimationFrame(draw);};
  const result=await new Promise<Blob>((ok,fail)=>{let timer:number;const stop=()=>{if(recorder.state!=='inactive')recorder.stop();};const abort=()=>{stop();fail(Error('Export annulé.'));};
   signal.addEventListener('abort',abort,{once:true});recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
   recorder.onerror=()=>{clearTimeout(timer);signal.removeEventListener('abort',abort);fail(Error('Encodage vidéo interrompu.'));};
   recorder.onstop=()=>{clearTimeout(timer);signal.removeEventListener('abort',abort);ok(new Blob(chunks,{type:recorder.mimeType||mime}));};
   recorder.start(1000);src!.onended=stop;src!.start(start);timer=window.setTimeout(stop,(actual+1)*1000);draw();
  });
  if(signal.aborted)throw Error('Export annulé.');if(!result.size)throw Error('Vidéo vide.');download(result,slug(c.story.title)+(result.type.includes('mp4')?'.mp4':'.webm'));return result.type.includes('mp4')?'MP4':'WebM';
 }finally{cancelAnimationFrame(raf);if(rec&&rec.state!=='inactive')rec.stop();try{src?.stop();}catch{}stream?.getTracks().forEach(t=>t.stop());orb?.dispose();await ctx.close().catch(()=>{});}
}


/** Local 320 kbps stereo export, encoded in a separate worker. */
export async function exportMp3(c:Crossing,onProgress:(p:number)=>void,signal:AbortSignal){
 if(!c.audio)throw Error('Aucun audio à exporter.');
 const worker=new Worker(new URL('./mp3.worker.ts',import.meta.url),{type:'module'});
 const ask=(message:any,transfer:Transferable[]=[])=>new Promise<any>((ok,fail)=>{
  const abort=()=>{clear();fail(Error('Export annulé.'));};
  const clear=()=>{worker.onmessage=null;worker.onerror=null;signal.removeEventListener('abort',abort);};
  if(signal.aborted){fail(Error('Export annulé.'));return;}
  signal.addEventListener('abort',abort,{once:true});
  worker.onerror=e=>{clear();fail(Error(e.message||'Encodeur MP3 indisponible.'));};
  worker.onmessage=e=>{clear();if(e.data.error)fail(Error(e.data.error));else ok(e.data);};
  worker.postMessage(message,transfer);
 });
 try{
  const header=new DataView(await c.audio.slice(0,44).arrayBuffer()),rate=header.getUint32(24,true),length=header.getUint32(40,true);
  if(header.getUint16(22,true)!==2||header.getUint16(34,true)!==24||length+44>c.audio.size)throw Error('WAV stéréo 24 bits attendu.');
  await ask({type:'init',rate});const block=65536*6;
  for(let offset=0;offset<length;offset+=block){
   const b=new Uint8Array(await c.audio.slice(44+offset,44+Math.min(length,offset+block)).arrayBuffer()),n=Math.floor(b.length/6),l=new Float32Array(n),r=new Float32Array(n);
   const get=(i:number)=>((b[i]|b[i+1]<<8|b[i+2]<<16)<<8>>8)/8388608;
   for(let i=0;i<n;i++){l[i]=get(i*6);r[i]=get(i*6+3);}
   await ask({type:'block',channels:[l,r]},[l.buffer,r.buffer]);onProgress(Math.min(1,(offset+b.length)/length));
  }
  const res=await ask({type:'end'});if(!res.blob?.size)throw Error('MP3 vide.');download(res.blob,slug(c.story.title)+'.mp3');
 }finally{worker.terminate();}
}
