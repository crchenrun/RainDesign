const names = {style:'设计风格', page_type:'页面类型', scene:'应用场景', status:'标注状态'};
const compact = {site:'首页',demo:'演示',page:'页面',tab:'标签页',manual:'配图'};
let directions = {};
const colors = {'黑白':'#343935','暖色':'#ee914d','红色':'#ea5555','粉色':'#f292bb','黄色':'#f9cf52','绿色':'#62b686','青色':'#40c2c2','蓝色':'#508be8','紫色':'#9c76e4'};
const pageSize = 24;
const viewer = $('#viewer');
const form = $('#annotation');
const filters = new URLSearchParams(location.search);
const wall = $('#wall');
const galleryPrompts = new Map();
let all = [], visible = [], paletteNames = [], limit = pageSize;
let current, dirty = false, busy = false;
const picks = new Map();
const picker = $('#picker');
let projects = [], destination = location.hash.slice(1);
let ranked=null, searchVersion=0;

function change(key, value) {
  if (value) filters.set(key,value);
  else filters.delete(key);
  limit = pageSize;
  render();
}

function values(field) {
  return [...new Set(all.map(item=>item.labels[field]).filter(Boolean))].sort((left,right)=>left.localeCompare(right,'zh'));
}

function options(field, choices, label) {
  const value = filters.get(field);
  if (value && !(Object.hasOwn(choices,value))) choices[value] = value;
  $('#'+field).innerHTML = `<option value="">${label}</option>` + Object.entries(choices).map(([key,name])=>
    `<option value="${html(key)}" ${key===value?'selected':''}>${html(name)}</option>`).join('');
}

function initFilters() {
  for (const key of [...filters.keys()]) {
    if (![...Object.keys(names),'kind','color','q','intent','strict','direction'].includes(key) || !filters.get(key)) filters.delete(key);
    else filters.set(key,filters.get(key));
  }
  if (!Object.hasOwn(kinds,filters.get('kind'))) filters.delete('kind');
  if (!Object.hasOwn(directions,filters.get('direction'))) filters.delete('direction');
  $('#direction-bar').hidden = $('#direction-options').hidden = !Object.keys(directions).length;
  $('#directions').innerHTML = Object.entries({'':'全部方向',...directions}).map(([key,name])=>
    `<button data-direction="${html(key)}">${html(name)} <small></small></button>`).join('');
  if (!paletteNames.includes(filters.get('color'))) filters.delete('color');
  if (!Object.hasOwn(states,filters.get('status'))) filters.delete('status');
  for (const [field,label] of Object.entries(names)) {
    const choices = field==='status' ? {...states} : Object.fromEntries(values(field).map(value=>[value,value]));
    options(field,choices,label);
    $('#'+field).onchange = event=>change(field,event.target.value);
  }
  $('#kinds').innerHTML = Object.entries({'':'全部',...kinds}).map(([key,name])=>
    `<button data-kind="${key}" title="${name}"><span class="full">${name}</span><span class="compact">${compact[key] || name}</span> <small>${key?all.filter(item=>item.kind===key).length:all.length}</small></button>`).join('');
  $('#colors').innerHTML = '<span>配色</span>'+paletteNames.map(color=>
    `<button data-color="${html(color)}" aria-label="${html(color)}" title="${html(color)}"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="10" fill="${colors[color] || 'transparent'}"/></svg></button>`).join('');
  if (!filters.has('intent') || filters.get('strict')!=='1') filters.delete('strict');
  if (filters.has('intent')) filters.delete('q');
  $('#query').value = filters.get('intent') || filters.get('q') || '';
  $('#tools').hidden = false;
  if ([...Object.keys(names),'color','kind'].some(key=>filters.has(key))) $('#toggle-tools').setAttribute('aria-expanded','true');
}

function matches(item) {
  const search = [item.title,item.url,...item.resources.map(link=>link.title),...Object.values(item.labels).flat()].join(' ').toLowerCase();
  for (const [key,value] of filters) {
    if (key==='intent' || key==='direction') continue;
    if (key==='strict') {
      if (!item.match?.full) return false;
      continue;
    }
    if (key==='q') {
      if (!value.toLowerCase().trim().split(/\s+/).every(word=>search.includes(word))) return false;
    } else if (value !== (['kind','status'].includes(key)?item[key]:item.labels[key])) return false;
  }
  return true;
}

function matchText(match) {
  const direct=match.hits.filter(hit=>!hit.related).map(hit=>hit.term);
  const related=[...new Set(match.hits.filter(hit=>hit.related).map(hit=>hit.value))];
  return [direct.join('、'),related.length?'可借鉴 '+related.join('、'):'',
    match.missing.length?'未命中 '+match.missing.join('、'):''].filter(Boolean).join(' · ') || '符合排除条件';
}

function mobileDemo(item) {
  return item.kind==='demo' && item.id.startsWith('mobile-') && item.suggestion;
}

function methodLink(item) {
  const promptId=galleryPrompts.get(item.id)?.id;
  if (promptId) return {title:'查看对应提示词',href:'/prompts?id='+encodeURIComponent(promptId)};
  if (['site','demo'].includes(item.kind) && item.labels.note) {
    return {title:'用 AI 拆解这张图',href:'/#ref-'+encodeURIComponent(item.id)};
  }
}

function card(item,index) {
  const labels = item.labels;
  const method=methodLink(item);
  const info = [labels.style,labels.page_type,labels.scene].filter(Boolean).join(' · ');
  return `<article class="pick-card"><button class="visual-card" data-index="${index}" aria-label="查看 ${html(item.title)}，${kinds[item.kind]}，${states[item.status]}">
    <span class="image${mobileDemo(item)?' mobile-detail':''}"><img src="/covers/${encodeURIComponent(item.id)}" width="720" height="440" loading="lazy" decoding="async" alt="">
    ${item.kind!=='site'?`<span class="kind">${galleryPrompts.has(item.id)?'带提示词':kinds[item.kind]}</span>`:''}
    <span class="expand" aria-hidden="true">↗</span></span>
    <span class="caption"><strong>${html(galleryTitle(item))}</strong>
    ${item.status==='confirmed'?'<span class="confirmed">已确认</span>':''}
    <span class="chips" aria-hidden="true"></span></span>
    ${!method?'<span class="meta">'+html(info || '添加设计观察')+'</span>':''}
    ${filters.has('direction') && labels.note?`<span class="observation">${html(labels.note)}</span>`:''}
    ${item.match?`<span class="reason ${item.match.full?'complete':''}"><b>${item.match.full?'全部命中':'局部参考'}</b>${html(matchText(item.match))}</span>`:''}</button>
    ${method?'<a class="method-link" href="'+html(method.href)+'">'+method.title+' ↗</a>':''}
    <button class="pick" data-pick="${index}" aria-label="选入灵感板 · ${html(item.title)}" title="选入灵感板" aria-pressed="${picks.has(item.image_key)}"></button></article>`;
}

function togglePick(item) {
  if (picks.has(item.image_key)) picks.delete(item.image_key);
  else if (picks.size < 100) picks.set(item.image_key,item);
  else return alert('每次最多选 100 张。');
  const index=visible.findIndex(row=>row.image_key===item.image_key);
  wall.querySelector(`[data-pick="${index}"]`)?.setAttribute('aria-pressed',String(picks.has(item.image_key)));
  $('#pick-current').textContent=picks.has(item.image_key)?'取消选图':'选入灵感板';
  $('#selection').hidden=!picks.size;
  $('#add-picks').textContent=`加入灵感板 · ${picks.size} 张`;
}

function clearPicks() {
  picks.clear();
  $('#selection').hidden=true;
  wall.querySelectorAll('.pick').forEach(button=>button.setAttribute('aria-pressed','false'));
}

function updateTarget() {
  const board=projects.find(project=>project.id===$('#destination').value);
  const count=board?.keys.filter(key=>picks.has(key)).length || 0;
  $('#create-field').hidden=Boolean(board);
  $('#create-name').required=!board;
  $('#go-project').hidden=!board;
  $('#go-project').href='/boards?id='+board?.id;
  const over=(board?.keys.length || 0)+picks.size-count>100;
  $('#confirm-picks').disabled=count===picks.size || over;
  $('#pick-summary').textContent=`已选 ${picks.size} 张 · 将新增 ${picks.size-count} 张${count?' · 已有 '+count+' 张，保留原笔记':''}${over?' · 超出每板 100 张上限':''}`;
}

$('#clear-picks').onclick=clearPicks;
$('#destination').onchange=updateTarget;
$('#cancel-picks').onclick=()=>picker.close();
$('#add-picks').onclick=async()=>{
  $('#add-picks').disabled=true;
  try {
    projects=(await request('/api/boards')).boards;
    $('#destination').innerHTML=projects.map(project=>`<option value="${project.id}">${html(project.name)} · ${project.keys.length} 张</option>`).join('')+'<option value="">＋ 新建灵感板</option>';
    if(projects.some(project=>project.id===destination)) $('#destination').value=destination;
    $('#create-name').value='';
    $('#pick-error').hidden=true;
    updateTarget();
    $('#chosen-images').innerHTML=[...picks].map(([key,item])=>{
      return `<button type="button" data-key="${html(key)}" title="移除 ${html(item.title)}"><img src="/covers/${encodeURIComponent(item.id)}" alt="移除 ${html(item.title)}"></button>`;
    }).join('');
    picker.showModal();
    (projects.length?$('#destination'):$('#create-name')).focus();
  } catch(error) { toast(error.message); }
  finally { $('#add-picks').disabled=false; }
};
$('#chosen-images').onclick=event=>{
  const button=event.target.closest('button');
  if (!button) return;
  togglePick(picks.get(button.dataset.key));
  button.remove();
  if (!picks.size) picker.close();
  else updateTarget();
};
picker.oncancel=event=>{if(busy)event.preventDefault();};
$('#pick-form').onsubmit=async event=>{
  event.preventDefault();
  if (busy || $('#confirm-picks').disabled) return;
  const board=projects.find(project=>project.id===$('#destination').value);
  const body=board?{action:'append',id:board.id,revision:board.revision}:{action:'create',name:$('#create-name').value};
  busy=picker.inert=true;
  try {
    const saved=await request('/api/boards',{...body,items:[...picks.keys()].map(key=>({key}))});
    destination=saved.id;
    clearPicks();
    picker.close();
    $('#boards-link').href='/boards?id='+destination;
    $('#boards-link').focus({preventScroll:true});
    $('#toast').innerHTML=`已加入 ${saved.added} 张　<a href="/boards?id=${destination}">查看灵感板 ↗</a>`;
    clearTimeout(toastTimer);
    $('#toast').hidden=false;
    toastTimer=setTimeout(()=>$('#toast').hidden=true,6500);
  } catch(error) {
    $('#pick-error').textContent=error.message;
    $('#pick-error').hidden=false;
  } finally { busy=picker.inert=false; }
};

function render() {
  const candidates = (ranked?.images || all).filter(matches);
  const direction = filters.get('direction');
  const byDirection = key => key ? candidates.filter(item=>item.labels.directions?.includes(directions[key])) : candidates;
  visible = byDirection(direction);
  for (const button of $('#directions').children) {
    button.querySelector('small').textContent = byDirection(button.dataset.direction).length;
  }
  $('#related-inbox').hidden = !direction;
  $('#related-inbox').href = '/?view=inbox&direction='+encodeURIComponent(direction || '');
  $('#suggestions').hidden=Boolean(ranked);
  $('#interpretation').hidden=!ranked;
  $('#search-info').hidden=!ranked;
  $('#pick-top').hidden=!ranked || !visible.length;
  if (ranked) {
    const {terms,excluded}=ranked.search;
    $('#conditions').innerHTML='<span>本机匹配</span>'+terms.map(term=>`<b>${html(term)}</b>`).join('')+
      excluded.map(term=>`<b class="negative">排除 ${html(term)}</b>`).join('');
    $('#strict').checked=filters.has('strict');
    const full=visible.filter(item=>item.match.full).length;
    $('#search-info').textContent=`全部命中 ${full} 张 · 局部参考 ${visible.length-full} 张。依据标题、域名与标注，含未确认的建议。点击图片查看依据。`;
    $('#pick-top').textContent=(visible.length===1?'这张':'前 '+Math.min(3,visible.length)+' 张')+'加入灵感板';
  }
  const query = filters.toString();
  history.replaceState(null,'',location.pathname+(query?'?'+query:'')+(/^[a-f0-9]{32}$/.test(destination)?'#'+destination:''));
  for (const field of ['kind','color','direction']) {
    for (const button of document.querySelectorAll('[data-'+field+']')) {
      button.setAttribute('aria-pressed',String(button.dataset[field]===(filters.get(field)||'')));
    }
  }
  $('#total').textContent = `${visible.length} 张${filters.has('color')?' · '+filters.get('color'):''}`;
  $('#clear').hidden = !query;
  const facets=[...Object.keys(names),'color'].filter(key=>filters.has(key)).map(key=>filters.get(key));
  if (filters.has('kind')) facets.unshift(kinds[filters.get('kind')]);
  $('#toggle-tools').textContent=($('#toggle-tools').getAttribute('aria-expanded')==='true'?'收起筛选 ↑':'更多筛选 ↓') +
    (facets.length?' · '+facets.join('、'):'');
  $('#visual-export').href = '/api/visuals'+(query?'?'+query:'');
  const linked = visible.filter(item=>item.resources.length).length;
  $('#visual-export').hidden = !linked;
  $('#visual-export').textContent = `导出 ${linked} 条标注给 AI ↓`;
  wall.innerHTML = visible.slice(0,limit).map(card).join('');
  wall.setAttribute('aria-busy','false');
  $('#empty').hidden = Boolean(visible.length);
  $('#empty h2').textContent = all.length ? '没有符合条件的画面' : '还没有保存图片';
  $('#empty p').textContent = filters.has('kind') && !all.some(item=>item.kind===filters.get('kind'))
    ? '在资源卡片中生成、核对并保存封面后，就可以在这里浏览。'
    : all.length ? '试着减少一个条件，或搜索风格、网站和用途。' : '先在资源卡片上保存一张封面。';
  if (ranked && !visible.length && all.length) {
    $('#empty p').textContent=filters.has('strict')?'没有同时命中的图。取消「只看全部命中」可查看局部参考。':'试着减少条件，或改用网站名、颜色和页面类型。';
  } else if (all.length && !visible.length && filters.has('q') && !$('#describe').hidden) {
    $('#empty p').textContent='原词没有命中。按回车或点击「按描述找」，试试近义词和局部参考。';
  }
  $('#reset').hidden = !query;
  $('#more').hidden = visible.length<=limit;
  $('#more').textContent = `加载更多 · 还有 ${visible.length-limit} 张`;
}

wall.addEventListener('load',event=>{
  const image=event.target;
  if (image.matches('img') && image.isConnected) image.closest('button').querySelector('.chips').innerHTML=sample(image).map(chip).join('');
},true);
wall.addEventListener('error',event=>{
  if (event.target.matches('img')) event.target.replaceWith('图片已不可用');
},true);

function canLeave() {
  return !busy && (!dirty || confirm('尚有未保存的标注，放弃本次修改？'));
}

function galleryTitle(item) {
  return galleryPrompts.has(item.id)?item.title.replace(/^\d+\s+/,''):item.title;
}

function annotationMode(editing) {
  form.hidden=!editing;
  $('#reuse').hidden=editing;
  $('#annotate').setAttribute('aria-expanded',String(editing));
  $('#annotate').textContent=editing?'返回提示词':dirty?'标注未保存':'编辑标注';
}

$('#annotate').onclick=()=>annotationMode(form.hidden);

function show(index) {
  if (!visible[index] || !canLeave()) return;
  const item = current = visible[index];
  const method=methodLink(item);
  const original=galleryPrompts.get(item.id);
  dirty=false;
  annotationMode(!method);
  $('#annotate').hidden=!method;
  if (method) {
    showPromptEditor($('#reuse .prompt-editor'),item.image_key,original?{prompt:original.description}:referencePrompts(item));
  } else $('#reuse .prompt-editor').replaceChildren();
  $('#ai-method').hidden=!method;
  if (method) {
    $('#ai-method').textContent=original?'在提示词画廊查看原文 ↗':'查看完整设计参考 ↗';
    $('#ai-method').href=method.href;
  }
  $('#extract').href='/knowledge?source='+encodeURIComponent('gallery:'+item.image_key);
  $('#pick-current').textContent=picks.has(item.image_key)?'取消选图':'选入灵感板';
  $('#position').textContent = `${index+1} / ${visible.length}`;
  $('#prev').disabled = index===0;
  $('#next').disabled = index===visible.length-1;
  $('#source').textContent=original?'参考图 · 整理版提示词':kinds[item.kind]+' · '+states[item.status];
  $('#direction-options').innerHTML = '<legend>参考方向 · 可多选</legend>'+Object.values(directions).map(name=>
    `<label><input type="checkbox" value="${html(name)}" ${item.labels.directions?.includes(name)?'checked':''}>${html(name)}</label>`).join('');
  $('#zoom-component').hidden = !mobileDemo(item);
  $('#frame').classList.remove('zoomed');
  $('#zoom-component').textContent = '放大移动组件';
  $('#title').textContent=galleryTitle(item);
  $('#url').hidden=Boolean(original);
  $('#url').textContent=original?'':item.url+' ↗';
  if (original) $('#url').removeAttribute('href');
  else $('#url').href=item.url;
  $('#why').hidden=!item.match;
  if (item.match) {
    $('#why').innerHTML=`<strong>${item.match.full?'全部命中':'局部参考'}</strong>`+
      item.match.hits.map(hit=>`<div>${html(hit.term)} · ${hit.related?'可借鉴':'命中'}${html(hit.field)}「${html(hit.value)}」</div>`).join('')+
      (item.match.missing.length?'未命中 '+html(item.match.missing.join('、')):'');
  }
  $('#save-error').hidden=true;
  $('#palette').replaceChildren();
  $('#sample').dataset.idle='true';
  $('#sample').textContent='';
  const image=$('#shot');
  image.alt='预览 · '+item.title;
  image.onload=()=>{
    const palette=sample(image);
    $('#palette').innerHTML=palette.map(hex=>`<button type="button" data-hex="${hex}" title="复制 ${hex}">${chip(hex)}${hex}</button>`).join('');
    $('#sample').textContent='本机取色 · 点击复制色值';
  };
  image.onerror=()=>{
    delete $('#sample').dataset.idle;
    $('#sample').textContent='图片已不可用，请刷新画廊。';
  };
  image.src='/covers/'+encodeURIComponent(item.id);
  setupImageCopy($('#copy-image'),image);
  setupReferenceDownload($('#save-image'),image.src,galleryTitle(item));
  for (const field of ['style','page_type','scene']) {
    form.elements[field].list.innerHTML=values(field).map(value=>`<option value="${html(value)}"></option>`).join('');
  }
  form.elements.color.innerHTML='<option value="">选择配色</option>'+paletteNames.map(value=>`<option>${html(value)}</option>`).join('');
  for (const field of ['style','color','page_type','scene','note']) form.elements[field].value=item.labels[field]||'';
  $('#scope').textContent=item.resources.length
    ? `匹配正式库 ${item.resources.length} 条。标注及观察会随正式库视觉 JSON 导出。`
    : '仅在本机画廊保存。相同网址入库后，标注及观察可随正式库视觉 JSON 导出。';
  $('#restore').hidden=item.status!=='confirmed';
  $('#restore').textContent=item.suggestion?'恢复建议':'清空标注';
  $('#save').textContent=item.status==='confirmed'?'保存修改':'确认标注';
  if (!viewer.open) viewer.showModal();
  viewer.scrollTop=0;
}

async function save(reset) {
  if (busy || (reset && !confirm('移除当前人工标注并恢复初始状态？'))) return;
  const item=current;
  const labels=Object.fromEntries(new FormData(form));
  if (!$('#direction-options').hidden) labels.directions=Array.from($('#direction-options').querySelectorAll(':checked'),box=>box.value);
  busy=true;
  viewer.inert=true;
  $('#save-error').hidden=true;
  try {
    const result=await request('/api/gallery/labels',{id:item.id,image_key:item.image_key,revision:item.revision,labels,reset});
    Object.assign(item,result);
    item.status=result.labels?'confirmed':item.suggestion?'suggested':'unlabeled';
    item.labels=result.labels || item.suggestion || {};
    const source=all.find(row=>row.image_key===item.image_key);
    if (source && source!==item) Object.assign(source,result,{status:item.status,labels:item.labels});
    dirty=false;
    viewer.close();
    const prior=visible.indexOf(item);
    initFilters();
    if (ranked) await describe(filters.get('intent'));
    else render();
    const index=visible.findIndex(row=>row.image_key===item.image_key);
    const focus=wall.children[index<0?Math.min(prior,wall.children.length-1):index]?.querySelector('.visual-card') || $('#reset');
    focus.focus({preventScroll:true});
    toast((reset?'已恢复初始标注':'已保存视觉标注')+(index<0?'，该图已移出当前筛选':''));
  } catch(error) {
    $('#save-error').textContent=error.message;
    $('#save-error').hidden=false;
  } finally {
    viewer.inert=false;
    busy=false;
  }
}

$('#toggle-tools').onclick=event=>{
  const button=event.currentTarget;
  button.setAttribute('aria-expanded',String(button.getAttribute('aria-expanded')!=='true'));
  render();
};
$('#zoom-component').onclick=()=>{
  $('#zoom-component').textContent=$('#frame').classList.toggle('zoomed')?'查看完整截图':'放大移动组件';
};
for (const field of ['kind','color','direction']) {
  $('#'+field+'s').onclick=event=>{
    const button=event.target.closest('button');
    if (button) change(field,button.getAttribute('aria-pressed')==='true'?'':button.dataset[field]);
  };
}
function stopSearch() {
  searchVersion++;
  ranked=null;
  filters.delete('intent');
  filters.delete('strict');
  $('#error').hidden=true;
  $('#describe').disabled=false;
}

function literal(value) {
  stopSearch();
  change('q',value);
}

async function describe(value) {
  const query=value.trim();
  if (!query || $('#describe').hidden) return literal(query);
  const version=++searchVersion;
  $('#describe').disabled=true;
  $('#error').hidden=true;
  wall.setAttribute('aria-busy','true');
  try {
    const result=await request('/api/gallery?'+new URLSearchParams({intent:query}));
    if (version!==searchVersion) return;
    if (!result.search) throw Error('请更新本机服务后再按描述检索。');
    ranked=result;
    filters.delete('q');
    $('#query').value=query;
    change('intent',query);
  } catch(error) {
    if (version!==searchVersion) return;
    literal(query);
    $('#error').textContent=error.message+' 已切回原词搜索。';
    $('#error').hidden=false;
  } finally {
    if (version===searchVersion) $('#describe').disabled=false;
  }
}

$('#finder').onsubmit=event=>{
  event.preventDefault();
  describe($('#query').value);
};
$('#suggestions').onclick=event=>{
  const button=event.target.closest('[data-example]');
  if (!button) return;
  $('#query').value=button.dataset.example;
  $('#query').focus({preventScroll:true});
  describe(button.dataset.example);
};
$('#literal').onclick=()=>literal($('#query').value);
$('#strict').onchange=event=>change('strict',event.target.checked?'1':'');
$('#pick-top').onclick=()=>{
  for (const item of visible.slice(0,3)) {
    if (!picks.has(item.image_key)) {
      if (picks.size===100) return toast('已选满 100 张，请先加入灵感板。');
      togglePick(item);
    }
  }
  $('#add-picks').click();
};
$('#clear').onclick=$('#reset').onclick=()=>{
  stopSearch();
  for (const key of [...filters.keys()]) filters.delete(key);
  initFilters();
  change('q','');
  $('#query').focus();
};
$('#query').oninput=event=>{if(!event.isComposing) literal(event.target.value);};
$('#query').oncompositionend=event=>literal(event.target.value);
$('#more').onclick=()=>{
  const start=limit;
  limit+=pageSize;
  wall.insertAdjacentHTML('beforeend',visible.slice(start,limit).map((item,index)=>card(item,start+index)).join(''));
  $('#more').hidden=visible.length<=limit;
  $('#more').textContent=`加载更多 · 还有 ${visible.length-limit} 张`;
  wall.children[start]?.querySelector('.visual-card').focus();
};
$('#pick-current').onclick=()=>togglePick(current);
wall.onclick=event=>{
  const pick=event.target.closest('[data-pick]');
  if (pick) return togglePick(visible[Number(pick.dataset.pick)]);
  const button=event.target.closest('[data-index]');
  if(button) show(Number(button.dataset.index));
};
$('#palette').onclick=async event=>{
  const hex=event.target.closest('button')?.dataset.hex;
  if(!hex) return;
  delete $('#sample').dataset.idle;
  try {
    await navigator.clipboard.writeText(hex);
    $('#sample').textContent='已复制 '+hex;
  } catch { $('#sample').textContent='无法访问剪贴板，请手动复制 '+hex; }
};
$('#prev').onclick=()=>show(visible.indexOf(current)-1);
$('#next').onclick=()=>show(visible.indexOf(current)+1);
$('#close').onclick=()=>{if(canLeave())viewer.close();};
viewer.oncancel=event=>{if(!canLeave())event.preventDefault();};
viewer.onclose=()=>{
  if (viewer.open) return;
  dirty=false;
  if (current) {
    const index=visible.indexOf(current);
    if(index>=limit) {
      limit=Math.ceil((index+1)/pageSize)*pageSize;
      render();
    }
    wall.children[index]?.querySelector('.visual-card').focus();
  }
};
form.oninput=()=>{dirty=true;};
form.onsubmit=event=>{event.preventDefault();save(false);};
$('#restore').onclick=()=>save(true);
window.onbeforeunload=event=>{if(dirty||busy){event.preventDefault();event.returnValue='';}};
document.addEventListener('keydown',event=>{
  if (picker.open) return;
  if (event.altKey || event.ctrlKey || event.metaKey || /INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) return;
  if (!viewer.open && event.key==='/') {
    event.preventDefault();
    $('#query').focus();
  }
  if (viewer.open && ['ArrowLeft','ArrowRight'].includes(event.key)) {
    event.preventDefault();
    show(visible.indexOf(current)+(event.key==='ArrowRight'?1:-1));
  }
});

async function start() {
  try {
    const session=await request('/api/session');
    token=session.token;
    if (!session.capabilities.includes('boards')) document.body.classList.add('no-boards');
    if (/^[a-f0-9]{32}$/.test(destination)) $('#boards-link').href='/boards?id='+destination;
    const [result,prompts]=await Promise.all([
      request('/api/gallery'),
      request('/api/resources?'+new URLSearchParams({tag:'AI 提示词'})).catch(()=>null),
    ]);
    const byId=new Map(prompts?.resources.filter(row=>row.description).map(row=>[row.id,row]));
    for (const item of result.images) {
      const match=item.resources.find(row=>byId.has(row.id));
      if (item.kind==='manual' && match) galleryPrompts.set(item.id,byId.get(match.id));
    }
    all=result.images;
    directions=result.directions || {};
    paletteNames=result.colors;
    $('#ideas').hidden=$('#describe').hidden=!session.capabilities.includes('inspiration-search');
    const requestedImage=filters.get('image');
    initFilters();
    if (filters.has('intent')) await describe(filters.get('intent'));
    else render();
    if (requestedImage) {
      const index=visible.findIndex(image=>image.image_key===requestedImage);
      if (index>=0) show(index);
      else toast('原图已变化，无法定位这条参考。');
    }
  } catch(error) {
    wall.setAttribute('aria-busy','false');
    $('#total').textContent='画廊加载失败';
    $('#error').textContent=error.message+' 请检查本机服务并刷新。';
    $('#error').hidden=false;
  }
}
start();
