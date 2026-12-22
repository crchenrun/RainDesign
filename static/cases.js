const overview=$('#overview');
const fields={direction:'全部方向',scene:'设计场景',pattern:'交互模式'};
const colors={'B 端后台':'fern','AI 产品':'iris','移动端界面':'peach','SaaS 官网':'sky','设计系统':'sand'};
let kind='', caseKinds={}, cards=[], sequence=0, timer, recommendation=0, historyStack=[], related=[], nextOffset=0;
const imageURL=image=>'/covers/'+encodeURIComponent(image.id)+'?key='+encodeURIComponent(image.key);

function mosaic(card) {
  const tone=colors[card.directions[0]] || 'stone';
  const pictures=card.covers.map(image=>`<img loading="lazy" src="${html(imageURL(image))}" alt="">`).join('');
  return `<div class="mosaic ${tone}" aria-hidden="true">${pictures}
    <span>${card.missing?'参考图已失效':card.kind==='board'?'还未选图':'文字专题'}</span></div>`;
}

document.addEventListener('error',event=>{
  if (event.target.matches?.('.mosaic img')) event.target.remove();
},true);

function byline(card) {
  const parts=[caseKinds[card.kind]];
  if (card.steps.length) parts.push(card.steps.length+' 步');
  parts.push(card.images+' 张参考');
  if (card.missing) parts.push(card.missing+' 张失效');
  return parts.join('　·　');
}

function chips(card) {
  return [card.directions[0],card.scenes[0],card.patterns[0]].filter(Boolean)
    .map(name=>`<span>${html(name)}</span>`).join('');
}

function renderCard(card,index) {
  return `<article>
    <button class="inspect" data-card="${index}" aria-label="预览 ${html(card.title)}">${mosaic(card)}</button>
    <div class="description">
      <div class="byline">${html(byline(card))}</div>
      <h2><a href="${html(card.href)}">${html(card.title)} <span aria-hidden="true">↗</span></a></h2>
      ${card.summary?`<p>${html(card.summary)}</p>`:''}
      ${card.matched_steps.length?`<div class="hits">命中步骤 ${card.matched_steps.map(number=>
        `<a href="${html(card.href)}&amp;step=${number}">${number} · ${html(card.steps[number-1].title)} ↗</a>`).join('')}</div>`:''}
      <div class="labels">${chips(card)}
        <button data-card="${index}" aria-label="查看 ${html(card.title)} 的相关案例">相关案例 →</button>
      </div>
    </div>
  </article>`;
}

function renderControls(result) {
  caseKinds=result.kinds;
  const all=Object.values(result.counts).reduce((sum,value)=>sum+value,0);
  if (!$('#types').children.length) {
    $('#types').innerHTML=Object.entries({'':'全部',...caseKinds}).map(([key,label])=>
      `<button data-kind="${key}">${html(label)} <small></small></button>`).join('');
  }
  for (const button of $('#types').children) {
    button.setAttribute('aria-pressed',String(button.dataset.kind===kind));
    button.querySelector('small').textContent=button.dataset.kind?result.counts[button.dataset.kind]:all;
  }
  for (const [key,label] of Object.entries(fields)) {
    const select=$('#'+key);
    const values=result.facets[key+'s'];
    const current=select.value;
    if (current && !values.includes(current)) values.push(current);
    select.innerHTML=`<option value="">${label}</option>`+values.map(value=>`<option value="${html(value)}">${html(value)}</option>`).join('');
    select.value=current;
  }
  const filtered=$('#query').value.trim() || Object.keys(fields).some(key=>$('#'+key).value);
  $('#reset').hidden=!filtered && !kind;
  $('#count').textContent=`${result.total} 个案例`;
  $('#empty').hidden=Boolean(result.total);
  $('#empty h2').textContent=filtered?'没有匹配的案例':'还没有'+(caseKinds[kind] || '案例');
  $('#empty p').textContent=filtered?'试试缩短关键词，或清空筛选。':kind==='board'?'在灵感板里创建项目，选好的参考图会出现在这里。':'从空白开始，也可以从内置案例复制一份。';
  $('#create').href=kind==='board'?'/boards':'/studies?new=1';
  $('#create').textContent=kind==='board'?'去项目灵感板':'新建专题';
  $('#more').hidden=!result.has_more;
}

async function search(append=false) {
  clearTimeout(timer);
  const run=++sequence;
  const params=new URLSearchParams({kind,q:$('#query').value.trim(),offset:append?nextOffset:0});
  for (const key of Object.keys(fields)) params.set(key,$('#'+key).value);
  $('#cards').setAttribute('aria-busy','true');
  $('#error').hidden=true;
  $('#more').disabled=true;
  try {
    const result=await request('/api/cases?'+params);
    if (run!==sequence) return;
    renderControls(result);
    nextOffset=result.offset+result.cases.length;
    if (!append) {
      cards=[];
      $('#cards').replaceChildren();
    }
    const previous=cards.length;
    const seen=new Set(cards.map(card=>card.id));
    const extra=result.cases.filter(card=>!seen.has(card.id));
    cards.push(...extra);
    $('#cards').insertAdjacentHTML('beforeend',extra.map((card,index)=>renderCard(card,index+previous)).join(''));
    $('#cards').classList.toggle('pair',cards.length===2 || cards.length===4);
    if (append && extra.length) $(`[data-card="${previous}"]`).focus();
  } catch(error) {
    if (run!==sequence) return;
    $('#error').hidden=false;
    $('#error').textContent=error.message+' 请刷新页面后重试。';
    $('#count').textContent='读取失败';
    $('#empty').hidden=true;
    $('#more').hidden=true;
    $('#cards').replaceChildren();
  } finally {
    if (run===sequence) {
      $('#cards').setAttribute('aria-busy','false');
      $('#more').disabled=false;
    }
  }
}

function facetRow(label,key,values) {
  return values.length?`<div><span>${label}</span>${values.map(value=>
    `<button data-filter="${key}" data-value="${html(value)}">${html(value)}</button>`).join('')}</div>`:'';
}

async function inspect(card,showRelated=false) {
  const run=++recommendation;
  $('#origin').textContent=byline(card);
  $('#case-title').textContent=card.title;
  $('#hero').innerHTML=mosaic(card);
  $('#brief').textContent=card.summary;
  $('#brief').hidden=!card.summary;
  $('#facets').innerHTML=facetRow(card.inferred_direction?'图中方向':'设计方向','direction',card.directions)+
    facetRow(card.kind==='builtin'?'设计场景':'配图场景','scene',card.scenes)+facetRow('交互线索','pattern',card.patterns)+
    (card.patterns.length?'<small>'+(card.kind==='builtin'?'':'交互线索按案例文字归纳。')+'点标签可筛选整个案例库。</small>':'');
  $('#outline').innerHTML=card.steps.map((step,index)=>
    `<a href="${html(card.href)}&amp;step=${index+1}" class="${card.matched_steps.includes(index+1)?'matched':''}"><span>${String(index+1).padStart(2,'0')}</span>
      <div><strong>${html(step.title)}</strong>${step.question?`<p>${html(step.question)}</p>`:''}
      ${step.exception?`<small>异常 · ${html(step.exception)}</small>`:''}</div>↗</a>`).join('');
  $('#open').href=card.href;
  $('#extract').hidden=!card.images;
  $('#extract').href='/knowledge?source='+encodeURIComponent(card.id);
  $('#open').textContent=card.kind==='board'?'打开灵感板 ↗':'打开专题 ↗';
  $('#back').hidden=historyStack.length<2;
  $('#suggested').textContent='正在查找相关案例…';
  if (!overview.open) overview.showModal();
  overview.scrollTop=0;
  $('#close').focus({preventScroll:true});
  try {
    const result=await request('/api/cases?limit=3&related='+encodeURIComponent(card.id));
    if (run!==recommendation) return;
    related=result.cases;
    $('#suggested').innerHTML=related.map((entry,index)=>
      `<button data-related="${index}">${mosaic(entry)}
        <span><strong>${html(entry.title)}</strong><small>${html(entry.reasons.slice(0,2).join('　/　'))}</small></span>→</button>`
    ).join('') || '没有找到共用图片、方向、场景或交互线索的案例。';
    if (showRelated && overview.open) {
      overview.scrollTop=overview.scrollHeight;
      $('#suggested button')?.focus({preventScroll:true});
    }
  } catch(error) {
    if (run===recommendation) $('#suggested').textContent=error.message;
  }
}

function reset() {
  kind='';
  $('#query').value='';
  for (const key of Object.keys(fields)) $('#'+key).value='';
}

$('#cards').onclick=event=>{
  const button=event.target.closest('[data-card]');
  if (!button) return;
  historyStack=[cards[Number(button.dataset.card)]];
  inspect(historyStack[0],Boolean(button.closest('.labels')));
};
$('#suggested').onclick=event=>{
  const button=event.target.closest('[data-related]');
  if (!button) return;
  const card=related[Number(button.dataset.related)];
  historyStack.push(card);
  inspect(card);
};
$('#back').onclick=()=>{
  historyStack.pop();
  inspect(historyStack[historyStack.length-1]);
};
$('#close').onclick=()=>overview.close();
$('#facets').onclick=event=>{
  const button=event.target.closest('[data-filter]');
  if (!button) return;
  overview.close();
  reset();
  const select=$('#'+button.dataset.filter);
  select.value=button.dataset.value;
  select.focus();
  search();
};
$('#types').onclick=event=>{
  const button=event.target.closest('button');
  if (!button) return;
  kind=button.dataset.kind;
  search();
};
$('.modes').onclick=event=>{
  const button=event.target.closest('button');
  if (!button) return;
  for (const option of $('.modes').children) option.setAttribute('aria-pressed',String(option===button));
  $('#cards').classList.toggle('rows',button.dataset.mode==='list');
};
$('#reset').onclick=$('#clear').onclick=()=>{
  reset();
  $('#query').focus();
  search();
};
$('#more').onclick=()=>search(true);
$('#filters').onchange=()=>search();
$('#search').onsubmit=event=>{event.preventDefault();search();};
$('#query').oninput=()=>{
  clearTimeout(timer);
  sequence++;
  $('#more').disabled=true;
  timer=setTimeout(()=>search(),160);
};
document.addEventListener('keydown',event=>{
  if (overview.open || event.ctrlKey || event.metaKey || event.altKey || event.target.matches('input,select')) return;
  if (event.key==='/') {
    event.preventDefault();
    $('#query').focus();
  }
});

async function startCases() {
  try {
    token=(await request('/api/session')).token;
    await search();
  } catch(error) {
    $('#error').hidden=false;
    $('#error').textContent=error.message+' 请重新打开本机服务。';
    $('#count').textContent='无法连接';
    $('#cards').setAttribute('aria-busy','false');
  }
}
startCases();
window.addEventListener('pageshow',event=>{if (event.persisted) startCases();});
