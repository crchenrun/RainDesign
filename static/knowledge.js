const sheet=$('#sheet'), editor=$('#editor');
const statuses={'':'全部',candidate:'候选',confirmed:'已确认',review:'待复核'};
const sections={principle:'设计原则',interaction:'交互细节',mistakes:'常见错误',verification:'待验证问题'};
const templates=[
  ['builtin:dashboard','shadcn-dashboard','让异常指标先被看见','所有数字都用强调色，读者难以判断优先级。'],
  ['builtin:assistant','mobile-steps','让生成进度可以解释','用匀速增长的百分比代替真实进度，停止后丢失原问题。'],
  ['builtin:membership','mobile-result','把处理中与领取成功分开','网络超时就提示失败，诱导用户再次领取。'],
];
let cards=[], examples=[], current, evidence, options=[], statusFilter='', dirty=false, saving=false;
let sequence=0, selectionRun=0, timer, typed=false;
const sourceURL=source=>'/api/knowledge/sources?source='+encodeURIComponent(source);
const imageURL=ref=>'/covers/'+encodeURIComponent(ref.key.split(':')[0])+'?key='+encodeURIComponent(ref.key);
const field=name=>editor.elements.namedItem(name);
const labels=tags=>'<span class="labels">'+tags.map(tag=>`<span>${html(tag)}</span>`).join('')+'</span>';

function note(card,index,example=false) {
  const tone=({'builtin:assistant':'iris','builtin:membership':'peach','builtin:dashboard':'fern'})[card.evidence.source] || 'stone';
  const picture=card.available?`<img loading="lazy" src="${html(imageURL(card.evidence))}" alt="">`:'原图已失效';
  const component=card.evidence.source.startsWith('builtin:') && card.evidence.key.startsWith('mobile-');
  return `<button class="note" data-${example?'sample':'card'}="${index}">
    <span class="plate ${tone}${component?' component':''}">${picture}</span>
    <span class="line"><b class="${card.state}">${example?'示例':statuses[card.state]}</b>　/　${html(card.scene)}</span>
    <strong class="headline">${html(card.title)}</strong><span class="summary">${html(card.principle)}</span>
    ${example?'<span class="line action">从这张图提炼 →</span>':labels(card.tags)}
  </button>`;
}

async function starters() {
  const entries=await Promise.all(templates.map(async ([source,id,title,mistakes])=>{
    const result=await request(sourceURL(source));
    const ref=result.options.find(item=>item.key.startsWith(id+':'));
    return ref && {...draft(ref),title,mistakes,available:true,evidence:ref,state:'example'};
  }));
  examples=entries.filter(Boolean);
  $('#samples').innerHTML=examples.map((card,index)=>note(card,index,true)).join('');
}

function selectOptions(selector,items,placeholder) {
  const select=$(selector), previous=select.value;
  select.replaceChildren(new Option(placeholder,''));
  for (const [key,label] of items) select.add(new Option(label,key));
  select.value=items.some(([key])=>key===previous)?previous:'';
}

function failure(error) {
  const panel=sheet.open?$('#warning'):$('#error');
  panel.textContent=error.message;
  panel.hidden=false;
}

async function search() {
  clearTimeout(timer);
  const run=++sequence;
  const query={q:$('#query').value.trim(),scene:$('#scene').value,tag:$('#tag').value,state:statusFilter};
  $('#cards').setAttribute('aria-busy','true');
  $('#error').hidden=true;
  try {
    const result=await request('/api/knowledge/cards?'+new URLSearchParams(query));
    if (run!==sequence) return;
    cards=result.cards;
    for (const [key,title] of [['scene','全部场景'],['tag','全部标签']]) {
      const values=result[key+'s'];
      if (query[key] && !values.includes(query[key])) values.push(query[key]);
      selectOptions('#'+key,values.map(value=>[value,value]),title);
    }
    const all=Object.values(result.counts).reduce((sum,value)=>sum+value,0);
    for (const button of $('#types').children) {
      const key=button.dataset.state;
      button.setAttribute('aria-pressed',String(statusFilter===key));
      button.querySelector('small').textContent=key?result.counts[key]:all;
    }
    const filtered=Object.values(query).some(Boolean);
    $('#reset').hidden=!filtered;
    $('#count').textContent=cards.length+' 张知识卡';
    $('#cards').innerHTML=cards.map((card,index)=>note(card,index)).join('');
    $('#empty').hidden=Boolean(cards.length) || !filtered;
    $('#examples').hidden=Boolean(cards.length) || filtered;
    if (!$('#examples').hidden && !examples.length) await starters();
  } catch(error) {
    if (run===sequence) {
      failure(error);
      $('#count').textContent='读取失败';
      $('#cards').replaceChildren();
    }
  } finally {
    if (run===sequence) $('#cards').setAttribute('aria-busy','false');
  }
}

function renderEvidence(ref,available=true,reason='') {
  evidence=ref;
  for (const thumb of $('#thumbs').children) {
    const active=thumb.dataset.stamp===ref?.stamp;
    thumb.setAttribute('aria-pressed',String(active));
    if (active) $('#thumbs').scrollLeft=thumb.offsetLeft-$('#thumbs').offsetLeft-$('#thumbs').clientWidth/2+thumb.clientWidth/2;
  }
  $('#prefill').hidden=!ref || $('#fields').hidden;
  $('#save').disabled=!ref;
  if (!ref) {
    $('#evidence').textContent='请选择有效的参考图，也可以从灵感画廊打开原图后提炼。';
    return;
  }
  const link=ref.title+(ref.step?' / '+ref.step+' · '+ref.step_title:'');
  $('#evidence').innerHTML=`${reason?`<p class="outdated">${html(reason)}。下方保留原始记录，请重新选择依据。</p>`:''}
    ${available?`<button id="enlarge" type="button" aria-label="放大原图"><img src="${html(imageURL(ref))}" alt="${html(ref.image_title)}"></button>`:''}
    ${reason?`<p>${html(link)}</p>`:`<a href="${html(ref.href)}" target="_blank" rel="noopener">${html(link)} ↗</a>`}
    <strong>${html(ref.image_title)}</strong>
    ${ref.note?`<p>${html(ref.note)}</p>`:''}`;
  if (available) $('#enlarge').onclick=()=>{
    $('#zoom img').src=imageURL(ref);
    $('#zoom').showModal();
  };
}

function draft(ref) {
  const builtin=ref.source.startsWith('builtin:');
  return {title:ref.caption || ref.step_title || ref.image_title,scene:ref.scene,
    principle:builtin?ref.advice:'',interaction:builtin?ref.note:'',mistakes:'',
    verification:builtin?ref.check:'',tags:[]};
}

function fill(values) {
  for (const key of ['title','scene',...Object.keys(sections)]) field(key).value=values[key];
  field('tags').value=values.tags.join('，');
}

async function loadSource(source,stamp='',initial=false) {
  const run=++selectionRun;
  $('#warning').hidden=true;
  $('#thumbs').hidden=true;
  $('#thumbs').replaceChildren();
  renderEvidence(null);
  $('#reference').replaceChildren();
  try {
    const result=await request(sourceURL(source));
    if (run!==selectionRun || !sheet.open) return;
    if (initial) selectOptions('#source',Object.entries(result.choices),'请选择来源案例');
    $('#source').value=Object.hasOwn(result.choices,source)?source:'';
    options=result.options;
    const items=options.map(ref=>[ref.stamp,(ref.step?ref.step+' · '+ref.step_title+' / ':'')+ref.image_title]);
    selectOptions('#reference',items,items.length?'选择参考图':'暂无可用参考图');
    $('#thumbs').hidden=items.length<2;
    $('#thumbs').innerHTML=items.map(([key,label],index)=>
      `<button type="button" data-stamp="${key}" title="${html(label)}" aria-label="${html(label)}">
        <img src="${html(imageURL(options[index]))}" loading="lazy" alt=""></button>`).join('');
    const ref=stamp?options.find(item=>item.stamp===stamp):options[0];
    if (ref && !(current?.reason && initial)) {
      $('#reference').value=ref.stamp;
      renderEvidence(ref);
      if (!current && !typed) fill(draft(ref));
    } else if (initial) {
      failure(Error('原依据已变化或没有可用图片，请重新选择来源和参考图。'));
    }
  } catch(error) {
    if (run===selectionRun) failure(error);
  }
}

function mode(editing) {
  $('#warning').hidden=true;
  for (const key of ['fields','selection-fields','save']) $('#'+key).hidden=!editing;
  for (const key of ['details','remove','edit']) $('#'+key).hidden=editing;
  $('#approve').hidden=editing || current.state==='review';
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop=0;
  $('#close').focus({preventScroll:true});
}

async function compose(source,card=null,example=null) {
  current=card;
  editor.reset();
  dirty=typed=false;
  $('#sheet-title').textContent=card?'编辑知识卡':'提炼知识卡';
  $('#hint').textContent=card?.confirmed_at?'保存修改后回到候选，需要重新确认。':'保存后进入候选，确认前不会用于 AI 读取。';
  mode(true);
  if (card || example) fill(card || example);
  const ref=(card || example)?.evidence;
  await loadSource(source,ref?.stamp,true);
  if (example && !dirty && sheet.open && evidence?.stamp===ref.stamp) fill(example);
}

function inspect(card) {
  current=card;
  dirty=false;
  mode(false);
  $('#sheet-title').textContent=card.title;
  $('#hint').textContent=card.reason?'待复核 · 已从 AI 读取中排除':card.confirmed_at?'已确认 · 可供本机 AI 读取':'候选 · 请先核对原图和适用条件';
  $('#approve').textContent=card.confirmed_at?'撤回确认':'确认原则';
  $('#edit').textContent=card.reason?'重新选择依据':'编辑';
  $('#details').innerHTML=labels([card.scene,...card.tags])+Object.entries(sections).map(([key,label])=>
    card[key]?`<h3>${label}</h3><p class="${key}">${html(card[key])}</p>`:'').join('');
  renderEvidence(card.evidence,card.available,card.reason);
}

function reset() {
  statusFilter='';
  $('#scene').value=$('#tag').value=$('#query').value='';
  return search();
}

async function save(action,fields={}) {
  if (saving) return;
  saving=true;
  $('#warning').hidden=true;
  editor.inert=true;
  try {
    const result=await request('/api/knowledge/cards',{action,...fields,id:current?.id,revision:current?.revision});
    dirty=false;
    sheet.close();
    await reset();
    const saved=cards.find(card=>card.id===result.id);
    if (saved && action!=='delete') inspect(saved);
    else toast(action==='delete'?'已删除知识卡':'已保存，请刷新核对。');
  } catch(error) {
    failure(error);
  } finally {
    editor.inert=false;
    saving=false;
  }
}

editor.onsubmit=event=>{
  event.preventDefault();
  if (!evidence || $('#fields').hidden) return;
  const fields=Object.fromEntries(new FormData(editor));
  fields.tags=fields.tags.split(/[,，、]/).map(tag=>tag.trim()).filter(Boolean);
  save(current?'edit':'create',{...fields,source:evidence.source,stamp:evidence.stamp});
};
editor.oninput=event=>{
  dirty=true;
  if (event.target.closest('#fields')) typed=true;
};
$('#source').onchange=()=>loadSource($('#source').value);
$('#thumbs').onclick=event=>{
  const thumb=event.target.closest('button');
  if (!thumb) return;
  dirty=true;
  $('#reference').value=thumb.dataset.stamp;
  $('#reference').dispatchEvent(new Event('change'));
};
$('#reference').onchange=()=>{
  $('#warning').hidden=true;
  const ref=options.find(item=>item.stamp===$('#reference').value);
  renderEvidence(ref);
  if (ref && !current && !typed) fill(draft(ref));
};
$('#prefill').onclick=()=>{
  if ((dirty || current) && !confirm('用这条参考重填表单？当前填写的内容会被替换。')) return;
  fill(draft(evidence));
  typed=false;
  dirty=true;
  field('title').focus();
};
$('#approve').onclick=()=>{
  if (current.confirmed_at) save('withdraw');
  else if (confirm('已核对原图和卡片内容，允许本机 AI 读取这条原则？确认不代表已通过业务验证。')) save('confirm',{reviewed:true});
};
$('#remove').onclick=()=>{if (confirm('永久删除这张知识卡？原始案例和图片会保留。')) save('delete',{remove:true});};
$('#edit').onclick=()=>compose(current.evidence.source,current);
$('#add').onclick=()=>compose('builtin:dashboard');
$('#close').onclick=()=>{if (!saving && (!dirty || confirm('放弃未保存的修改？'))) sheet.close();};
sheet.oncancel=event=>{event.preventDefault();$('#close').click();};
sheet.onclose=()=>{
  if (sheet.open) return;
  dirty=false;
  selectionRun++;
};
window.addEventListener('beforeunload',event=>{
  if (dirty || saving) {event.preventDefault();event.returnValue='';}
});
$('#zoom button').onclick=()=>$('#zoom').close();
$('#preview button').onclick=()=>$('#preview').close();
$('#preview').onclose=()=>URL.revokeObjectURL($('#download').href);
$('#export').onclick=async()=>{
  try {
    const result=await request('/api/knowledge');
    const json=JSON.stringify(result,null,2);
    $('#preview pre').textContent=json;
    $('#download').hidden=!result.total;
    $('#download').href=URL.createObjectURL(new Blob([json],{type:'application/json'}));
    $('#preview').showModal();
  } catch(error) {failure(error);}
};
$('#cards').onclick=event=>{
  const button=event.target.closest('[data-card]');
  if (button) inspect(cards[button.dataset.card]);
};
$('#samples').onclick=event=>{
  const button=event.target.closest('[data-sample]');
  if (!button) return;
  const example=examples[button.dataset.sample];
  compose(example.evidence.source,null,example);
};
$('#types').innerHTML=Object.entries(statuses).map(([key,title])=>
  `<button data-state="${key}">${title} <small></small></button>`).join('');
$('#types').onclick=event=>{
  const button=event.target.closest('button');
  if (!button) return;
  statusFilter=button.dataset.state;
  search();
};
$('#filters').onchange=()=>search();
$('#clear').onclick=$('#reset').onclick=reset;
$('#search').onsubmit=event=>{event.preventDefault();search();};
$('#query').oninput=()=>{
  clearTimeout(timer);
  sequence++;
  timer=setTimeout(search,160);
};
document.addEventListener('keydown',event=>{
  if (event.key!=='/' || event.isComposing || event.ctrlKey || event.metaKey || event.altKey ||
      $('dialog[open]') || event.target.matches('input,textarea,select')) return;
  event.preventDefault();
  $('#query').focus();
});

async function startKnowledge() {
  token=(await request('/api/session')).token;
  await search();
  const params=new URLSearchParams(location.search);
  if (params.has('project')) {
    history.replaceState(null,'','/knowledge');
    const project=await request('/api/tasks/projects?id='+encodeURIComponent(params.get('project')));
    const item=project.items[params.get('item')];
    if (project.revision!==params.get('revision') || !item?.available || item.group!=='images') {
      throw Error('任务或图片已变化，请回到工作台重新核对。');
    }
    const key=item.covers[0].key;
    await compose('gallery:'+key);
    if (sheet.open && evidence?.key===key && !dirty) {
      field('title').value=project.title.slice(0,100);
      field('scene').value=project.query.slice(0,80);
      field('principle').value=project.decision;
      field('verification').value=project.questions;
      $('#hint').textContent='已带入任务记录，请核对图片、标题和适用场景。保存后仍是候选。';
      typed=true;
    }
  } else if (params.has('source')) {
    history.replaceState(null,'','/knowledge');
    await compose(params.get('source'));
  } else if (params.has('id')) {
    const card=cards.find(item=>item.id===params.get('id'));
    if (card) inspect(card);
    else failure(Error('这张知识卡已不存在。'));
    history.replaceState(null,'','/knowledge');
  }
}
startKnowledge().catch(failure);
window.addEventListener('pageshow',event=>{if (event.persisted && !sheet.open) startKnowledge().catch(failure);});
