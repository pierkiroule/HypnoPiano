import test from 'node:test';
import assert from 'node:assert/strict';
import {WORDS,generate,dramaturgy,narrate} from '../src/universe.ts';
test('220 combinations: bounded and deterministic DNA',()=>{
 let count=0;
 for(let a=0;a<12;a++)for(let b=a+1;b<12;b++)for(let c=b+1;c<12;c++){
  const tags=[WORDS[a],WORDS[b],WORDS[c]],dna=generate(tags,12345);
  assert.deepEqual(dna,generate(tags,12345));assert.deepEqual(dna.tags,tags);
  assert.equal(dna.layers.length,2);assert.equal(dna.colors.length,3);
  assert.equal(dna.morph.length,3);assert.ok(dna.space>=0&&dna.space<=127);
  for(const l of dna.layers){assert.ok(l.delay>=70&&l.delay<=1000);assert.ok(l.amount>=.25&&l.amount<=.9);assert.ok(l.pan>=0&&l.pan<=127);}
  count++;
 }
 assert.equal(count,220);
});
test('dramaturgy stays bounded and ends at zero',()=>{for(let i=0;i<=100;i++){const x=dramaturgy(i/100,.4);assert.ok(x>=0&&x<=1);}assert.equal(dramaturgy(1,.4),0);});
test('narration distinguishes silence and actual gestures',()=>{
 const dna=generate(['Brume','Cristal','Mémoire'],42);
 const empty=narrate(dna,[],60);assert.ok(empty.paragraphs[0].includes('Aucune note'));
 const notes=[{t:0,n:40,v:60},{t:2,n:76,v:80},{t:20,n:40,v:65}];
 const story=narrate(dna,notes,60);assert.deepEqual(story,narrate(dna,notes,60));assert.ok(story.paragraphs.length>=3);assert.notEqual(story.title,empty.title);
});
