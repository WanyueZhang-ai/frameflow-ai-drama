// Local protocol fixture, isolated from any paid language provider.
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {createAdaptation,SAMPLE_SOURCE,generationInput,demoAdaptation} from '../dist/lib/adaptation.mjs';
const state=createAdaptation();Object.assign(state.config,{title:'她的署名',source:SAMPLE_SOURCE});
const fixture=demoAdaptation(generationInput(state,'analysis'));let calls=0;
const provider=http.createServer(async(req,res)=>{let body='';for await(const chunk of req)body+=chunk;assert.equal(req.headers.authorization,'Bearer fixture-only');assert.ok(!body.includes('fixture-only'));calls++;res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(fixture)}}]}));});
await new Promise(resolve=>provider.listen(0,'127.0.0.1',resolve));
const port=Number(process.env.SMOKE_PORT||8799),base=`http://127.0.0.1:${port}`;
const server=spawn(process.execPath,['server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',LLM_BASE_URL:`http://127.0.0.1:${provider.address().port}`,LLM_MODEL:'fixture',LLM_API_KEY:'fixture-only',TTS_MODEL:'',TTS_API_KEY:'',VIDEO_API_URL:''},stdio:'pipe'});
try{
  let ready=false;for(let i=0;i<60;i++){try{ready=(await fetch(`${base}/api/health`)).ok;}catch{}if(ready)break;await delay(100);}assert.ok(ready,'local server did not start');
  const health=await(await fetch(`${base}/api/health`)).json();assert.equal(health.llm,true);assert.equal(health.tts,false);assert.equal(health.video,false);
  const request=await fetch(`${base}/api/adapt`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(generationInput(state,'analysis'))});assert.equal(request.status,200);assert.equal((await request.json()).artifact.coreConflict,fixture.coreConflict);assert.equal(calls,1);
  const invalid=await fetch(`${base}/api/adapt`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...generationInput(state,'analysis'),stage:'bible'})});assert.equal(invalid.status,400);assert.equal(calls,1);
  const denied=await fetch(`${base}/api/adapt`,{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://untrusted.example'},body:'{}'});assert.equal(denied.status,403);
  for(const file of ['/adaptation.css','/lib/adaptation.mjs','/lib/adaptation-ui.mjs'])assert.equal((await fetch(base+file)).status,200);
  console.log('Adaptation HTTP smoke passed: LLM-only server, real request protocol with local fixture, validation, CORS guard and static modules.');
}finally{server.kill('SIGTERM');provider.closeAllConnections();await new Promise(resolve=>provider.close(resolve));}
