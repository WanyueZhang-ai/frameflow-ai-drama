import test from 'node:test';
import assert from 'node:assert/strict';
import {MARKETS,SAMPLE_SOURCE,createAdaptation,validateConfig,validateAdaptation,generationInput,commitAdaptation,importAdaptation,demoAdaptation,generateAdaptation,toProductionBrief,exportAdaptationText,episodeSRT} from '../dist/lib/adaptation.mjs';
import {createRun,Engine} from '../dist/lib/engine.mjs';
import {demoTools} from '../dist/lib/demo.mjs';
import {restartWithMemory,syncScriptMemory} from '../dist/lib/memory.mjs';
import {validateLanguageConfig,validateBrowserConfig,publicConfig} from '../dist/lib/browser-providers.mjs';
import {generateLLM} from '../dist/lib/model.mjs';

const fixture=(marketId='mx')=>{const s=createAdaptation();Object.assign(s.config,{title:'她的署名',source:SAMPLE_SOURCE,marketId});return s;};
function generate(s,stage,number=1){const a=demoAdaptation(generationInput(s,stage,number));commitAdaptation(s,stage,a,number);return a;}
function completed(marketId='mx'){const s=fixture(marketId);for(const stage of ['analysis','bible','outline','episode','review'])generate(s,stage);return s;}

test('seven country pipelines produce referenced bilingual scripts and exact episode durations',()=>{
  for(const market of MARKETS){
    const s=completed(market.id),episode=s.episodes[1];
    assert.equal(s.artifacts.outline.episodes.length,3);
    assert.equal(episode.scenes.reduce((n,s)=>n+s.duration,0),60);
    assert.ok(episode.characters.every(c=>s.artifacts.bible.characters.some(b=>b.name===c.name)));
    assert.ok(episode.scenes.every(s=>s.dialogue.every(d=>d.translation&&d.text)));
    assert.ok(!JSON.stringify(episode).includes('林雨'));
  }
  assert.match(completed('br').episodes[1].scenes[0].dialogue[0].text,/desenho/);
});
test('configuration bounds and dependency ordering reject incomplete or oversized requests',()=>{
  const s=fixture();assert.throws(()=>generationInput(s,'bible'),/原作拆解/);
  for(const patch of [{marketId:'unknown'},{episodeCount:13},{episodeCount:1.5},{duration:120},{source:'x'.repeat(30001)},{preserve:'x'.repeat(2001)}])assert.throws(()=>validateConfig({...s.config,...patch}));
  assert.throws(()=>generationInput(s,'not-a-stage'));
  generate(s,'analysis');generate(s,'bible');generate(s,'outline');assert.throws(()=>generationInput(s,'episode',4),/集数/);
});
test('editing an episode preserves later scripts but requires renewed continuity reviews and approvals',()=>{
  const s=completed();generate(s,'episode',2);generate(s,'review',2);s.approvals={1:'yes',2:'yes'};
  const revised=structuredClone(s.episodes[1]);revised.scenes[0].dialogue[0].text='Nueva línea.';commitAdaptation(s,'episode',revised,1);
  assert.ok(s.episodes[2]);assert.ok(!s.reviews[2]);assert.ok(!s.approvals[2]);assert.ok(s.continuityWarnings[2]);assert.ok(!s.reviews[1]);assert.ok(!s.approvals[1]);
  assert.equal(s.history[0].artifact.scenes[0].dialogue[0].text,'Este diseño es mío.');
  assert.ok(s.artifacts.analysis&&s.artifacts.bible&&s.artifacts.outline);
});
test('backup imports validate all dependencies, retain native text and require renewed human approval',()=>{
  const s=completed();s.approvals[1]='yes';const imported=importAdaptation(JSON.parse(JSON.stringify({adaptation:s})));
  assert.equal(imported.episodes[1].scenes[0].dialogue[0].text,'Este diseño es mío.');assert.deepEqual(imported.approvals,{});assert.equal(imported.provenance.analysis.mode,'demo');
  const invalid=structuredClone(s);delete invalid.artifacts.bible;assert.throws(()=>importAdaptation(invalid),/本地化设定/);
  assert.throws(()=>importAdaptation({...s,schemaVersion:5}));
});
test('upstream edits clear all affected descendants and retain bounded, attributed versions',()=>{
  const s=completed();s.approvals[1]='yes';const bible=structuredClone(s.artifacts.bible);bible.setting='新的职业环境';
  commitAdaptation(s,'bible',bible,1,'browser');
  assert.ok(s.artifacts.analysis);assert.ok(!s.artifacts.outline);assert.deepEqual(s.episodes,{});assert.deepEqual(s.reviews,{});assert.deepEqual(s.approvals,{});
  assert.equal(s.provenance.bible.mode,'browser');assert.ok(!s.provenance['episode-1']);
  for(let i=0;i<15;i++)commitAdaptation(s,'bible',bible,1,'browser');assert.equal(s.history.length,12);
});
test('script validation rejects hallucinated character references, timing drift and missing translations',()=>{
  const s=completed(),original=s.episodes[1];
  for(const mutate of [a=>a.scenes[0].dialogue[0].speaker='unknown',a=>a.scenes[0].duration=10,a=>delete a.scenes[0].dialogue[0].translation,a=>a.characters[0].name='unknown']){
    const a=structuredClone(original);mutate(a);assert.throws(()=>validateAdaptation('episode',a,s.config,s.artifacts));
  }
  assert.throws(()=>validateAdaptation('review',{summary:'bad',passed:true,findings:[{severity:'error',issue:'错误',suggestion:'修改'}]},s.config),/严重/);
  const bible=structuredClone(s.artifacts.bible);bible.characters[0].sourceName='unknown';assert.throws(()=>validateAdaptation('bible',bible,s.config,s.artifacts));
});
test('LLM-only config works without media credentials, while complete production still validates them',()=>{
  const config={LLM_BASE_URL:'https://language.example/v1',LLM_MODEL:'test-model',LLM_API_KEY:'secret-for-test'};
  assert.equal(validateLanguageConfig(config).LLM_MODEL,'test-model');assert.throws(()=>validateBrowserConfig(config));
  assert.ok(!JSON.stringify(publicConfig(config)).includes('secret-for-test'));
  assert.throws(()=>validateLanguageConfig({...config,LLM_BASE_URL:'https://user:pass@example.com'}));
});
test('model requests include source, country, constraints and prior episode continuity, with one schema repair',async()=>{
  const s=completed('br');generate(s,'episode',2);const input=generationInput(s,'episode',3),env={LLM_BASE_URL:'https://language.example/v1',LLM_MODEL:'test-model',LLM_API_KEY:'secret-for-test'};
  let calls=0;
  const a=await generateAdaptation(input,env,async(url,init)=>{
    assert.equal(url,'https://language.example/v1/chat/completions');assert.equal(init.headers.Authorization,'Bearer secret-for-test');assert.ok(!init.body.includes('secret-for-test'));
    const req=JSON.parse(init.body),payload=JSON.parse(req.messages[1].content);assert.equal(payload.market.locale,'pt-BR');assert.equal(payload.config.source,SAMPLE_SOURCE);assert.equal(payload.continuity.length,2);assert.match(req.messages[0].content,/葡萄牙语/);
    if(calls++)assert.match(req.messages[0].content,/修复上次输出错误/);
    return {choices:[{message:{content:calls===1?'{}':JSON.stringify(demoAdaptation(input))}}]};
  },new AbortController().signal);
  assert.equal(calls,2);assert.ok(a.title.includes('第 3 集'));
  await assert.rejects(generateAdaptation(input,env,async()=>({choices:[{message:{content:'{}'}}]})),/校验失败/);
  const controller=new AbortController();controller.abort();let requested=false;
  await assert.rejects(generateAdaptation(input,env,async()=>{requested=true;},controller.signal));assert.equal(requested,false);
});
test('episode revision carries the prior draft and failed review into the model request',async()=>{
  const s=completed();commitAdaptation(s,'review',{summary:'需要修改',passed:false,findings:[{severity:'error',issue:'证据被删除后又无解释出现',suggestion:'补充备份来源'}]},1);
  const input=generationInput(s,'episode',1);assert.equal(input.revisionNotes.length,1);assert.equal(input.previousDraft.title,s.episodes[1].title);
  await generateAdaptation(input,{LLM_API_KEY:'fixture',LLM_MODEL:'fixture'},async(url,init)=>{
    const payload=JSON.parse(JSON.parse(init.body).messages[1].content);assert.equal(payload.revisionNotes[0].suggestion,'补充备份来源');assert.ok(payload.previousDraft.scenes.length);
    return {choices:[{message:{content:JSON.stringify(s.episodes[1])}}]};
  });
});
test('handoff requires review and human approval, then keeps native dialogue through production and rerun',async()=>{
  const s=completed();assert.throws(()=>toProductionBrief(s,1),/人工确认/);s.approvals[1]=new Date().toISOString();
  const {adaptedScript,...brief}=toProductionBrief(s,1),r=createRun(brief);r.artifacts.plan={summary:'已交接',tasks:['审稿','分镜']};r.artifacts.script=adaptedScript;
  for(const id of ['plan','script'])r.nodes[id]={status:'completed',attempts:0};syncScriptMemory(r,adaptedScript);
  const result=await new Engine(r,demoTools({delay:0})).start();assert.equal(result.status,'awaiting_review');assert.equal(result.artifacts.storyboard.shots[0].narration,'Este diseño es mío.');
  r.adaptation=s;const next=restartWithMemory(r,createRun(brief));assert.equal(next.nodes.script.status,'completed');assert.equal(next.artifacts.script.title,adaptedScript.title);assert.equal(next.adaptation.config.source,SAMPLE_SOURCE);
  // Production prompts must not translate native narration back to Chinese.
  let prompt='';await generateLLM('review',{run:r,signal:new AbortController().signal,log:()=>{}},{LLM_API_KEY:'test',LLM_MODEL:'test'},async(url,init)=>{prompt=JSON.parse(init.body).messages[0].content;return {choices:[{message:{content:JSON.stringify({passed:true,findings:[],summary:'ok'})}}]};});assert.match(prompt,/西班牙语/);assert.match(prompt,/narration/);
});
test('TXT and SRT exports retain bilingual content and a complete episode timeline',()=>{
  const s=completed(),script=exportAdaptationText(s,1),subtitles=episodeSRT(s.episodes[1]);assert.match(script,/Lucía/);assert.match(script,/中文对照/);assert.match(script,/规则模板演示/);
  assert.match(subtitles,/00:00:00,000 --> 00:00:20,000/);assert.match(subtitles,/00:00:40,000 --> 00:01:00,000/);assert.match(subtitles,/这件设计是我的/);
  const e=structuredClone(s.episodes[1]);e.scenes[0].dialogue.push({...e.scenes[0].dialogue[0]});assert.match(episodeSRT(e),/00:00:10,000 --> 00:00:20,000/);
  assert.ok(!episodeSRT(e,false).includes('这件设计是我的'));
});
test('custom-source demos identify semantic placeholders instead of claiming actual adaptation',()=>{
  const s=fixture();s.config.source='自定义宫廷故事';const a=generate(s,'analysis');assert.match(a.coreConflict,/待模型/);assert.match(a.characters[0].name,/待确认/);assert.match(a.summary,/非 AI/);
});
