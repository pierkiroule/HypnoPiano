import test from 'node:test';
import assert from 'node:assert/strict';
import {generate} from '../src/universe.ts';
import {Director,eventNotes,SCENES} from '../src/director.ts';
const dna=generate(['Mémoire','Ressac','Cristal'],42);
function simulate(seconds,seed,style){
 const director=new Director(dna,seconds,seed),notes=[];
 for(let i=0;i<seconds*10;i++){
  const t=i/10;
  if(style==='dense'?i%2===0:style==='sparse'?i%43===0:false)notes.push({t,n:48+(Math.floor(i/2)%15),v:70});
  const ep=director.tick(t,notes);
  if(ep){assert.ok(ep.end<=seconds);for(const n of eventNotes(ep)){assert.ok(n.n>=21&&n.n<=108);assert.ok(n.v>0&&n.v<=110);assert.ok(n.delay+n.len<=(ep.end-ep.t)*1000);assert.ok(notes.some(g=>(g.n-n.n)%12===0));}}
 }
 return director.events;
}
test('short and long improvisations receive distinct bounded episodes and a return',()=>{
 for(const seconds of [60,180,360])for(const style of ['sparse','dense']){
  const events=simulate(seconds,17,style);
  assert.ok(events.length>=4);
  assert.equal(events.at(-1).kind,'retour');
  assert.ok(new Set(events.map(e=>e.kind)).size>=4);
  for(let i=1;i<events.length;i++){assert.notEqual(events[i].kind,events[i-1].kind);assert.ok(events[i].t>=events[i-1].end-.001);}
 }
});
test('same universe supports different crossings; seed and performance affect the sequence',()=>{
 const a=simulate(180,7,'sparse'),b=simulate(180,8,'dense');
 assert.notDeepEqual(a.map(e=>e.kind),b.map(e=>e.kind));
 assert.deepEqual(a,simulate(180,7,'sparse'));
 assert.equal(simulate(60,7,'silent').length,0);
});
test('eclipse is genuinely silent, responses are sparse',()=>{
 const d=new Director(dna,60,1);
 d.current={kind:'eclipse',t:3,end:9,cause:'test',phrase:[{t:0,n:60,v:80}],character:.5};
 assert.deepEqual(eventNotes(d.current),[]);assert.deepEqual(d.react(4,64,80),[]);
 d.current={...d.current,kind:'constellation'};
 d.lastResponse=3;
 assert.deepEqual(d.react(3.2,64,80),[]);
 assert.ok(d.react(5,64,80).length>0);assert.deepEqual(d.react(5.1,65,80),[]);
});
