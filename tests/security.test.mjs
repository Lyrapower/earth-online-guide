import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {EOText} from '../eo-text.js';
import {EOReads} from '../eo-reads.js';
import {ActionRegistry} from '../runtime/actions.js';
import {registerActions} from '../site-actions.js';
EOText.setLoader(async b=>JSON.parse(await readFile(new URL(`../data/${b}.json`,import.meta.url),'utf8')));
test('quote verification retains a forged one-character tail',async()=>{
 assert.equal((await EOReads.verifyQuote({book:'ddj',quote:'上善若水…龘'})).found,false);
 assert.equal((await EOReads.verifyQuote({book:'ddj',quote:'上善若水…水'})).found,true);
 // v2.1 changes this one expectation (see REVIEW_V2_1.md): a trailing ellipsis adds no
 // characters to check, and 上善若水 is in chapter 8, so the quotation is genuine.
 assert.equal((await EOReads.verifyQuote({book:'ddj',quote:'上善若水…'})).found,true);
});
test('direct exported actions cannot bypass schema validation',async()=>{
 for(const args of [null,{}, {book:'ddj',chapter:NaN},{book:'ddj',chapter:1.5},{book:'ddj',chapter:0},{book:'../secret',chapter:1}]) {
  await assert.rejects(()=>EOReads.getChapter(args));
 }
 for(const args of [{query:'x'.repeat(201)},{query:'道',max:-1},{query:'道',surprise:true}]) await assert.rejects(()=>EOReads.findPassages(args));
 const defs=[];registerActions({register:d=>defs.push(d)});
 globalThis.location={hash:'#/'};
 await assert.rejects(()=>defs.find(d=>d.name==='open_chapter').execute({book:'ddj',chapter:0}));
 assert.equal(location.hash,'#/');
});
function fixture(){
 const registry=new ActionRegistry(), calls=[];
 const ref=registry.register({base:'https://reader.test',network:'books'},{name:'navigate',description:'navigate',effect:'write',inputSchema:{type:'object',properties:{chapter:{type:'integer',minimum:1}},required:['chapter'],additionalProperties:false},execute:async args=>{calls.push(args.chapter);return {ok:true}}});
 return {registry,calls,plan:registry.prepare({kind:'action',action:ref,arguments:{chapter:8}})};
}
test('truthy string approval does not execute',async()=>{
 const {registry,calls,plan}=fixture();assert.equal(await registry.execute(plan,async()=> 'false','x'),null);assert.deepEqual(calls,[]);
});
test('confirmation mutation cannot change executed arguments or handler',async()=>{
 const {registry,calls,plan}=fixture();
 await registry.execute(plan,async()=>{plan[0].args.chapter=99;plan[0].entry.execute=async()=>{throw Error('shadow')};return true},'x');
 assert.deepEqual(calls,[8]);
});
test('forged executor and invalid plan are rejected before confirmation',async()=>{
 const {registry,plan}=fixture();
 await assert.rejects(()=>registry.execute([{...plan[0],entry:{...plan[0].entry}}],async()=>true,'x'),/Unregistered/);
 plan[0].args.chapter=0;await assert.rejects(()=>registry.execute(plan,async()=>true,'x'));
});
// v2.1 restores the claude.ai artifact path at Lyra's request (2026-12-03). It runs only
// inside a claude.ai artifact, where window.claude.use exists; on any other host, such as
// GitHub Pages, getSample() resolves to null and the page falls back to its local passages.
test('artifact model path: used only where window.claude.use exists, never elsewhere',async()=>{
 const {runInNewContext}=await import('node:vm');
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 const src=html.match(/^function getSample\(\) \{.*\}$/m)?.[0];
 assert.ok(src,'getSample present');
 const run=(window)=>runInNewContext(`let sampleP=null;${src};getSample()`,{window});
 assert.equal(await run({}),null);
 assert.equal(await run({claude:{}}),null);
 assert.equal(await run({claude:{use:async()=>{throw new Error('denied')}}}),null);
 const calls=[];
 assert.equal(await run({claude:{use:async(name)=>{calls.push(name);return 'S'}}}),'S');
 assert.deepEqual(calls,['sample']);
});
