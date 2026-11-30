// Optional UI smoke. Uses a separately installed Playwright; no runtime dependency.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {demoAdaptation} from '../dist/lib/adaptation.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
const base=process.env.FRAMEFLOW_URL||'http://127.0.0.1:8787';
const output=process.env.SMOKE_OUTPUT||'/tmp/frameflow-adaptation-smoke';await mkdir(output,{recursive:true});
try{
  const context=await browser.newContext({viewport:{width:1512,height:1080},acceptDownloads:true});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`${base}/studio.html?mode=demo#adaptation`);
  await page.getByRole('heading',{name:'出海改编',exact:true}).waitFor();
  await page.getByRole('button',{name:'载入原创示例'}).click();
  await page.getByRole('button',{name:'应用改编任务'}).click();
  for(const [stage,next] of [['原作拆解','本地化设定'],['本地化设定','分集大纲'],['分集大纲',null]]){
    await page.getByRole('button',{name:'开始生成',exact:true}).click();
    await page.locator('.adapt-summary').waitFor();
    assert.ok((await page.locator('.adapt-output').innerText()).includes('规则模板演示'));
    if(next)await page.getByRole('button',{name:`下一步：${next} →`}).click();
  }
  await page.locator('[data-adapt="write-episode"][data-number="1"]').click();
  await page.locator('.adapt-scene').first().waitFor();
  assert.ok((await page.locator('.adapt-dialogue').first().innerText()).includes('Este diseño es mío.'));
  await page.screenshot({path:`${output}/bilingual-desktop.png`,fullPage:true});
  const downloadPromise=page.waitForEvent('download');await page.getByRole('button',{name:'双语字幕 SRT'}).click();const download=await downloadPromise;assert.ok(download.suggestedFilename().endsWith('.srt'));await download.saveAs(`${output}/episode-1.srt`);
  // Editor changes must clear review/approval, while preserving the other episode.
  await page.getByRole('button',{name:'下一步：改编审校 →'}).click();await page.getByRole('button',{name:'开始生成',exact:true}).click();await page.getByRole('button',{name:'已阅读并确认本集'}).click();
  await page.getByRole('tab',{name:/双语剧本/}).click();await page.getByRole('button',{name:'编辑内容',exact:true}).click();
  await page.locator('#adapt-dialogue-0-0').fill('Este diseño me pertenece.');await page.getByRole('button',{name:'保存剧本',exact:true}).click();
  await page.getByRole('tab',{name:/改编审校/}).click();assert.equal(await page.getByRole('button',{name:'创建本集制作项目'}).count(),0);
  await page.getByRole('button',{name:'开始生成',exact:true}).click();await page.getByRole('button',{name:'已阅读并确认本集'}).click();
  const packagePromise=page.waitForEvent('download');await page.getByRole('button',{name:'导出改编包',exact:true}).click();const backup=await packagePromise;await backup.saveAs(`${output}/adaptation.json`);
  await page.locator('#adapt-package').setInputFiles(`${output}/adaptation.json`);await page.getByText('改编包已恢复；交接前请重新人工确认本集',{exact:true}).waitFor();
  await page.getByRole('tab',{name:/改编审校/}).click();await page.getByRole('button',{name:'已阅读并确认本集'}).click();await page.getByRole('button',{name:'创建本集制作项目'}).click();
  await page.getByRole('heading',{name:'第 1 集 · 被夺走的署名',exact:true}).waitFor();assert.ok((await page.locator('#view-content').innerText()).includes('Este diseño me pertenece.'));
  await page.locator('[data-project]').filter({hasText:'雨夜便利店'}).first().click();await page.getByRole('button',{name:'出海改编',exact:true}).click();
  await page.reload();await page.locator('#adapt-source').waitFor({state:'attached'});assert.ok((await page.locator('#adapt-source').inputValue()).includes('沈念'));
  // Narrow-screen layout should remain within the viewport.
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:`${output}/mobile.png`,fullPage:true});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
  await page.setViewportSize({width:1512,height:1080});
  // Configure only a language service. Network traffic is stubbed; no paid calls.
  await page.locator('.adapt-mode [data-action="settings"]').click();await page.locator('#mode').selectOption('browser');await page.locator('#LLM_BASE_URL').fill('https://language.example/v1');await page.locator('#LLM_MODEL').fill('protocol-test');await page.locator('#LLM_API_KEY').fill('protocol-only-secret');await page.getByRole('button',{name:'应用配置',exact:true}).click();
  assert.equal(await page.locator('#settings-form').isVisible(),false);
  await page.getByRole('tab',{name:/原作拆解/}).click();let requests=0;
  await page.route('https://language.example/v1/chat/completions',async route=>{
    const request=route.request(),payload=request.postDataJSON(),input=JSON.parse(payload.messages[1].content);
    assert.equal(request.headers().authorization,'Bearer protocol-only-secret');assert.ok(!request.postData().includes('protocol-only-secret'));
    input.stage=['analysis','bible','outline','episode','review'][Object.keys(input.artifacts).length];requests++;
    await route.fulfill({json:{choices:[{message:{content:JSON.stringify({...demoAdaptation(input),summary:'协议测试产物'})}}]}});
  });
  await page.getByRole('button',{name:'重新生成',exact:true}).click();await page.getByText('协议测试产物',{exact:true}).waitFor();assert.equal(requests,1);
  assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes('protocol-only-secret')),false);
  await page.getByRole('button',{name:'下一步：本地化设定 →'}).click();await page.getByRole('button',{name:'开始生成',exact:true}).click();await page.getByText('协议测试产物',{exact:true}).waitFor();assert.equal(requests,2);
  await page.screenshot({path:`${output}/localization-desktop.png`,fullPage:true});assert.deepEqual(errors,[]);
  console.log('Browser smoke passed: five-stage workflow, bilingual editing/export, backup import, approval, handoff, refresh, mobile, LLM-only config and secret isolation.');
  console.log(`Screenshots: ${output}`);
}finally{await browser.close();}
