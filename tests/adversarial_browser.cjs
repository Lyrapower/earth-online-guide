const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const BASE=process.argv[2];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 try {
 const context=await browser.newContext();
 const page=await context.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 // Prevent any live provider invocation: this test only exercises local tools/bridge.
 await context.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'||new URL(route.request().url()).hostname==='localhost'?route.continue():route.abort());
 await page.goto(BASE,{waitUntil:'load'});
 const key='TEST_SENTINEL_NO_REAL_KEY';const leaked=[];
 page.on('request',r=>{if((r.url()+JSON.stringify(r.headers())+(r.postData()||'')).includes(key)) leaked.push(r.url())});
 await page.evaluate(async key=>{
  const mod=await import('./runtime/byok.js');
  mod.upsertByokProfile({id:'security',name:'security',key,router:'https://provider.invalid/v1',model:'test'});
  if(document.cookie.includes(key)||document.cookie.includes('nsweb_byok_profiles_v1='))throw Error('key cookie created');
  await fetch('./links.json?cookie_probe=1');
 },key);
 assert.deepEqual(leaked,[]);console.log('PASS saved API key never mirrored into cookie or static requests');
 const bridge=await page.evaluate(async BASE=>{
  const protocol='nsdeploy-actions-v1';
  const url=new URL('bridge/action-bridge.html',BASE);url.hostname='localhost';
  const frame=document.createElement('iframe');frame.src=url.href;
  const port=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('bridge handshake timeout')),12000);
   const handle=e=>{
    if(e.source!==frame.contentWindow||e.origin!==url.origin||e.data?.protocol!==protocol||e.data.type!=='ready')return;
    window.removeEventListener('message',handle);clearTimeout(timer);
    const channel=new MessageChannel();frame.contentWindow.postMessage({protocol,type:'connect'},url.origin,[channel.port2]);resolve(channel.port1);
   };
   window.addEventListener('message',handle);document.body.append(frame);
  });
  let seq=0;
  const call=payload=>new Promise((resolve,reject)=>{
   const id=++seq,timer=setTimeout(()=>reject(Error('request timeout')),10000);
   port.onmessage=e=>{if(e.data.id===id){clearTimeout(timer);resolve(e.data)}};port.start();port.postMessage({id,...payload});
  });
  const catalog=await call({type:'catalog'});
  const read=await call({type:'execute',name:'get_chapter',args:{book:'ddj',chapter:8},requestId:'read1'});
  const replay=await call({type:'execute',name:'get_chapter',args:{book:'ddj',chapter:8},requestId:'read1'});
  const write=await call({type:'execute',name:'open_chapter',args:{book:'ddj',chapter:8},requestId:'write1'});
  const bad=await call({type:'execute',name:'get_chapter',args:{book:'ddj',chapter:0},requestId:'bad1'});
  const quote=await call({type:'execute',name:'verify_quote',args:{book:'ddj',quote:'上善若水…龘'},requestId:'quote1'});
  port.close();frame.remove();return {catalog,read,replay,write,bad,quote};
 },BASE);
 assert.equal(bridge.catalog.value.length,4);assert.ok(bridge.catalog.value.every(x=>x.effect==='read'));
 assert.ok(bridge.read.ok&&bridge.read.value.text_zh[0].startsWith('上善若水'));
 assert.equal(bridge.replay.ok,false);assert.equal(bridge.write.ok,false);assert.equal(bridge.bad.ok,false);
 assert.ok(bridge.quote.ok&&!bridge.quote.value.found);
 console.log('PASS foreign-origin bridge: 4 reads, real content, replay/write/malformed/forged-quote rejection');
 assert.deepEqual(errors,[]);console.log('PASS no browser page errors');
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
