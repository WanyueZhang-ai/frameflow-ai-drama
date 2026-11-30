import {MARKETS,STAGE_NAMES,createAdaptation,validateConfig,validateAdaptation,generationInput,commitAdaptation,importAdaptation,demoAdaptation,generateAdaptation,toProductionBrief,exportAdaptationText,episodeSRT,SAMPLE_SOURCE} from './adaptation.mjs';
import {browserRequest,endpointURL} from './browser-providers.mjs';

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const bullets=items=>`<ul class="adapt-bullets">${items.map(s=>`<li>${esc(s)}</li>`).join('')}</ul>`;
export class AdaptationPanel {
  constructor(options){Object.assign(this,options);this.tab='analysis';this.selected=1;this.busy=false;this.controller=null;}
  state(){const r=this.getRun();return r.adaptation??=createAdaptation();}
  blocked(){return this.busy||this.isWorkflowActive();}
  dirty(s=this.state()){return s.draft&&!same(s.draft,s.config);}
  button(action,label,{disabled=false,primary=false,number}={}){return `<button type="button" class="btn ${primary?'primary':''} sm" data-adapt="${action}" ${number?`data-number="${number}"`:''} ${disabled?'disabled':''}>${label}</button>`;}
  render(){
    const s=this.state(),c=s.draft||s.config,m=MARKETS.find(m=>m.id===c.marketId)||MARKETS[4],disabled=this.blocked(),saved=s.artifacts;
    return `<div class="adapt-workspace">
      <section class="adapt-hero"><div><div class="eyebrow">STORIES WITHOUT BORDERS</div><h2>让好故事，在另一种文化里发生。</h2><p>从中国短剧到东南亚与拉美。保留情绪与冲突，重建人物生活的世界。</p><div class="adapt-tags"><span>原作拆解</span><i>→</i><span>文化转写</span><i>→</i><span>分集创作</span><i>→</i><span>双语交付</span></div></div><div class="adapt-orbit" aria-hidden="true"><span>文</span><span>ก</span><strong>F</strong><span>Aa</span><span>ñ</span></div></section>
      <div class="adapt-mode"><span class="badge ${this.getSettings().mode==='demo'?'amber':'green'}">${this.getSettings().mode==='demo'?'规则模板演示':'语言模型生成'}</span><span>${this.getSettings().mode==='demo'?'演示使用原创《她的署名》模板；自定义原作需切换真实接口。':'剧本改编只需语言模型，无需配置视频和配音。'}</span><button data-action="settings">模型设置 ↗</button></div>
      <details class="adapt-config" ${!saved.analysis||this.dirty(s)?'open':''}><summary><span><strong>${esc(s.config.title||'新建改编任务')}</strong><small>${MARKETS.find(x=>x.id===s.config.marketId)?.name} · ${s.config.episodeCount} 集 × ${s.config.duration} 秒 · ${esc(s.config.depth)}</small></span><b>原作与改编设置</b></summary><div class="adapt-input-grid"><form id="adapt-form" class="panel adapt-source"><div class="panel-head"><div><span class="adapt-kicker">01 / SOURCE MATERIAL</span><h3>原作与改编要求</h3></div>${this.button('sample','载入原创示例',{disabled})}</div>
        <div class="form-field"><label for="adapt-title">原剧片名</label><input id="adapt-title" data-adapt-field="title" value="${esc(c.title)}" maxlength="80" placeholder="输入待改编作品名称" ${disabled?'disabled':''}></div>
        <div class="adapt-source-label"><label for="adapt-source">原剧本 / 分集梗概</label><label class="adapt-upload">导入 TXT / MD<input type="file" id="adapt-file" accept=".txt,.md,text/plain,text/markdown" ${disabled?'disabled':''}></label></div>
        <textarea id="adapt-source" data-adapt-field="source" maxlength="30000" placeholder="粘贴原作人物、场景、对白与剧情。完整描述关键反转与需要保留的内容。" ${disabled?'disabled':''}>${esc(c.source)}</textarea><div class="adapt-source-meta"><span>支持剧本、故事梗概或分集文本</span><span id="adapt-char-count">${c.source.length.toLocaleString()} / 30,000</span></div>
        <div class="form-field"><label for="adapt-preserve">必须保留</label><input id="adapt-preserve" data-adapt-field="preserve" maxlength="2000" value="${esc(c.preserve)}" ${disabled?'disabled':''}></div>
        <div class="form-field"><label for="adapt-instructions">补充要求 <span class="muted">/ 可选</span></label><textarea id="adapt-instructions" data-adapt-field="instructions" maxlength="2000" placeholder="如：减少豪门设定，保留女主事业线，使用都市职场背景。" ${disabled?'disabled':''}>${esc(c.instructions)}</textarea></div>
        <div class="adapt-save-row"><small id="adapt-draft-status">${this.dirty(s)?'草稿已自动保存；应用后将重置改编产物。':'任务已保存；可从下方开始原作拆解。'}</small><button class="btn" type="submit" ${disabled?'disabled':''}>应用改编任务</button></div>
      </form><section class="panel adapt-target"><span class="adapt-kicker">02 / TARGET WORLD</span><h3>故事要去哪里？</h3><p class="muted small">按国家建立设定，使用当地语言。</p>${['东南亚','拉美'].map(region=>`<p class="adapt-region">${region}</p><div class="adapt-markets">${MARKETS.filter(m=>m.region===region).map(x=>`<button type="button" data-adapt="market" data-market="${x.id}" aria-pressed="${c.marketId===x.id}" class="adapt-market ${c.marketId===x.id?'selected':''}" ${disabled?'disabled':''}><b>${x.id.toUpperCase()}</b><span>${x.name}<small>${x.language}</small></span>${c.marketId===x.id?'<i>✓</i>':''}</button>`).join('')}</div>`).join('')}
        <div class="adapt-market-note"><strong>${m.city} · ${m.language}</strong><p>${esc(m.notes)}</p><small>创作起点；可在设定中改写，非市场研究或法规结论。</small></div>
        <div class="form-grid"><div class="form-field"><label for="adapt-episodeCount">集数</label><input id="adapt-episodeCount" type="number" min="1" max="12" data-adapt-field="episodeCount" value="${c.episodeCount}" ${disabled?'disabled':''}></div><div class="form-field"><label for="adapt-duration">单集时长</label><select id="adapt-duration" data-adapt-field="duration" ${disabled?'disabled':''}>${[30,60,90].map(n=>`<option value="${n}" ${c.duration===n?'selected':''}>${n} 秒</option>`).join('')}</select></div></div>
        <div class="form-field"><label for="adapt-depth">改编强度</label><select id="adapt-depth" data-adapt-field="depth" ${disabled?'disabled':''}>${['轻度本地化','深度改编'].map(x=>`<option ${c.depth===x?'selected':''}>${x}</option>`).join('')}</select><small>轻度：保留结构，调整语境；深度：重建社会关系与冲突表达。</small></div>
      </section></div></details>
      <section class="adapt-deliverables"><div class="sectiontitle"><div><span class="adapt-kicker">03 / ADAPTATION ROOM</span><h2>改编工作室</h2></div><div class="adapt-tools"><label class="btn sm adapt-import">导入改编包<input type="file" id="adapt-package" accept=".json,application/json" ${disabled?'disabled':''}></label>${this.button('history',`版本记录 · ${s.history.length}`)}${this.button('export','导出改编包',{disabled:!saved.analysis})}</div></div>
      <div class="adapt-steps" role="tablist" aria-label="改编阶段">${['analysis','bible','outline','episode','review'].map((id,i)=>`<button role="tab" aria-selected="${this.tab===id}" data-adapt="tab" data-tab="${id}" class="${this.tab===id?'selected':''}"><span>${saved[id]||(id==='episode'&&Object.keys(s.episodes).length)||(id==='review'&&Object.keys(s.reviews).length)?'✓':String(i+1).padStart(2,'0')}</span>${STAGE_NAMES[id]}</button>`).join('')}</div>
      ${this.busy?`<div class="adapt-progress" role="status"><i class="spinner"></i><span>${esc(this.progress||'正在生成…')} · 已完成内容自动保留</span>${this.button('stop','停止生成')}</div>`:''}
      ${s.error?`<div class="alert" role="alert">${esc(s.error)}<br><small>已保留完成的阶段；检查后可重试当前阶段。</small></div>`:''}
      <div class="adapt-output" role="tabpanel">${this.output(s)}</div></section>
      <p class="footnote">改编包保存在当前项目与本机浏览器中。请导出备份；原作准确性、语言与文化细节需编辑复核。</p>
    </div>`;
  }
  stageAction(stage,label){return this.button(`generate-${stage}`,label,{disabled:this.blocked(),primary:true,number:this.selected});}
  output(s){
    const stage=this.tab,a=['episode','review'].includes(stage)?s[stage==='episode'?'episodes':'reviews'][this.selected]:s.artifacts[stage];
    const next={analysis:'bible',bible:'outline',outline:'episode',episode:'review'}[stage];
    const episodePicker=['episode','review'].includes(stage)?`<div class="adapt-episode-picker">${(s.artifacts.outline?.episodes||[]).map(e=>`<button data-adapt="select-episode" data-number="${e.number}" class="${this.selected===e.number?'selected':''}">第 ${e.number} 集 ${s.approvals[e.number]?'✓':s.episodes[e.number]?'·':''}</button>`).join('')}</div>`:'';
    const header=`<div class="adapt-output-head"><div><h3>${STAGE_NAMES[stage]}${['episode','review'].includes(stage)?` · 第 ${this.selected} 集`:''}</h3><p>${stage==='episode'?'目标语言对白 + 中文对照；场景动作使用中文。':stage==='review'?'模型审校后仍需人工确认，修改本集后审校会重置。':'逐阶段确认与编辑；上游修改会重置相关下游。'}</p></div><div class="adapt-tools">${a?this.button('edit','编辑内容',{disabled:this.blocked()}):''}${this.stageAction(stage,a?'重新生成':'开始生成')}</div></div>`;
    if(!a)return `${episodePicker}${header}<div class="adapt-empty"><span>文 → Aa</span><h3>${{analysis:'先读懂故事，再让它出发。',bible:'给人物一套新的生活语境。',outline:'每集有推进，每个结尾有期待。',episode:'让人物用自己的语言说话。',review:'从情节、语境与语言检查改编。'}[stage]}</h3><p>${{analysis:'保存原作与目标市场，提取人物动机、冲突和情节点。',bible:'完成原作拆解后，建立角色映射与文化替换方案。',outline:'完成本地化设定后，按集数生成钩子、剧情与悬念。',episode:'先完成分集大纲，再选择一集生成完整双语剧本。',review:'先生成本集剧本，再独立检查并记录修改建议。'}[stage]}</p></div>`;
    let body='';
    if(stage==='analysis')body=`<p class="adapt-logline">${esc(a.logline)}</p><div class="adapt-fact"><span>核心冲突</span><p>${esc(a.coreConflict)}</p></div><div class="adapt-two"><div><h4>人物与动机</h4>${a.characters.map(c=>`<div class="adapt-person"><strong>${esc(c.name)}</strong><p>${esc(c.motivation)}</p></div>`).join('')}</div><div><h4>关键情节点</h4>${bullets(a.beats)}<h4>待本地化 / 复核</h4>${bullets(a.culturalRisks)}</div></div>`;
    if(stage==='bible')body=`<p class="adapt-logline">${esc(a.title)}</p><p class="adapt-setting">${esc(a.setting)}</p><div class="adapt-characters">${a.characters.map(c=>`<article><small>${esc(c.sourceName)} →</small><h3>${esc(c.name)}</h3><p>${esc(c.description)}</p><span>${esc(c.voice)}</span></article>`).join('')}</div><div class="adapt-table-scroll"><table class="data-table"><thead><tr><th>原作元素</th><th>本地化表达</th><th>改编理由</th></tr></thead><tbody>${a.culturalChanges.map(c=>`<tr><td>${esc(c.source)}</td><td>${esc(c.localized)}</td><td>${esc(c.reason)}</td></tr>`).join('')}</tbody></table></div><h4>创作约束与复核项</h4>${bullets(a.guardrails)}`;
    if(stage==='outline')body=`<div class="adapt-outline-list">${a.episodes.map(e=>`<article><div class="adapt-episode-index">EP<br><b>${String(e.number).padStart(2,'0')}</b></div><div><h3>${esc(e.title)}</h3><p><span>开场钩子</span>${esc(e.hook)}</p><p>${esc(e.synopsis)}</p><p><span>集尾悬念</span>${esc(e.cliffhanger)}</p></div>${this.button('write-episode',s.episodes[e.number]?'查看剧本':'创作本集',{disabled:this.blocked(),number:e.number})}</article>`).join('')}</div>`;
    if(stage==='episode')body=`<p class="adapt-logline">${esc(a.title)}</p><p class="adapt-setting">${esc(a.logline)}</p><div class="adapt-bilingual-label"><span>目标语言对白</span><span>中文对照</span></div>${a.scenes.map((sc,i)=>`<section class="adapt-scene"><div><span>SCENE ${String(i+1).padStart(2,'0')}</span><h4>${esc(sc.location)}</h4><small>${sc.duration} 秒</small></div><p>${esc(sc.beat)}</p>${sc.dialogue.map(d=>`<div class="adapt-dialogue"><div lang="${MARKETS.find(m=>m.id===s.config.marketId).locale}"><strong>${esc(d.speaker)}</strong><p>${esc(d.text)}</p></div><p>${esc(d.translation)}</p></div>`).join('')}</section>`).join('')}<div class="adapt-export-row">${this.button('export-text','导出本集 TXT')}${this.button('export-srt','双语字幕 SRT')}</div><small class="muted">字幕按分场时长均分，为可编辑的初始时间线，需随成片校准。</small>`;
    if(stage==='review')body=`<div class="adapt-review-status"><span class="badge ${a.passed?'green':'amber'}">${a.passed?'结构审校通过':'需要修改'}</span><p>${esc(a.summary)}</p></div>${a.findings.map(f=>`<div class="adapt-finding ${f.severity}"><span>${{info:'提示',warning:'待复核',error:'需修正'}[f.severity]}</span><div><strong>${esc(f.issue)}</strong><p>${esc(f.suggestion)}</p></div></div>`).join('')||'<p class="muted">模型未报告问题；仍需人工阅读确认。</p>'}<div class="adapt-handoff"><div><h3>${s.approvals[this.selected]?'本集已人工确认':'确认后，进入视听制作'}</h3><p>保留本地化角色与目标语言对白，新建单集制作项目，接入现有分镜流程。</p></div>${s.approvals[this.selected]?this.button('handoff','创建本集制作项目',{disabled:this.blocked(),primary:true}):this.button('approve','已阅读并确认本集',{disabled:!a.passed||this.blocked(),primary:true})}</div>${!a.passed?`<div class="adapt-next">${this.button('revise','根据审校意见修订',{disabled:this.blocked(),primary:true})}</div>`:''}`;
    return `${episodePicker}${header}${s.continuityWarnings?.[this.selected]&&['episode','review'].includes(stage)?'<div class="info-strip">前集内容已更新，本集剧本保留；请重新审校跨集连续性后确认。</div>':''}${stage!=='review'?`<p class="adapt-summary">${esc(a.summary)}</p>`:''}${body}${next&&stage!=='outline'?`<div class="adapt-next">${this.button('next',`下一步：${STAGE_NAMES[next]} →`,{disabled:this.blocked(),primary:true})}</div>`:''}`;
  }
  input(e){
    const key=e.target.dataset.adaptField;if(!key)return;
    if(this.blocked())return;
    const s=this.state();s.draft??=structuredClone(s.config);s.draft[key]=['duration','episodeCount'].includes(key)?Number(e.target.value):e.target.value;
    this.save();const status=document.querySelector('#adapt-draft-status');if(status)status.textContent='草稿已自动保存；应用后将重置改编产物。';
    if(key==='source')document.querySelector('#adapt-char-count').textContent=`${e.target.value.length.toLocaleString()} / 30,000`;
  }
  async change(e){
    if(e.target.id==='adapt-package'){
      const file=e.target.files[0],run=this.getRun();if(!file||this.blocked())return true;
      try{if(file.size>2*1024*1024)throw new Error('改编包最大 2 MB');const imported=importAdaptation(JSON.parse(await file.text()));run.adaptation=imported;this.selected=1;this.tab='analysis';this.save();this.renderApp();this.toast('改编包已恢复；交接前请重新人工确认本集');}catch(error){this.toast(`无法导入：${error.message}`);}return true;
    }
    if(e.target.id!=='adapt-file')return false;
    const file=e.target.files[0];if(!file||this.blocked())return true;
    const s=this.state();
    try{if(file.size>150000||! /\.(txt|md)$/i.test(file.name))throw new Error('请选择 150 KB 以内的 TXT 或 Markdown 文本');
      const source=await file.text();if(source.length>30000)throw new Error('原剧本最多 30,000 字符，请按故事或批次拆分');
      s.draft??=structuredClone(s.config);s.draft.source=source;if(!s.draft.title)s.draft.title=file.name.replace(/\.[^.]+$/,'').slice(0,80);this.save();this.renderApp();
    }catch(error){this.toast(error.message);}return true;
  }
  apply(){
    if(this.blocked())return;
    try{const s=this.state(),config=validateConfig(s.draft||s.config);if(!same(config,s.config)){
      const history=[...Object.entries(s.artifacts).map(([stage,artifact])=>({stage,artifact,config:s.config,time:new Date().toISOString()})),...Object.entries(s.episodes).map(([episodeNumber,artifact])=>({stage:'episode',episodeNumber,artifact,config:s.config,time:new Date().toISOString()})),...s.history].slice(0,12),events=s.events;Object.assign(s,createAdaptation(),{config,history,events});
    }delete s.draft;delete s.error;this.selected=1;this.tab='analysis';this.save();this.renderApp();this.toast('改编任务已应用，可开始原作拆解');}catch(error){this.toast(error.message);}
  }
  async generate(stage){
    if(this.blocked())return;
    const s=this.state(),mode=this.getSettings().mode;
    try{
      if(this.dirty(s))throw new Error('请先点击「应用改编任务」，再生成内容');
      const input=generationInput(s,stage,this.selected),number=this.selected;
      if(mode!=='demo'&&stage!=='analysis'&&Object.entries(s.provenance||{}).some(([key,p])=>(Object.keys(input.artifacts).includes(key)||key===`episode-${number}`&&stage==='review')&&p.mode==='demo'))throw new Error('上游包含演示模板，请先在真实模式重新生成原作拆解');
      const env={...this.getBrowserConfig()};
      if(mode==='browser'){
        env.LLM_BASE_URL=endpointURL(env.LLM_BASE_URL);if(!env.LLM_MODEL||!env.LLM_API_KEY)throw new Error('请在模型设置中填写语言模型地址、模型名称与 Key');
      }
      this.busy=true;this.controller=new AbortController();const signal=this.controller.signal;
      this.progress=`正在生成${STAGE_NAMES[stage]}`;delete s.error;this.renderApp();
      let result;
      if(mode==='demo'){await new Promise((resolve,reject)=>{const timer=setTimeout(resolve,450);signal.addEventListener('abort',()=>{clearTimeout(timer);reject(new DOMException('已停止','AbortError'));},{once:true});});result=demoAdaptation(input);}
      else if(mode==='browser')result=await generateAdaptation(input,env,browserRequest,signal);
      else {
        const res=await fetch(`${this.getSettings().endpoint}/api/adapt`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),signal:AbortSignal.any([signal,AbortSignal.timeout(190000)])});
        const payload=await res.json().catch(()=>({}));if(!res.ok||!payload.artifact)throw new Error(payload.error||'改编服务不可用，请启动本地服务并配置 LLM');result=payload.artifact;
      }
      signal.throwIfAborted();commitAdaptation(s,stage,result,number,mode);this.tab=stage;this.toast(`${STAGE_NAMES[stage]}已保存`);
    }catch(error){if(error.name==='AbortError'){this.toast('生成已停止，完成的阶段已保留');}else {s.error=error.message;this.toast(error.message);}}
    finally{this.busy=false;this.controller=null;this.progress='';this.save();this.renderApp();}
  }
  click(e){
    const button=e.target.closest('[data-adapt]');if(!button)return false;
    if(button.disabled)return true;
    const action=button.dataset.adapt,s=this.state();
    if(action==='stop'){this.controller?.abort();return true;}
    if(action==='tab'){this.tab=button.dataset.tab;this.renderApp();return true;}
    if(action==='select-episode'){this.selected=Number(button.dataset.number);this.renderApp();return true;}
    if(action==='export'){this.download(`${s.config.title||'FrameFlow'}-改编包.json`,JSON.stringify({source:'FrameFlow',adaptation:s},null,2));return true;}
    if(action==='history'){this.showHistory();return true;}
    if(this.blocked()){this.toast('请先停止当前生成任务');return true;}
    if(action==='market'){s.draft??=structuredClone(s.config);s.draft.marketId=button.dataset.market;this.save();this.renderApp();}
    else if(action==='sample'){s.draft={...s.config,title:'她的署名',source:SAMPLE_SOURCE};this.save();this.renderApp();this.toast('示例已载入；点击应用改编任务后开始');}
    else if(action.startsWith('generate-'))this.generate(action.slice(9));
    else if(action==='next'){this.tab={analysis:'bible',bible:'outline',episode:'review'}[this.tab];this.renderApp();}
    else if(action==='revise'){this.tab='episode';this.renderApp();this.generate('episode');}
    else if(action==='write-episode'){this.selected=Number(button.dataset.number);this.tab='episode';this.renderApp();if(!s.episodes[this.selected])this.generate('episode');}
    else if(action==='edit')this.edit();
    else if(action==='export-text')this.download(`${s.config.title}-第${this.selected}集.txt`,exportAdaptationText(s,this.selected),'text/plain;charset=utf-8');
    else if(action==='export-srt')this.download(`${s.config.title}-第${this.selected}集.srt`,episodeSRT(s.episodes[this.selected]),'text/plain;charset=utf-8');
    else if(action==='approve'){if(!s.reviews[this.selected]?.passed)return true;s.approvals[this.selected]=new Date().toISOString();this.save();this.renderApp();}
    else if(action==='handoff'){try{this.onHandoff(toProductionBrief(s,this.selected));}catch(error){this.toast(error.message);}}
    return true;
  }
  edit(){
    const s=this.state(),stage=this.tab,number=this.selected,a=['episode','review'].includes(stage)?s[stage==='episode'?'episodes':'reviews'][number]:s.artifacts[stage];
    if(stage==='episode'){this.editEpisode(s,number,a);return;}
    this.openModal(`编辑${STAGE_NAMES[stage]}`,'保存会重置相关下游；剧本修改后需要重新审校与人工确认。',`<div class="form-field"><label for="adapt-json">结构化内容</label><textarea class="editor" id="adapt-json" spellcheck="false">${esc(JSON.stringify(a,null,2))}</textarea></div><p class="muted small">对白 text 为目标语言，translation 为中文对照。角色名保持与本地化设定一致。</p><div class="modal-actions"><button class="btn" data-action="close">取消</button><button class="btn primary" id="adapt-save-json">保存内容</button></div>`);
    document.querySelector('#adapt-save-json').onclick=()=>{if(this.blocked())return;try{const a=JSON.parse(document.querySelector('#adapt-json').value);validateAdaptation(stage,a,s.config,s.artifacts);commitAdaptation(s,stage,a,number,s.mode||'demo');this.save();document.querySelector('#modal').close();this.renderApp();this.toast('编辑已保存，相关下游已重置');}catch(error){this.toast(error.message);}};
  }
  editEpisode(s,number,original){
    this.openModal('编辑双语剧本','逐场修改动作和对白，保存后本集需要重新审校。',`<form id="adapt-episode-editor"><div class="form-field"><label for="adapt-episode-title">本集标题</label><input id="adapt-episode-title" value="${esc(original.title)}" required></div><div class="form-field"><label for="adapt-episode-logline">本集梗概</label><textarea id="adapt-episode-logline" required>${esc(original.logline)}</textarea></div>${original.scenes.map((scene,i)=>`<section class="adapt-editor-scene"><h3>第 ${i+1} 场</h3><div class="form-grid"><div class="form-field"><label for="adapt-location-${i}">场景 / 地点 / 时间</label><input id="adapt-location-${i}" value="${esc(scene.location)}" required></div><div class="form-field"><label for="adapt-seconds-${i}">时长（秒）</label><input id="adapt-seconds-${i}" type="number" step="0.1" min="0.1" max="90" value="${scene.duration}" required></div></div><div class="form-field"><label for="adapt-beat-${i}">场景动作</label><textarea id="adapt-beat-${i}" required>${esc(scene.beat)}</textarea></div>${scene.dialogue.map((d,j)=>`<div class="form-grid"><div class="form-field"><label for="adapt-dialogue-${i}-${j}">${esc(d.speaker)} · 目标语言对白</label><textarea id="adapt-dialogue-${i}-${j}" required>${esc(d.text)}</textarea></div><div class="form-field"><label for="adapt-translation-${i}-${j}">中文对照</label><textarea id="adapt-translation-${i}-${j}" required>${esc(d.translation)}</textarea></div></div>`).join('')}</section>`).join('')}<p class="muted small">所有场景时长之和应为 ${s.config.duration} 秒。角色映射在「本地化设定」阶段修改。</p><div class="modal-actions"><button class="btn" type="button" data-action="close">取消</button><button class="btn primary" type="submit">保存剧本</button></div></form>`);
    document.querySelector('#adapt-episode-editor').onsubmit=e=>{
      e.preventDefault();if(this.blocked())return;
      try{const a=structuredClone(original),value=id=>document.getElementById(id).value.trim();a.title=value('adapt-episode-title');a.logline=value('adapt-episode-logline');
        a.scenes.forEach((scene,i)=>{scene.location=value(`adapt-location-${i}`);scene.beat=value(`adapt-beat-${i}`);scene.duration=Number(value(`adapt-seconds-${i}`));scene.dialogue.forEach((d,j)=>{d.text=value(`adapt-dialogue-${i}-${j}`);d.translation=value(`adapt-translation-${i}-${j}`);});});
        commitAdaptation(s,'episode',a,number,s.mode||'demo');this.save();document.querySelector('#modal').close();this.renderApp();this.toast('剧本已保存，本集审校与人工确认已重置');
      }catch(error){this.toast(error.message);}
    };
  }
  showHistory(){const s=this.state();this.openModal('改编版本记录','保留最近 12 次被替换的产物，可展开查看原始内容。',`<div class="adapt-history">${s.history.map(h=>`<details><summary>${STAGE_NAMES[h.stage]}${['episode','review'].includes(h.stage)?` · 第 ${h.episodeNumber} 集`:''} · ${esc(new Date(h.time).toLocaleString('zh-CN'))}</summary><pre>${esc(JSON.stringify(h.artifact,null,2))}</pre></details>`).join('')||'<p class="muted">重新生成或编辑已有产物后，旧版本会保留在这里。</p>'}</div><div class="modal-actions"><button class="btn" data-action="close">关闭</button></div>`);}
}
