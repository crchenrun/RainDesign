const editor=$('#editor'), picker=$('#picker'), sheet=$('#sheet');
let directions={}, personalStudies=[], draft, activeStep, changed=false, writing=false, previewing=false;
let galleryImages=[], pendingImages=new Map();

function personalPanel(step,index) {
  const next=index+1<study.steps.length?'下一步 →':'回到第一步';
  const first=step.refs[0]?.available?step.refs[0]:null;
  const cover=first?`<img src="${html(source({ref:first}))}" alt="${html(first.title)}">`:'';
  return `<div class="panel">
    <div class="panel-title"><strong>${html(step.title)}</strong><small>${index+1} / ${study.steps.length}</small></div>
    ${interrupted?`<div class="exception"><strong>${html(step.exception)}</strong><p>${html(step.reason)}</p></div>
      <button class="recover">${html(step.recovery || '返回本步')}</button>`:
      `${cover || (step.refs.length?'<p>本步主图已失效，请重新选图。</p>':'<p>本步尚无配图</p>')}
      <div class="demo-controls">${step.exception?'<button class="interrupt">查看异常状态</button>':''}
      ${study.steps.length>1?`<button class="continue">${next}</button>`:''}</div>`}
  </div>`;
}

function renderMine() {
  $('#mine').innerHTML=`<option disabled value="">我的专题 · ${personalStudies.length}</option>`+
    personalStudies.map(entry=>`<option value="${html(entry.id)}">${html(entry.title)}</option>`).join('');
  $('#mine').disabled=!personalStudies.length;
  $('#mine').value=study?.revision?study.id:'';
}

async function loadPersonal(id,position=0) {
  $('main').inert=true;
  $('#error').hidden=true;
  try {
    const entry=await request('/api/my-studies?id='+encodeURIComponent(id));
    picks.delete(id);
    openStudy(entry,Number.isInteger(position) && entry.steps[position]?position:0);
  } catch (error) {
    if (!study) openStudy(catalog.studies[0]);
    $('#mine').value=study.revision?study.id:'';
    $('#error').hidden=false;
    $('#error').textContent=error.message;
  } finally {
    $('main').inert=false;
  }
}

async function initEditor(id,position) {
  const index=await request('/api/my-studies');
  directions=index.directions;
  personalStudies=index.studies;
  renderMine();
  $('#study-tools').hidden=false;
  if (/^[0-9a-f]{32}$/.test(id)) await loadPersonal(id,position);
}

function blankStep() {
  return {title:'',question:'',advice:'',exception:'',reason:'',recovery:'',refs:[]};
}

function copyTemplate(entry) {
  const branches={
    dashboard:[2,'没有符合条件的订单','保留日期，只清除订单号和状态。','清除筛选'],
    assistant:[1,'已停止生成','保留原问题，允许从中断位置继续。','继续生成'],
    membership:[1,'领取结果待确认','先查询领取记录，避免重复领取。','返回确认页']
  };
  const [position,exception,reason,recovery]=branches[entry.id];
  entry.steps=entry.steps.map((step,index)=>({
    ...blankStep(),...step,...(index===position?{exception,reason,recovery}:{}),
    refs:step.refs.map(([id,caption,note])=>{
      const ref=catalog.references[id];
      return {...ref,id,caption,note,available:Boolean(ref.key)};
    })
  }));
}

function markChanged() {
  changed=true;
  $('#dirty').textContent='有未保存的改动';
}

function makeCopy() {
  delete draft.id;
  delete draft.revision;
  draft.title=Array.from(draft.title).slice(0,70).join('')+' · 副本';
  markChanged();
}

function begin(mode) {
  changed=previewing=false;
  $('#editor-error').hidden=true;
  $('#dirty').textContent='仅保存在本机';
  if (mode==='new') {
    draft={title:'',subtitle:'',goal:'',check:'',direction:'',steps:[blankStep()]};
  } else {
    draft=structuredClone(study);
    if (!draft.revision) copyTemplate(draft);
    if (mode==='copy') makeCopy();
  }
  editor.showModal();
  $('#outline').scrollTo(0,0);
  $('#sequence').scrollLeft=0;
  showSheet(mode==='edit'?stepIndex:-1);
}

function closeEditor() {
  if (writing || (changed && !confirm('放弃未保存的专题改动？'))) return;
  changed=false;
  draft=null;
  editor.close();
}

function field(label,key,value,limit,rows=0,hint='') {
  const attrs=`data-field="${key}" maxlength="${limit}" placeholder="${html(hint)}"`;
  return `<label class="field">${label}${rows?
    `<textarea ${attrs} rows="${rows}">${html(value)}</textarea>`:
    `<input ${attrs} value="${html(value)}">`}</label>`;
}

function directionOptions(current='') {
  return '<option value="">全部方向</option>'+Object.entries(directions).map(([key,label])=>
    `<option value="${key}" ${key===current?'selected':''}>${html(label)}</option>`).join('');
}

function metadata() {
  return `<h3>专题信息</h3>
    <div class="meta-fields">${field('专题名称 *','title',draft.title,80,0,'如：会员权益领取')}
    <label class="field">参考方向<select data-field="direction">${directionOptions(draft.direction)}</select></label></div>
    ${field('副标题','subtitle',draft.subtitle,160,0,'用一句话概括体验流程')}
    ${field('设计目标','goal',draft.goal,1000,3,'谁在什么场景下要完成什么任务？')}
    ${field('待验证问题','check',draft.check,2000,3,'哪些假设还需要在真实使用中确认？')}
    <button class="button secondary" data-go="0">编排第一步 →</button>`;
}

function orderButtons(index,length,what) {
  return `<div class="ordering">
    <button data-change="-1" aria-label="上移${what}" ${index===0?'disabled':''}>↑</button>
    <button data-change="1" aria-label="下移${what}" ${index===length-1?'disabled':''}>↓</button>
    <button data-change="remove" aria-label="移除${what}" ${what==='步骤' && length===1?'disabled':''}>移除</button>
  </div>`;
}

function thumbnail(ref) {
  return ref.available?`<button class="zoom-ref" data-zoom="${html(ref.key)}" aria-label="放大查看 ${html(ref.title)}"><img alt="${html(ref.title)}" src="${html(source({ref}))}"></button>`:'<span class="missing">原图不可用</span>';
}

function zoomReference(button) {
  const step=draft.steps[Number(button.closest('[data-preview]')?.dataset.preview ?? activeStep)];
  const ref=step.refs.find(row=>row.key===button.dataset.zoom);
  $('#toggle').hidden=true;
  $('#image-title').textContent=ref.title;
  $('#observation').textContent=ref.caption;
  $('#interpret').textContent=ref.note;
  $('#original').alt=ref.title;
  $('#original').onerror=()=>{
    if (detail.open) detail.close();
    problem('原图已失效，请移除后重新选图。');
  };
  $('#original').src=source({ref});
  detail.showModal();
}

function stepForm(step) {
  return `<div class="section-title"><h3>步骤 ${activeStep+1}</h3>${orderButtons(activeStep,draft.steps.length,'步骤')}</div>
    ${field('步骤名称 *','title',step.title,60,0,'如：确认领取条件')}
    ${field('设计问题','question',step.question,300,0,'此时用户最想知道什么？')}
    ${field('设计思路','advice',step.advice,1500,2,'界面如何帮助用户做决定？')}
    <div class="section-title"><h3>参考图与借鉴点 · ${step.refs.length}</h3>
      <button class="button secondary" id="choose-images" ${room()<=0?'disabled':''}>＋ 选图</button></div>
    ${step.refs.map((ref,index)=>`<div class="edit-ref" data-ref="${index}">
      <div>${thumbnail(ref)}<small>${html(ref.title)}</small>${orderButtons(index,step.refs.length,'参考图')}</div>
      <div>${field('借鉴标题','caption',ref.caption,80,0,'如：状态反馈')}
      ${field('借鉴点','note',ref.note,800,2,'这张图的哪一处值得借鉴？')}</div>
    </div>`).join('') || '<p class="no-refs">从画廊选图，第一张会作为这一步的主图。</p>'}
    <div class="branch"><h3>异常状态</h3>
      <div class="meta-fields">${field('异常名称','exception',step.exception,120,0,'如：请求超时')}
      ${field('返回本步的按钮文案','recovery',step.recovery,80,0,'返回本步')}</div>
      ${field('原因与应对','reason',step.reason,800,2,'解释发生了什么，以及如何继续。')}
    </div>`;
}

function outline() {
  $('#overview').setAttribute('aria-pressed',String(!previewing && activeStep===-1));
  $('#sequence').innerHTML=draft.steps.map((step,index)=>`<button data-go="${index}" aria-pressed="${!previewing && activeStep===index}">
    <span>${String(index+1).padStart(2,'0')}</span><b>${html(step.title || '未命名步骤')}</b><small>${step.refs.length} 图</small></button>`).join('');
  $('#add-step').disabled=draft.steps.length>=20;
}

function summary() {
  return `<h3>${html(draft.title || '未命名专题')}</h3><p>${html(draft.subtitle)}</p><p>${html(draft.goal)}</p>
    ${draft.steps.map((step,index)=>`<section class="preview-step" data-preview="${index}">
      <button data-go="${index}">${index+1}　${html(step.title || '未命名步骤')}　↗</button>
      <h4>${html(step.question)}</h4><p>${html(step.advice)}</p>
      ${step.refs.map(ref=>`<div>${thumbnail(ref)}<p><strong>${html(ref.caption || ref.title)}</strong><br>${html(ref.note)}</p></div>`).join('')}
      ${step.exception?`<p class="exception">异常 · ${html(step.exception)}<br>${html(step.reason)} → ${html(step.recovery || '返回本步')}</p>`:''}
    </section>`).join('')}${draft.check?`<p>待验证　${html(draft.check)}</p>`:''}`;
}

function showSheet(index,preview=false) {
  activeStep=index;
  previewing=preview;
  $('#editor-title').textContent=preview?'专题预览':draft.id?'编辑专题':'新建专题';
  $('#remove-study').hidden=$('#save-copy').hidden=!draft.id;
  $('#preview-study').textContent=preview?'返回编辑':'预览';
  outline();
  sheet.innerHTML=preview?summary():index===-1?metadata():stepForm(draft.steps[index]);
  sheet.scrollTop=0;
  if (preview) $('#preview-study').focus();
  else sheet.querySelector('[data-field]').focus({preventScroll:true});
  $('#sequence [aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});
}

function changeOrder(button) {
  const block=button.closest('[data-ref]');
  const rows=block?draft.steps[activeStep].refs:draft.steps;
  const from=block?Number(block.dataset.ref):activeStep;
  const removing=button.dataset.change==='remove';
  if (removing && !confirm(block?'从本步移除这张图及借鉴点？原图仍在画廊。':'移除此步骤和其中的全部笔记？')) return;
  const to=removing?Math.min(from,rows.length-2):from+Number(button.dataset.change);
  const [row]=rows.splice(from,1);
  if (!removing) rows.splice(to,0,row);
  markChanged();
  showSheet(block?activeStep:to);
  if (block) (sheet.querySelector(`[data-ref="${to}"] input`) || $('#choose-images')).focus();
}

sheet.oninput=event=>{
  const field=event.target.dataset.field;
  if (!field) return;
  const block=event.target.closest('[data-ref]');
  const step=draft.steps[activeStep];
  const target=block?step.refs[Number(block.dataset.ref)]:step || draft;
  target[field]=event.target.value;
  $('#editor-error').hidden=true;
  markChanged();
  if (field==='title' && step) $('#sequence').children[activeStep].querySelector('b').textContent=step.title || '未命名步骤';
};
editor.onclick=event=>{
  const button=event.target.closest('button');
  if (!button || writing) return;
  if (button.dataset.go!==undefined) showSheet(Number(button.dataset.go));
  if (button.dataset.change) changeOrder(button);
  if (button.dataset.zoom) zoomReference(button);
  if (button.id==='choose-images') chooseImages();
};
$('#overview').onclick=()=>showSheet(-1);
$('#add-step').onclick=()=>{
  draft.steps.push(blankStep());
  markChanged();
  showSheet(draft.steps.length-1);
};
$('#preview-study').onclick=()=>showSheet(activeStep,!previewing);
$('#save-copy').onclick=()=>{$('#editor-error').hidden=true;makeCopy();showSheet(-1);};
$('#mine').onchange=event=>loadPersonal(event.target.value);
$('#new-study').onclick=()=>begin('new');
$('#copy-study').onclick=()=>begin('copy');
$('#edit-study').onclick=()=>begin('edit');
$('#leave-editor').onclick=closeEditor;
editor.oncancel=event=>{event.preventDefault();closeEditor();};
window.addEventListener('beforeunload',event=>{
  if (changed || writing) {event.preventDefault();event.returnValue=true;}
});

function room() {
  return Math.min(12-draft.steps[activeStep].refs.length,100-draft.steps.reduce((sum,step)=>sum+step.refs.length,0));
}

function renderGallery() {
  const terms=$('#image-query').value.toLowerCase().trim().split(/\s+/);
  const direction=directions[$('#image-direction').value];
  const current=new Set(draft.steps[activeStep].refs.map(ref=>ref.key));
  const filtered=galleryImages.filter(image=>{
    if (direction && !image.labels.directions?.includes(direction)) return false;
    const text=[image.title,image.url,kinds[image.kind],...Object.values(image.labels),...image.resources.map(row=>row.title)].join(' ').toLowerCase();
    return terms.every(term=>text.includes(term));
  });
  $('#pick-list').innerHTML=filtered.map(image=>`<button data-image="${html(image.image_key)}">
    <img loading="lazy" src="${html(source({ref:{id:image.id,key:image.image_key}}))}" alt="">
    <b>${html(image.title)}</b><small>${html(image.labels.page_type || kinds[image.kind])}</small><span></span>
    </button>`).join('') || '<p class="no-refs">没有匹配的参考图，请更换关键词或方向。</p>';
  $('#pick-list').scrollTop=0;
  updatePicker(current);
}

function updatePicker(current=new Set(draft.steps[activeStep].refs.map(ref=>ref.key))) {
  for (const button of $('#pick-list').children) {
    const key=button.dataset.image;
    if (!key) continue;
    const selected=pendingImages.has(key);
    button.setAttribute('aria-pressed',String(selected));
    button.disabled=current.has(key) || (!selected && pendingImages.size>=room());
    button.querySelector('span').textContent=current.has(key)?'已添加':selected?[...pendingImages.keys()].indexOf(key)+1:'＋';
  }
  $('#apply-pick').disabled=!pendingImages.size;
  $('#pick-status').textContent=`已选 ${pendingImages.size} / ${room()} 张 · 按选择顺序添加`;
}

async function chooseImages() {
  pendingImages.clear();
  $('#image-query').value='';
  $('#image-direction').innerHTML=directionOptions();
  $('#apply-pick').disabled=true;
  $('#pick-list').textContent='正在读取本机画廊…';
  $('#pick-status').textContent='';
  picker.showModal();
  $('#image-query').focus();
  galleryImages=[];
  try {
    const response=await request('/api/gallery');
    if (!picker.open) return;
    galleryImages=response.images;
    renderGallery();
  } catch(error) {
    $('#pick-list').textContent=error.message;
  }
}

$('#image-query').oninput=renderGallery;
$('#image-direction').onchange=renderGallery;
$('#pick-list').onclick=event=>{
  const key=event.target.closest('button')?.dataset.image;
  if (!key) return;
  if (pendingImages.has(key)) pendingImages.delete(key);
  else pendingImages.set(key,galleryImages.find(image=>image.image_key===key));
  updatePicker();
};
$('#cancel-pick').onclick=()=>picker.close();
$('#apply-pick').onclick=()=>{
  const refs=draft.steps[activeStep].refs;
  const start=refs.length;
  for (const image of pendingImages.values()) {
    refs.push({key:image.image_key,id:image.id,title:image.title,available:true,kind:image.kind,caption:'',note:''});
  }
  picker.close();
  markChanged();
  showSheet(activeStep);
  sheet.querySelector(`[data-ref="${start}"] input`).focus();
};

function problem(message) {
  $('#editor-error').hidden=false;
  $('#editor-error').textContent=message;
}

function validateDraft() {
  if (!draft.title.trim()) {
    showSheet(-1);
    return problem('请填写专题名称。');
  }
  for (const [index,step] of draft.steps.entries()) {
    if (!step.title.trim()) {
      showSheet(index);
      return problem('请填写第 '+(index+1)+' 步名称。');
    }
    if (!step.exception.trim() && (step.reason.trim() || step.recovery.trim())) {
      showSheet(index);
      $('[data-field="exception"]').focus();
      return problem('请填写异常名称。');
    }
    if (!draft.id && step.refs.some(ref=>!ref.available)) {
      showSheet(index);
      return problem('副本中有不可用的参考图，请移除后重新选择。');
    }
  }
  return true;
}

async function persist(deleting=false) {
  if (writing) return;
  $('#editor-error').hidden=true;
  if (deleting) {
    if (!confirm('永久删除「'+study.title+'」及其专题笔记？画廊和灵感板不受影响。')) return;
  } else if (!validateDraft()) return;
  const body=deleting?{action:'delete',id:draft.id,revision:draft.revision,confirm:true}:{
    ...draft,action:draft.id?'edit':'create',
    steps:draft.steps.map(step=>({...step,refs:step.refs.map(({key,caption,note})=>({key,caption,note}))}))
  };
  writing=editor.inert=true;
  try {
    const result=await request('/api/my-studies',body);
    const id=deleting?draft.id:result.id;
    personalStudies=personalStudies.filter(entry=>entry.id!==id);
    if (!deleting) personalStudies.unshift({id,title:result.title});
    picks.delete(id);
    changed=false;
    draft=null;
    editor.close();
    renderMine();
    openStudy(deleting?catalog.studies[0]:result,deleting?0:Math.max(0,activeStep));
    toast(deleting?'已删除专题':'专题已保存在本机');
    $('#error').hidden=true;
    (deleting?$('#new-study'):$('#edit-study')).focus();
  } catch(error) {
    problem(error.message);
  } finally {
    writing=editor.inert=false;
  }
}
$('#save-study').onclick=()=>persist();
$('#remove-study').onclick=()=>persist(true);
editor.onkeydown=event=>{
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase()==='s') {
    event.preventDefault();
    persist();
  }
};
