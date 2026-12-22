const names={images:'参考图',cases:'设计案例',sites:'收藏网站',principles:'已确认原则'};
const prompts=[
  ['B 端订单退款后台','从退款趋势追到具体订单','shadcn-dashboard','shadcn-tasks'],
  ['AI 对话生成中断','让用户能停止任务并继续','shadcn-playground','pixso.cn'],
  ['移动端会员权益领取','处理领取确认、等待和结果','mobile-list','mobile-result'],
];
const emptyText={
  images:'试试减少风格限制，或去画廊补充标注。',
  cases:'可在案例库中整理专题和项目灵感板。',
  sites:'这里仅检索已入库的收藏，试试标题、分类、域名或标签。',
  principles:'仅展示已确认且依据有效的知识卡。可从参考图提炼并核对原则。',
};
const destinations={images:'/gallery',cases:'/cases',sites:'/?collection=library',principles:'/knowledge'};
const panel=$('#package'), picked=new Map();
let response, group='', run=0, reviewRun=0, downloading=false, plan;
const source=image=>'/covers/'+encodeURIComponent(image.id)+'?key='+encodeURIComponent(image.key);
const picture=image=>`<img src="${html(source(image))}" alt="" loading="lazy">`;

function examples(refs) {
  $('#examples').innerHTML=prompts.map(([title,caption,first,second],index)=>{
    const pictures=[first,second].filter(id=>refs[id]?.key).map(id=>picture({id,key:refs[id].key})).join('');
    return `<button data-example="${index}"><span class="cover-pair">${pictures || '从文字开始'}</span>
      <strong>${title} <span>↗</span></strong><small>${caption}</small></button>`;
  }).join('');
}

function reason(row) {
  const {direct,related,missing}=row.match;
  const lines=[];
  if (direct.length) lines.push('直接命中 '+direct.map(hit=>hit.term+'（'+hit.field+'含“'+hit.value+'”）').join('、'));
  for (const hit of related) lines.push('关联「'+hit.term+'」 · '+hit.field+'含“'+hit.value+'”');
  if (missing.length) lines.push('未命中 '+missing.join('、'));
  const label=missing.length?'部分命中':related.length?'关联参考':'全部命中';
  return `<details class="why"><summary>${label} · ${html([...direct,...related].map(hit=>hit.term).join('、'))}</summary>
      ${lines.map(line=>`<p>${html(line)}</p>`).join('')}</details>`;
}

function resultCard(key,row) {
  const saved=storedRefs.has(row.id);
  const image=row.covers?.[0];
  const component=key==='images' && row.annotation==='suggested' && image?.id.startsWith('mobile-');
  const photo=image?`<span class="shot${component?' crop':''}">${picture(image)}</span>`:'';
  const focus=row.steps?.find(step=>step.number===row.focus_step);
  const stepNames=row.steps?.map(step=>step.number+' · '+step.title).join('，');
  const summary=[row.summary,stepNames,row.annotation?states[row.annotation]+(row.annotation==='unlabeled'?'':'标注'):''].filter(Boolean).join(' / ');
  return `<article class="${key}">
    <a class="target" target="_blank" rel="noopener" href="${html(row.href)}">
      ${photo}<strong>${html(row.title)} <span>↗</span></strong>
      ${focus?.question?`<p>${html(focus.question)}</p>`:''}
    </a>
    <div class="actions">
      <small>${html(summary || '查看本机资料')}</small>
      <button class="choose" data-id="${html(row.id)}" aria-label="${saved?'任务中已有':'选入参考包'} · ${html(row.title)}" aria-pressed="${picked.has(row.id)}" ${saved?'disabled':''}></button>
    </div>
    ${reason(row)}
  </article>`;
}

let suggested=[], alternatives=[], activePick=0;

function resetRecommendations() {
  const plan=response.recommendations;
  suggested=plan?[...plan.items]:[];
  alternatives=plan?[...plan.alternatives]:[];
  activePick=0;
  $('#rec-reset').hidden=true;
  $('#rec-content').hidden=false;
  $('#rec-toggle').setAttribute('aria-expanded','true');
  $('#rec-toggle').textContent='收起';
  $('#rec-list').replaceChildren();
  $('#rec-detail').replaceChildren();
}

function recommendedRow(item) {
  return response.groups[item.group].items.find(row=>row.id===item.id);
}

function replacement() {
  const item=suggested[activePick];
  return alternatives.findIndex(other=>other.group===item.group && !picked.has(other.id));
}

function updateRecommendations() {
  if (!response || $('#recommendations').hidden || !suggested.length) return;
  const remaining=suggested.filter(item=>!picked.has(item.id)).length;
  $('#rec-add').disabled=!remaining || picked.size+remaining>response.max_selected;
  $('#rec-add').textContent=!remaining?'已选整份清单':picked.size+remaining>response.max_selected?
    '超出上限，请单独选入':remaining===suggested.length?'选入整份清单':'补选其余 '+remaining+' 项';
  const chosen=picked.has(suggested[activePick].id);
  $('#rec-pick').setAttribute('aria-pressed',String(chosen));
  $('#rec-pick').textContent=chosen?'取消选入':'选入这项';
  $('#rec-swap').disabled=chosen || replacement()<0;
  $('#rec-swap').textContent=chosen?'取消选入后可换':replacement()<0?'暂无同类替换':'换一条';
  for (const button of document.querySelectorAll('#rec-list button')) {
    const selected=picked.has(suggested[Number(button.dataset.index)].id);
    button.querySelector('.rec-mark').textContent=selected?'已选':'';
  }
}

function renderRecommendations() {
  const section=$('#recommendations');
  section.hidden=Boolean(group || !response.recommendations || !Object.values(response.groups).some(bucket=>bucket.total));
  if (section.hidden) return;
  $('#rec-count').textContent=suggested.length+' 项';
  $('#rec-bottom').hidden=$('#rec-layout').hidden=!suggested.length;
  if (!suggested.length) {
    $('#rec-gaps').textContent=storedRefs.size?'没有足够匹配的新参考。已存入当前任务的条目不再推荐。':'暂无足够匹配的组合。可以减少条件，或从下方分组里手动选择。';
    $('#rec-list').replaceChildren();
    $('#rec-detail').replaceChildren();
    return;
  }
  const gaps=response.task.terms.filter(term=>!suggested.some(item=>item.direct.includes(term)));
  $('#rec-gaps').textContent=gaps.length?'清单中缺少直接依据 · '+gaps.join('、')+'。关联项请结合原文核对。':
    '清单合计覆盖全部 '+response.task.terms.length+' 个检索词。点击条目核对依据。';
  $('#rec-list').innerHTML=suggested.map((item,index)=>{
    const row=recommendedRow(item);
    return `<button data-index="${index}" aria-pressed="${index===activePick}" aria-controls="rec-detail">
      <span class="rec-number">${String(index+1).padStart(2,'0')}</span>
      <span class="rec-title"><small>${names[item.group]}</small><strong>${html(row.title)}</strong></span>
      <span class="rec-mark"></span><span aria-hidden="true">›</span></button>`;
  }).join('');
  const item=suggested[activePick], row=recommendedRow(item);
  const step=row.steps?.find(entry=>entry.number===row.focus_step);
  const stepImage=step && row.id.startsWith('builtin:') && response.groups.images.items.find(entry=>
    entry.match.related.some(hit=>hit.field==='案例 · '+row.title+' / '+step.title));
  const image=stepImage?.covers[0] || row.covers?.[0];
  const crop=(stepImage || row).annotation==='suggested' && image?.id.startsWith('mobile-');
  const caption=stepImage?'步骤参考图':item.group==='cases' && image?'案例封面':
    row.annotation==='unlabeled'?'待标注':row.annotation?states[row.annotation]+'标注':'';
  const supporting=step?.suggestion || (item.group==='principles'?row.summary:'');
  const evidence=[...row.match.direct,...row.match.related].map(hit=>
    `<li>${row.match.direct.includes(hit)?'直接':'关联'} · ${html(hit.term)}　${html(hit.field)}含“${html(hit.value)}”</li>`).join('');
  $('#rec-detail').innerHTML=`<div class="rec-focus">
    ${image?`<a class="shot${crop?' crop':''}" target="_blank" rel="noopener" href="${html(row.href)}" aria-label="打开 ${html(row.title)}">${picture(image)}</a>`:''}
    <div><small>${html(item.role)}${caption?' · '+caption:''}</small>
      <a target="_blank" rel="noopener" href="${html(row.href)}">${html(row.title)} ↗</a>
      <p>${html(item.inspect)}</p>
    </div></div>
    ${supporting?`<p class="rec-note">${html(supporting)}</p>`:''}
    <details class="rec-evidence"><summary>${item.direct.length?'直接命中 '+html(item.direct.join('、')):'仅有关联依据'}${item.related.length?' · 关联 '+html(item.related.join('、')):''}</summary>
      <ul>${evidence}</ul>${item.missing.length?`<p>未命中 ${html(item.missing.join('、'))}</p>`:''}
      ${item.related.length?'<p>关联词只提供查找线索，请核对原始画面或步骤。</p>':''}</details>
    <div class="rec-tools"><button id="rec-pick" class="button secondary"></button>
      <button id="rec-swap"></button></div>`;
  updateRecommendations();
}

function revealControl(control) {
  const bounds=control.getBoundingClientRect();
  const bottom=$('#tray').hidden?innerHeight:$('#tray').getBoundingClientRect().top;
  if (bounds.top<$('#groups').getBoundingClientRect().bottom || bounds.bottom>bottom) {
    control.scrollIntoView({block:'nearest'});
  }
}

$('#recommendations').onfocusin=event=>revealControl(event.target);

function focusPick(index) {
  activePick=index;
  renderRecommendations();
  $('#rec-list [aria-pressed=true]').focus({preventScroll:true});
}

$('#rec-list').onclick=event=>{
  const button=event.target.closest('button');
  if (button) focusPick(Number(button.dataset.index));
};
$('#rec-list').onkeydown=event=>{
  const delta={ArrowDown:1,ArrowUp:-1}[event.key];
  if (!delta) return;
  event.preventDefault();
  focusPick((activePick+delta+suggested.length)%suggested.length);
};
$('#rec-detail').onclick=event=>{
  const button=event.target.closest('button');
  if (!button) return;
  const item=suggested[activePick];
  if (button.id==='rec-pick') {
    togglePick(item.id);
    revealControl(button);
    return;
  }
  const index=replacement();
  if (index<0 || picked.has(item.id)) return;
  suggested[activePick]=alternatives.splice(index,1)[0];
  alternatives.push(item);
  $('#rec-reset').hidden=false;
  renderRecommendations();
  $('#rec-swap').focus({preventScroll:true});
};
$('#rec-toggle').onclick=()=>{
  const hidden=$('#rec-content').hidden=!$('#rec-content').hidden;
  $('#rec-toggle').textContent=hidden?'展开':'收起';
  $('#rec-toggle').setAttribute('aria-expanded',String(!hidden));
};
$('#rec-reset').onclick=()=>{
  resetRecommendations();
  focusPick(0);
};
$('#rec-add').onclick=()=>{
  for (const item of suggested) if (!picked.has(item.id)) picked.set(item.id,recommendedRow(item));
  updateTray();
  $('#review').focus({preventScroll:true});
  toast('已加入当前选择，可预览或存入任务');
};

function render() {
  const groups=response.groups;
  renderRecommendations();
  for (const button of $('#groups').children) {
    const key=button.dataset.group;
    button.setAttribute('aria-pressed',String(group===key));
    button.querySelector('small').textContent=key?groups[key].total:'';
  }
  const sections=group?[group]:Object.keys(names);
  $('#results').innerHTML=sections.map(key=>{
    const {items,total,required_any}=groups[key];
    const visible=group?items:items.slice(0,3);
    const scope=required_any?.length && !response.task.strict
      ? `<p class="site-scope">网站至少匹配一个具体词或其近义词 · ${html(required_any.join('、'))}</p>` : '';
    return `<section><div class="row"><h2>${names[key]} <small>${total}</small></h2>
      ${items.length>visible.length?`<button data-more="${key}">查看更多 →</button>`:''}
      ${group && items.length<total?`<small>按相关性展示前 ${items.length} 条，请补充条件缩小范围</small>`:''}</div>
      ${scope}${total?`<div class="grid">${visible.map(item=>resultCard(key,item)).join('')}</div>`:
      `<p class="no-match">${emptyText[key]} <a href="${destinations[key]}" target="_blank" rel="noopener">打开${names[key]} ↗</a></p>`}
    </section>`;
  }).join('');
}

function updateTray() {
  $('#tray').hidden=!picked.size;
  $('#picked').textContent='已选 '+picked.size+' 项';
  for (const button of document.querySelectorAll('.choose')) button.setAttribute('aria-pressed',String(picked.has(button.dataset.id)));
  updateRecommendations();
}

function updateNotice() {
  if (!response) return;
  const edited=$('#query').value.trim()!==response.task.query || $('#strict').checked!==response.task.strict;
  const total=Object.values(response.groups).reduce((sum,bucket)=>sum+bucket.total,0);
  $('#notice').textContent=edited?'条件已修改，当前结果和参考包仍对应上次检索。按回车重新查找。':
    total?`找到 ${total} 条参考。点标题查看原文，点 ＋ 选入参考包。`:'没有匹配的参考，试试减少条件或关闭严格匹配。';
}

function discard() {
  if (picked.size && !confirm('重新检索将清空当前选择，继续吗？')) {
    $('#query').value=response.task.query;
    $('#strict').checked=response.task.strict;
    updateNotice();
    return false;
  }
  picked.clear();
  updateTray();
  return true;
}

function reset() {
  if (!discard()) return;
  if (courseTask) {
    courseTask=null;
    $('#lesson-brief').hidden=true;
    const url=new URL(location.href);
    url.searchParams.delete('lesson');
    url.searchParams.delete('path');
    history.replaceState(null,'',url);
  }
  run++;
  response=null;
  $('#submit').disabled=false;
  $('#strict').checked=false;
  $('#notice').textContent='输入设计需求，自动整理参考图、案例、收藏网站和已确认原则。';
  $('#query').value='';
  $('#start').hidden=false;
  $('#restart').hidden=$('#output').hidden=$('#error').hidden=true;
  $('#query').focus();
}

async function lookup() {
  const query=$('#query').value.trim(), strict=$('#strict').checked;
  if (!query) return reset();
  if (!discard()) return;
  const current=++run;
  group='';
  response=null;
  $('#submit').disabled=true;
  $('#restart').hidden=false;
  $('#error').hidden=$('#start').hidden=$('#output').hidden=true;
  $('#notice').textContent='正在查找本机资料…';
  try {
    const data=await request('/api/tasks/search',{query,strict,omit:[...storedRefs]});
    if (current!==run) return;
    response=data;
    resetRecommendations();
    const {terms,excluded}=data.task;
    updateNotice();
    $('#terms').innerHTML=`<span>${html(query)}</span>`+
      terms.map(term=>`<b>${html(term)}</b>`).join('')+
      excluded.map(term=>`<b class="exclude">排除 ${html(term)}</b>`).join('');
    $('#output').hidden=false;
    render();
  } catch(error) {
    if (current!==run) return;
    $('#notice').textContent='请调整任务后再试。';
    $('#error').textContent=error.message;
    $('#error').hidden=false;
    $('#start').hidden=false;
  } finally {
    if (current===run) $('#submit').disabled=false;
  }
}

function changeGroup(key) {
  group=key;
  render();
  $('#groups [aria-pressed=true]').focus({preventScroll:true});
  $('#groups').scrollIntoView({block:'nearest'});
}

$('#groups').innerHTML=Object.entries({'':'概览',...names}).map(([key,title])=>
  `<button data-group="${key}">${title} <small></small></button>`).join('');
$('#groups').onclick=event=>{
  const button=event.target.closest('button');
  if (button) changeGroup(button.dataset.group);
};
$('#results').onclick=event=>{
  const button=event.target.closest('button');
  if (!button) return;
  if (button.dataset.more) return changeGroup(button.dataset.more);
  togglePick(button.dataset.id);
};

function togglePick(id) {
  if (storedRefs.has(id)) return;
  if (picked.has(id)) picked.delete(id);
  else {
    if (picked.size>=response.max_selected) return toast('每包最多选择 '+response.max_selected+' 条。');
    const row=Object.values(response.groups).flatMap(bucket=>bucket.items).find(item=>item.id===id);
    picked.set(id,row);
  }
  updateTray();
}
$('#lookup').onsubmit=event=>{event.preventDefault();lookup();};
$('#query').oninput=updateNotice;
$('#strict').onchange=()=>{if ($('#query').value.trim()) lookup();};
$('#restart').onclick=reset;
$('#examples').onclick=event=>{
  const button=event.target.closest('button');
  if (!button) return;
  $('#query').value=prompts[button.dataset.example][0];
  lookup();
};
$('#try').onclick=()=>{$('#query').value='简洁的 SaaS 官网，不要插画';lookup();};
$('#clear').onclick=()=>{picked.clear();updateTray();};
document.addEventListener('keydown',event=>{
  if (event.key==='/' && !event.isComposing && !event.ctrlKey && !event.metaKey && !event.altKey &&
      !$('dialog[open]') && !event.target.matches('input,textarea,select') && !$('#search-view').hidden) {
    event.preventDefault();
    $('#query').focus();
    $('#query').select();
  }
});

function clearPreview() {
  plan=null;
  $('#guide').hidden=true;
  $('#guide').open=false;
  $('#guide ol').replaceChildren();
  $('#raw pre').textContent=$('#coverage summary').textContent=$('#coverage tbody').textContent='';
  $('#raw').open=$('#coverage').open=false;
  $('#raw').hidden=$('#coverage').hidden=true;
  $('#download').disabled=true;
}

function problem(error) {
  clearPreview();
  $('#issue').textContent=error.message;
  $('#issue').hidden=false;
  $('#summary').textContent='未生成文件';
}

async function preview() {
  const current=++reviewRun;
  clearPreview();
  $('#issue').hidden=true;
  $('#summary').textContent='正在核对参考…';
  const rows=[...picked.values()];
  $('#urls').disabled=!rows.some(row=>row.id.startsWith('site:'));
  $('#pictures').disabled=!rows.some(row=>row.id.startsWith('image:'));
  for (const input of document.querySelectorAll('#privacy input:disabled')) input.checked=false;
  const pictures=$('#pictures').checked;
  $('#download').textContent=pictures?'下载 ZIP':'下载 JSON';
  $('#brief').textContent=activeProject?.title || response.task.query;
  $('#selection-list').innerHTML=rows.map((row,index)=>
    `<div><small>${index+1} · ${names[row.group || Object.keys(names).find(key=>response.groups[key].items.includes(row))]}</small>
    ${row.id.startsWith('image:')?picture(row.covers[0]):''}<span>${html(row.title)}</span>
    <button data-remove="${html(row.id)}" aria-label="移除 ${html(row.title)}">移除</button></div>`).join('');
  const scope=activeProject?{project:activeProject.id,revision:activeProject.revision,notes:$('#include-notes').checked}:
    {query:response.task.query,strict:response.task.strict};
  const body={...scope,urls:$('#urls').checked,pictures,selection:rows.map(({id,stamp})=>({id,stamp}))};
  try {
    const result=await request('/api/tasks/preview',body);
    if (current!==reviewRun || !panel.open) return;
    const refs=result.manifest.references;
    if (result.manifest.reading_guide) {
      $('#guide ol').innerHTML=result.manifest.reading_guide.map(item=>
        `<li><strong>${html(item.role)}</strong> · ${html(item.inspect)}</li>`).join('');
      $('#guide').hidden=false;
    }
    const missing=result.manifest.coverage.filter(item=>!item.direct.length).map(item=>item.term);
    $('#coverage summary').textContent=(missing.length?'缺少直接命中的参考 · '+missing.join('、'):'所选参考已覆盖每个检索词')+' · 逐词核对';
    $('#coverage tbody').innerHTML=result.manifest.coverage.map(({term,direct,related})=>
      `<tr><th scope="row">${html(term)}</th><td>${direct.join('、') || '—'}</td><td>${related.join('、') || '—'}</td></tr>`).join('');
    $('#coverage').hidden=false;
    plan={...body,digest:result.digest};
    $('#raw pre').textContent=JSON.stringify(result.manifest,null,2);
    $('#raw').hidden=false;
    $('#raw').open=body.urls || Boolean(body.notes);
    $('#summary').textContent=`${refs.length} 条参考 · ${refs.filter(ref=>ref.file).length} 张原图 · ${refs.filter(ref=>ref.url).length} 个网址`;
    $('#download').disabled=false;
  } catch(error) {
    if (current===reviewRun) problem(error);
  }
}

$('#review').onclick=()=>{
  $('#notes-option').hidden=!activeProject;
  $('#urls').checked=$('#pictures').checked=$('#include-notes').checked=false;
  panel.showModal();
  panel.scrollTop=0;
  preview();
};
$('#privacy').onchange=preview;
$('#refresh').onclick=preview;
$('#selection-list').onclick=event=>{
  const button=event.target.closest('button');
  if (!button) return;
  picked.delete(button.dataset.remove);
  if (!activeProject) updateTray();
  if (!picked.size) panel.close();
  else preview();
};
$('#close').onclick=()=>panel.close();
panel.oncancel=event=>{if (downloading) event.preventDefault();};
panel.onclose=()=>{reviewRun++;clearPreview();if(activeProject) picked.clear();};
$('#download').onclick=async()=>{
  if (!plan || downloading) return;
  downloading=true;
  panel.inert=true;
  $('#summary').textContent='正在复核并生成文件…';
  try {
    const blob=await request('/api/tasks/download',plan,true);
    const link=document.createElement('a');
    link.href=URL.createObjectURL(blob);
    link.download=plan.pictures?'raindesign-task.zip':'raindesign-task.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    panel.close();
    toast('已生成参考包，请查看本机下载。');
  } catch(error) {
    problem(error);
  } finally {
    downloading=false;
    panel.inert=false;
  }
};

async function init() {
  const session=await request('/api/session');
  token=session.token;
  if (courseTask) {
    $('#lesson-brief a').href=courseTask.href;
    $('#lesson-brief a').textContent='← 回到练习 '+String(courseTask.id).padStart(2,'0');
    $('#lesson-brief span').textContent=courseTask.focus;
    $('#lesson-brief').hidden=false;
  }
  if (location.pathname==='/projects') return openWorkspace();
  $('#search-view').hidden=false;
  if (!session.capabilities.includes('task-projects')) {
    $('#work-link').hidden=$('#save-search').hidden=$('#save-picks').hidden=true;
  }
  $('#submit').disabled=false;
  const catalog=await request('/api/studies');
  examples(catalog.references);
  if (courseTask && !new URLSearchParams(location.search).has('project')) {
    $('#query').value=courseTask.query;
    await lookup();
  } else if (new URLSearchParams(location.search).has('example')) {
    const example=prompts[Number(new URLSearchParams(location.search).get('example'))];
    if (example) {
      $('#query').value=example[0];
      await lookup();
    }
  } else await resumeSearch();
}
init().catch(error=>{
  $('#error').hidden=false;
  $('#error').textContent=error.message+' 请刷新本机页面。';
});
