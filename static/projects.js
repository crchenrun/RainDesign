const projectApi='/api/tasks/projects';
const stages={active:'进行中',review:'待验证',archived:'已归档'};
const taskParam=new URLSearchParams(location.search).get('id');
let courseTask=lessonGuide.current();
const withLesson=url=>courseTask?url+'&'+courseTask.suffix:url;
const projectURL=id=>'/projects?id='+encodeURIComponent(id);
const projectDetail=id=>request(projectApi+'?id='+encodeURIComponent(id));
const storeDialog=$('#store-project');
let activeProject, projects=[], projectDirty=false, savingProject=false, storeRun=0;
const pendingRemoval=new Set();
const storedRefs=new Set();

function listProjects() {
  const term=$('#project-filter').value.trim().normalize('NFKC').toLowerCase();
  const stage=$('#stage-filter').value;
  const items=projects.filter(item=>(!stage || stage===item.stage) &&
    (item.title+' '+item.query).normalize('NFKC').toLowerCase().includes(term));
  $('#project-list').innerHTML=items.map(item=>`<a class="project-entry" href="${projectURL(item.id)}">
    <span class="stage ${item.stage}">${stages[item.stage]}</span>
    <div><strong>${html(item.title)}</strong>${item.title!==item.query?`<small>${html(item.query)}</small>`:''}</div>
    <small>${item.count} 项参考</small><small>${new Date(item.updated).toLocaleDateString('zh-CN')}</small><span>↗</span></a>`).join('') ||
    (projects.length?'<p class="no-match">未找到任务，请试试其他名称或状态。</p>':
      '<section class="empty-project"><h2>从一次检索开始</h2><p>打开设计任务检索，选择参考图或案例，点击「存入任务」。也可以只保存检索条件，稍后补充参考。</p><a class="button secondary" href="/tasks">去找参考</a></section>');
}
$('#project-filter').oninput=$('#stage-filter').onchange=listProjects;

async function openWorkspace() {
  document.title='任务工作台 · RainDesign';
  $('.skip-link').href='#workspace-title';
  $('.skip-link').textContent='跳至任务工作台';
  $('#workspace').hidden=false;
  $('#project-index').hidden=Boolean(taskParam);
  if (!taskParam) {
    projects=(await request(projectApi)).projects;
    listProjects();
    if (!projects.length) {
      $('#project-index .project-filters').hidden=true;
      $('#empty-examples').append($('#examples'));
      examples((await request('/api/studies')).references);
      $('#examples').onclick=event=>{
        const button=event.target.closest('[data-example]');
        if (button) location.assign('/tasks?example='+button.dataset.example);
      };
      $('#empty-examples').hidden=false;
    }
    return;
  }
  renderProject(await projectDetail(taskParam));
}

function renderProject(doc) {
  activeProject=doc;
  pendingRemoval.clear();
  $('#project-detail').hidden=false;
  $('#workspace-title').textContent=$('#project-title').value=doc.title;
  $('#project-stage').value=doc.stage;
  $('#decision').value=doc.decision;
  $('#questions').value=doc.questions;
  $('#supplement').hidden=doc.stage==='archived';
  $('#supplement').href=withLesson('/tasks?project='+doc.id);
  $('#original-task').textContent='原检索 · '+doc.query+(doc.strict?' · 严格匹配':'');
  const stale=doc.items.filter(row=>!row.available).length;
  $('#invalid-refs').hidden=!stale;
  $('#invalid-refs').textContent=stale+' 项参考已更新、撤回或失效，不会进入参考包。请移除后重新检索。';
  $('#ref-count').textContent=doc.items.length+' / 24';
  $('#project-refs').innerHTML=doc.items.map((row,index)=>{
    const image=row.covers?.[0];
    const title=html(row.title);
    const label=row.available?`<a class="ref-title" href="${html(row.href)}" target="_blank" rel="noopener">${title} ↗</a>`:`<strong>${title}</strong>`;
    const extract=row.available && row.group==='images'?
      `<a class="extract" target="_blank" rel="noopener" href="/knowledge?project=${doc.id}&amp;revision=${doc.revision}&amp;item=${index}">提炼知识卡 ↗</a>`:'';
    return `<article class="reference-row${row.available?'':' stale'}">
      ${image?`<a href="${html(row.href)}" aria-label="查看 ${title}" class="ref-image" target="_blank" rel="noopener">${picture(image)}</a>`:''}
      <div><small>${names[row.group]}${row.available?'':' · 待复核'}</small>${label}
      <small>来自「${html(row.origin.query)}」${row.origin.strict?' · 严格匹配':''}</small>
      ${row.available?reason(row):''}${extract}</div>
      <button class="drop-ref" data-index="${index}" aria-pressed="false">移除</button></article>`;
  }).join('') || '<p class="no-match">已保存检索条件。点击「补充参考」选择图片、案例、网站或已确认原则。</p>';
  projectState();
}

function projectState() {
  const doc=activeProject;
  projectDirty=Boolean(pendingRemoval.size || $('#project-title').value!==doc.title ||
    $('#project-stage').value!==doc.stage || $('#decision').value!==doc.decision || $('#questions').value!==doc.questions);
  $('#save-hint').textContent=projectDirty?'尚未保存'+(pendingRemoval.size?' · 将移除 '+pendingRemoval.size+' 项':'')+'。保存后可继续补充、提炼或导出。':
    '已保存 · '+new Date(doc.updated).toLocaleString('zh-CN');
  $('#undo-project').disabled=$('#update-project').disabled=!projectDirty;
  $('#project-preview').disabled=projectDirty || !doc.items.some(item=>item.available);
  $('#supplement').hidden=projectDirty || doc.stage==='archived';
  for (const link of document.querySelectorAll('.extract')) link.hidden=projectDirty || link.closest('article').classList.contains('removing');
}

$('#jump-notes').onclick=()=>{
  $('#decision').focus({preventScroll:true});
  $('#project-editor').scrollIntoView({block:'start'});
};
$('#project-editor').oninput=projectState;
$('#project-refs').onclick=event=>{
  const button=event.target.closest('button[data-index]');
  if (!button || savingProject) return;
  const key=activeProject.items[Number(button.dataset.index)].id;
  const remove=!pendingRemoval.has(key);
  if (remove) pendingRemoval.add(key);
  else pendingRemoval.delete(key);
  button.textContent=remove?'撤销':'移除';
  button.setAttribute('aria-pressed',String(remove));
  button.closest('article').classList.toggle('removing',remove);
  projectState();
};
$('#undo-project').onclick=()=>{
  if (confirm('放弃本次未保存的修改？')) renderProject(activeProject);
};
$('#project-editor').onsubmit=async event=>{
  event.preventDefault();
  if (!projectDirty || savingProject) return;
  const doc=activeProject;
  const fields={title:$('#project-title').value,stage:$('#project-stage').value,
    decision:$('#decision').value,questions:$('#questions').value};
  savingProject=true;
  $('#project-editor').inert=true;
  $('#save-hint').textContent='正在保存…';
  try {
    const saved=await request(projectApi,{action:'edit',id:doc.id,revision:doc.revision,...fields,remove:[...pendingRemoval]});
    renderProject({...doc,...fields,...saved,decision:fields.decision.trim(),questions:fields.questions.trim(),
      items:doc.items.filter(row=>!pendingRemoval.has(row.id))});
    toast('已保存任务');
  } catch(error) {
    $('#save-hint').textContent=error.message;
  } finally {
    savingProject=false;
    $('#project-editor').inert=false;
  }
};
window.addEventListener('beforeunload',event=>{
  if (projectDirty || savingProject) {
    event.preventDefault();
    event.returnValue=true;
  }
});

$('#project-preview').onclick=()=>{
  picked.clear();
  for (const row of activeProject.items) if (row.available) picked.set(row.id,row);
  $('#review').onclick();
};

async function resumeSearch() {
  const id=new URLSearchParams(location.search).get('project');
  if (!id) return;
  const doc=await projectDetail(id);
  for (const row of doc.items) storedRefs.add(row.id);
  $('#work-link').textContent='返回任务';
  $('#work-link').href=withLesson(projectURL(id));
  $('#query').value=doc.query;
  $('#strict').checked=doc.strict;
  await lookup();
}

function storeChoice() {
  const destination=$('#store-existing').value;
  $('#store-name-field').hidden=$('#store-name').disabled=Boolean(destination);
  $('#store-hint').textContent=destination?'保留原任务、检索条件和已有参考，仅追加本次选择。':
    '保存本次检索条件与已选参考。完整网址和图片保留在原库。';
}
$('#store-existing').onchange=storeChoice;
$('#cancel-store').onclick=()=>storeDialog.close();
storeDialog.oncancel=event=>{if (savingProject) event.preventDefault();};
storeDialog.onclose=()=>{storeRun++;};
window.addEventListener('pageshow',event=>{
  if (event.persisted && (activeProject || $('#store-form').inert || location.pathname==='/projects') &&
      !projectDirty && !savingProject) location.reload();
});
$('#save-picks').onclick=$('#save-search').onclick=async()=>{
  if (!response || storeDialog.open) return;
  const current=++storeRun;
  $('#store-error').hidden=true;
  $('#store-confirm').disabled=true;
  $('#store-brief').textContent=response.task.query+(response.task.strict?' · 严格匹配':'')+' · 已选 '+picked.size+' 项';
  $('#store-name').value=courseTask?'练习 '+String(courseTask.id).padStart(2,'0')+' · '+response.task.query:response.task.query;
  $('#store-existing').innerHTML='<option value="">新建任务</option>';
  storeChoice();
  storeDialog.showModal();
  try {
    projects=picked.size?(await request(projectApi)).projects.filter(doc=>doc.stage!=='archived'):[];
    if (current!==storeRun || !storeDialog.open) return;
    for (const doc of projects) $('#store-existing').add(new Option(doc.title+' · '+doc.count+' 项',doc.id));
    const id=new URLSearchParams(location.search).get('project');
    if (projects.some(doc=>doc.id===id)) $('#store-existing').value=id;
    storeChoice();
    $('#store-confirm').disabled=false;
  } catch(error) {
    $('#store-error').textContent=error.message;
    $('#store-error').hidden=false;
  }
};
$('#store-form').onsubmit=async event=>{
  event.preventDefault();
  if (savingProject || $('#store-confirm').disabled) return;
  const doc=projects.find(item=>item.id===$('#store-existing').value);
  const target=doc?{action:'add',id:doc.id,revision:doc.revision}:{action:'create',title:$('#store-name').value};
  const {query,strict}=response.task;
  savingProject=true;
  $('#store-form').inert=true;
  try {
    const saved=await request(projectApi,{...target,query,strict,selection:[...picked.values()].map(({id,stamp})=>({id,stamp}))});
    savingProject=false;
    location.assign(withLesson(projectURL(saved.id)));
  } catch(error) {
    $('#store-error').textContent=error.message;
    $('#store-error').hidden=false;
    savingProject=false;
    $('#store-form').inert=false;
  }
};
