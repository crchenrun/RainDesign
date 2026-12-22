const params = new URLSearchParams(location.search);
let catalog, study, stepIndex, focused, projects, saving=false, interrupted=false;
const picks = new Map();
const review = $('#review');
const detail = $('#detail');

function dashboard(index) {
  if (interrupted) return `<div class="panel">
    <div class="panel-title"><strong>退款明细</strong><small>12 月 20 日</small></div>
    <p>订单号 #0000 · 待退款</p><h3>没有符合条件的订单</h3>
    <p>清除订单号和状态后，仍会保留 12 月 20 日的日期范围。</p>
    <button class="recover">清除筛选</button></div>`;
  const values=[5,8,6,9,8,10,26];
  const rows=[['#0842','¥ 320','待审核'],['#0843','¥ 150','待退款'],['#0844','¥ 260','已退款']];
  const bars=values.map((value,position)=>{
    const left=position*55+12;
    return `<rect x="${left}" y="${125-4*value}" width="29" height="${4*value}" rx="4" fill="${position===6?'#e26d3f':'#83bea2'}"/>
      <text x="${left+14}" y="${117-4*value}">${value}</text><text x="${left+14}" y="145">12/${14+position}</text>`;
  }).join('');
  return `<div class="panel">
    <div class="panel-title"><strong>${['经营概览','退款趋势','退款明细'][index]}</strong><small>${index===2?'12 月 20 日':'12 月 14 日 — 20 日'}</small></div>
    ${index===0?'<div class="metrics"><span>订单数<b>1,800</b></span><span>退款笔数<b>72</b></span><span>退款率<b>4.0%</b><em>较上周 ↑ 1.2 个百分点</em></span></div>':''}
    ${index===2?`<p>共 26 笔 · 展示前 3 笔</p><table><thead><tr><th>订单号</th><th>金额</th><th>状态</th></tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(value=>'<td>'+value+'</td>').join('')+'</tr>').join('')}</tbody></table>`:
      `<p>每日退款笔数${index===1?' · 20 日比前一天多 16 笔':''}</p><svg viewBox="0 0 385 153" role="img" aria-label="每日退款笔数 5、8、6、9、8、10、26">${bars}</svg>`}
    <div class="demo-controls">${index===2?'<button class="interrupt">模拟筛选无结果</button>':''}
    <button class="continue">${['查看退款趋势','查看 20 日明细','返回总览'][index]} →</button></div></div>`;
}

function assistant(index) {
  return `<div class="panel">
    <div class="panel-title"><strong>✦　设计助手</strong><small>新对话</small></div>
    <p class="prompt">帮我检查会员领取页，用三条建议说明如何减少误操作。</p>
    ${[
      '<h3>还可以补充什么？</h3><p>提供页面截图、会员类型和领取限制，方便逐项核对。</p>',
      interrupted?'<h3>已停止生成</h3><p>原问题已保留。可以继续本次检查，或返回第一步。</p>':
        '<h3>正在检查领取条件…</h3><p>✓ 已提取操作步骤</p><p>◉ 核对按钮与结果反馈</p><p>○ 整理改进建议</p>',
      '<h3>建议先检查这三处</h3><ol><li>在按钮旁说明有效期。</li><li>提交后显示处理中，避免重复点击。</li><li>成功后提供查看记录的入口。</li></ol><p>组件参考 · 操作结果　｜　实际流程待验证</p>'
    ][index]}
    <div class="demo-controls">${index===1 && !interrupted?'<button class="interrupt">停止生成</button>':''}
    ${interrupted?'<button class="recover">继续生成</button>':`<button class="continue">${['模拟提问','查看示例结果','重新演示'][index]} →</button>`}</div></div>`;
}

function membership(index) {
  if (interrupted) return `<div class="panel">
    <div class="panel-title"><strong>我的会员</strong><small>会员中心</small></div>
    <div class="pass"><small>设计课程体验券</small><strong>领取结果待确认</strong></div>
    <p>请求超时，暂时无法确认是否领取成功。请先查询记录，避免重复领取。</p>
    <button class="continue">模拟查询领取结果</button></div>`;
  return `<div class="panel">
    <div class="panel-title"><strong>我的会员</strong><small>会员中心</small></div>
    <div class="pass"><small>年度会员</small><strong>${['1 项权益可领','确认领取','✓ 已领取'][index]}</strong></div>
    <h3>设计课程体验券</h3><p>${['领取后 7 天内有效','仅限指定课程，每人限领 1 次。领取后 7 天内有效。','已存入「我的权益」，7 天内可使用。'][index]}</p>
    <button class="continue">${['查看领取条件','模拟领取','重新演示'][index]}</button>
    ${index===1?'<div class="demo-controls"><button class="back">返回列表</button><button class="interrupt">模拟超时</button></div>':''}</div>`;
}

const demos={dashboard,assistant,membership};
const items=()=>study.steps.flatMap((step,index)=>step.refs.map(row=>{
  if (study.revision) return {id:row.key,title:row.caption || row.title,note:row.note,index,ref:row};
  const [id,title,note]=row;
  return {id,title,note,index,ref:catalog.references[id]};
}));
const source=item=>'/covers/'+encodeURIComponent(item.ref.id || item.id)+'?key='+encodeURIComponent(item.ref.key);
const selected=()=>picks.get(study.id);
const availableItems=()=>[...new Map(items().filter(item=>item.ref.key && item.ref.available!==false).map(item=>[item.id,item])).values()];

function unavailable(item) {
  if (study.revision) {
    for (const row of items()) if (row.id===item.id) row.ref.available=false;
  } else item.ref.key=null;
  selected().delete(item.id);
  if (study.revision && !interrupted) $('#mock').innerHTML=personalPanel(study.steps[stepIndex],stepIndex);
  if (detail.open) detail.close();
  renderReferences();
}

function updateSelection() {
  const count=selected().size;
  const total=availableItems().length;
  $('#prepare').disabled=!count || saving;
  $('#prepare').textContent=count?'加入灵感板 · '+count:'加入灵感板';
  $('#select-all').disabled=!total;
  $('#select-all').textContent=count===total && count?'清空选择':'全选专题 '+total+' 张';
  for (const button of document.querySelectorAll('[data-pick]')) {
    const picked=selected().has(button.dataset.pick);
    button.setAttribute('aria-pressed',String(picked));
    button.textContent=picked?'✓ 已选':'＋ 选图';
  }
  if (focused) $('#toggle').textContent=selected().has(focused.id)?'取消选图':'＋ 选入本专题';
}

function toggle(item) {
  if (!item.ref.key || item.ref.available===false) return;
  if (selected().has(item.id)) selected().delete(item.id);
  else selected().add(item.id);
  updateSelection();
}

function renderReferences() {
  const rows=items().filter(item=>item.index===stepIndex);
  const usable=item=>item.ref.key && item.ref.available!==false;
  $('#count').textContent=rows.filter(usable).length+' 张可用';
  $('#examples').innerHTML=rows.map(item=>`<article>
    ${usable(item)?`<button class="picture" data-open="${html(item.id)}" aria-label="放大查看 ${html(item.ref.title)}"><img src="${html(source(item))}" alt="${html(item.ref.title)}"></button>`:'<span class="missing">原图缺失或已变化</span>'}
    <div><small>${html(kinds[item.ref.kind])} · ${html(item.ref.title)}</small>
    <h3>${html(item.title)}</h3><p>${html(item.note)}</p>
    <button class="pick-ref" data-pick="${html(item.id)}" ${usable(item)?'':'disabled'}></button></div>
  </article>`).join('') || '<p class="no-refs">这一步还没有参考图。编辑专题即可从画廊添加。</p>';
  updateSelection();
}

function move(index, focus=false, exception=false) {
  stepIndex=index;
  interrupted=exception;
  const step=study.steps[index];
  history.replaceState(null,'','/studies?id='+study.id+'&step='+(index+1));
  $('#steps').innerHTML=study.steps.map((entry,position)=>
    `<button data-step="${position}" aria-pressed="${index===position}">${position+1}　${html(entry.title)}</button>`).join('');
  $('#question').textContent=step.question;
  $('#advice').textContent=step.advice;
  $('#mock').innerHTML=study.revision?personalPanel(step,index):demos[study.id](index);
  if (interrupted && !study.revision) {
    $('#question').textContent='异常后怎样继续？';
    $('#advice').textContent={
      dashboard:'保留用户刚查过的日期，只清除导致空结果的订单号和状态，减少重复操作。',
      assistant:'明确告知已停止，并保留原问题。继续生成时回到中断步骤，避免重复输入。',
      membership:'超时后保留领取记录的查询入口。先核对结果，再决定是否允许重试。'
    }[study.id];
  }
  renderReferences();
  if (focus) $('#steps [aria-pressed=true]').focus({preventScroll:true});
}

function openStudy(entry,index=0) {
  study=entry;
  focused=null;
  if (!picks.has(entry.id)) picks.set(entry.id,new Set());
  for (const button of $('#switcher').children) button.setAttribute('aria-pressed',String(button.dataset.study===entry.id));
  $('#saved').hidden=true;
  $('#mine').value=entry.revision?entry.id:'';
  $('#edit-study').hidden=!entry.revision;
  $('#copy-study').textContent=entry.revision?'复制专题':'复制为我的专题';
  $('#stage').className=entry.revision?'personal':entry.id;
  $('.stamp').textContent=entry.revision?'步骤预览 · 仅本机可见':'原创示例 · 模拟数据';
  $('#serial').textContent=entry.revision?['我的专题',directions[entry.direction],entry.subtitle && entry.title].filter(Boolean).join('　/　'):'专题 0'+(catalog.studies.indexOf(entry)+1)+'  /  '+entry.title;
  $('#subtitle').textContent=entry.subtitle || entry.title;
  $('#study-goal').hidden=!entry.revision || !entry.goal;
  $('#study-goal').textContent=entry.goal;
  $('#check').hidden=!entry.check;
  $('#check').textContent='待验证　'+entry.check;
  $('#browse').href=entry.direction?'/gallery?direction='+entry.direction:'/gallery';
  $('#study').hidden=false;
  document.title=entry.title+' · 设计专题 · RainDesign';
  move(index);
}

$('#switcher').onclick=event=>{
  const button=event.target.closest('[data-study]');
  if (button) openStudy(catalog.studies.find(entry=>entry.id===button.dataset.study));
};
$('#steps').onclick=event=>{
  const button=event.target.closest('[data-step]');
  if (button) move(Number(button.dataset.step),true);
};
$('#mock').onclick=event=>{
  if (event.target.matches('.interrupt,.recover')) {
    move(stepIndex,false,!interrupted);
    $('#mock :is(.recover,.continue,.interrupt)').focus({preventScroll:true});
    return;
  }
  if (event.target.matches('.continue,.back')) move(event.target.matches('.back')?0:(stepIndex+1)%study.steps.length,true);
};
$('#examples').addEventListener('error',event=>{
  const button=event.target.closest('[data-open]');
  if (button?.isConnected) unavailable(items().find(item=>item.id===button.dataset.open));
},true);
$('#examples').onclick=event=>{
  const button=event.target.closest('button');
  if (!button) return;
  const item=items().find(row=>row.index===stepIndex && row.id===(button.dataset.open || button.dataset.pick));
  if (button.dataset.pick) return toggle(item);
  focused=item;
  $('#toggle').hidden=false;
  $('#image-title').textContent=item.ref.title;
  $('#observation').textContent='截图观察　'+(item.ref.observation || '暂无标注');
  $('#interpret').textContent='借鉴建议　'+item.note;
  $('#original').alt=item.ref.title;
  $('#original').onerror=()=>{if (detail.open) unavailable(item);};
  $('#original').src=source(item);
  updateSelection();
  detail.showModal();
};
$('#dismiss').onclick=()=>detail.close();
$('#toggle').onclick=()=>toggle(focused);
$('#select-all').onclick=()=>{
  const available=availableItems();
  if (selected().size===available.length) selected().clear();
  else available.forEach(item=>selected().add(item.id));
  updateSelection();
};

function destination() {
  return projects.find(project=>project.id===$('#destination').value);
}

function updatePreview() {
  const project=destination();
  $('#project-fields').hidden=Boolean(project);
  $('#project-name').required=!project;
  let added=0;
  for (const line of $('#chosen').children) {
    const exists=project?.keys.includes(line.dataset.key);
    const box=line.querySelector('input');
    box.disabled=Boolean(exists);
    line.querySelector('textarea').disabled=Boolean(exists) || !box.checked;
    line.querySelector('small').hidden=!exists;
    if (!exists && box.checked) added++;
  }
  const over=(project?.keys.length || 0)+added>100;
  $('#summary').textContent=over?'超过 100 张上限':`新增 ${added} 张 · ${project?'保留原项目内容':'按步骤保存，可在板内修改'}`;
  const tooLong=Array.from($('#chosen textarea')).some(field=>!field.disabled && field.value.length>1000);
  if (tooLong) $('#summary').textContent='同图笔记合并后超过 1000 字，请精简或取消勾选。';
  $('#confirm').disabled=!added || over || tooLong;
}

$('#destination').onchange=updatePreview;
$('#chosen').oninput=updatePreview;
$('#chosen').onchange=event=>{
  if (event.target.matches('input')) updatePreview();
};
$('#prepare').onclick=async()=>{
  if (!selected().size || saving) return;
  $('#error').hidden=$('#warning').hidden=true;
  $('#prepare').disabled=true;
  $('main').inert=true;
  try {
    projects=(await request('/api/boards')).boards;
    $('#destination').innerHTML='<option value="">新建灵感板</option>'+projects.map(project=>
      `<option value="${html(project.id)}">${html(project.name)}</option>`).join('');
    $('#project-name').value=study.title;
    $('#goal').value=study.goal;
    $('#questions').value=study.check?'专题建议，待验证。'+study.check:'';
    const grouped=new Map();
    for (const item of items()) {
      if (!selected().has(item.id)) continue;
      if (!grouped.has(item.id)) grouped.set(item.id,{...item,notes:[]});
      grouped.get(item.id).notes.push(study.steps[item.index].title+' · '+item.title+(item.note?'（建议）'+item.note:''));
    }
    $('#chosen').innerHTML=[...grouped.values()].map(item=>
      `<div data-key="${html(item.ref.key)}"><img src="${html(source(item))}" alt="">
        <div><label><input type="checkbox" checked>${html(item.ref.title)}</label><small hidden> · 已在板中，保留原笔记</small>
        <textarea aria-label="${html(item.ref.title)} 借鉴点" rows="2">${html(item.notes.join('\n'))}</textarea></div></div>`).join('');
    updatePreview();
    review.showModal();
  } catch(error) {
    $('#error').hidden=false;
    $('#error').textContent=error.message;
  } finally {
    $('main').inert=false;
    updateSelection();
  }
};
$('#cancel').onclick=()=>review.close();
review.oncancel=event=>{if(saving)event.preventDefault();};
$('#create').onsubmit=async event=>{
  event.preventDefault();
  if (saving || $('#confirm').disabled) return;
  const project=destination();
  const body=project?{action:'append',id:project.id,revision:project.revision}:
    {action:'create',name:$('#project-name').value,goal:$('#goal').value,notes:$('#questions').value};
  body.items=Array.from($('#chosen').children).filter(line=>!line.querySelector('textarea').disabled)
    .map(line=>({key:line.dataset.key,note:line.querySelector('textarea').value}));
  saving=review.inert=true;
  try {
    const result=await request('/api/boards',body);
    selected().clear();
    review.close();
    $('#saved').innerHTML=`已加入 ${result.added} 张　<a href="/boards?id=${result.id}">打开灵感板，比较或导出 ↗</a>`;
    $('#saved').hidden=false;
    $('#saved a').focus();
  } catch(error) {
    $('#warning').hidden=false;
    $('#warning').textContent=error.message;
  } finally {
    saving=review.inert=false;
    updateSelection();
  }
};

async function start() {
  try {
    token=(await request('/api/session')).token;
    catalog=await request('/api/studies');
    $('#switcher').innerHTML=catalog.studies.map(entry=>`<button data-study="${html(entry.id)}">${html(entry.title)}</button>`).join('');
    const entry=catalog.studies.find(item=>item.id===params.get('id')) || catalog.studies[0];
    const position=Number(params.get('step'))-1;
    if (!/^[0-9a-f]{32}$/.test(params.get('id'))) openStudy(entry,Number.isInteger(position) && entry.steps[position]?position:0);
    await initEditor(params.get('id'),position);
    if (params.get('new')==='1' && !params.has('id')) begin('new');
  } catch(error) {
    $('#error').hidden=false;
    $('#error').textContent=error.message+' 请检查本机服务并刷新。';
  }
}
start();
