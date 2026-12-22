const editor=$('#editor');
const references=$('#references');
const spread=$('#spread');
const pack=$('#package');
const selected=new Set();
let board, dirty=false, busy=false, previewRequest, generation=0;

function report(selector,message='') {
  const output=$(selector);
  output.hidden=!message;
  output.textContent=message;
  if (message) output.scrollIntoView({block:'nearest'});
}

function markDirty(value=true) {
  dirty=value;
  $('#status').textContent=value?'尚未保存':'已保存';
  $('#save').disabled=!value;
  $('#export').disabled=value || !board.items.length;
  $('#export').title=value?'请先保存修改':'';
}

function canLeave() {
  return !busy && (!dirty || confirm('有未保存的项目修改，确定放弃？'));
}

function lock(value) {
  busy=value;
  $('main').inert=value;
  $('#create').inert=value;
}

function updateSelection() {
  $('#compare').textContent='并排对比'+(selected.size?' · '+selected.size:'');
  $('#compare').disabled=selected.size<2;
  for (const checkbox of references.querySelectorAll('input')) {
    checkbox.disabled=!checkbox.checked && selected.size>=4;
  }
}

function card(item,index,compare=false) {
  const {image,title,key,note}=item;
  const labels=image?.labels || {};
  const description=[labels.style,labels.color,labels.page_type,labels.scene].filter(Boolean).join(' · ');
  const name=html(title);
  return `<article data-row="${index}">
    <div class="photo">${image?`<img src="/covers/${encodeURIComponent(image.id)}?key=${encodeURIComponent(key)}" alt="${name}" width="720" height="440" loading="lazy">`:'原图已失效 · 备注已保留'}
    ${!compare && image?`<label class="compare-pick"><input type="checkbox" aria-label="对比 ${name}" ${selected.has(key)?'checked':''}>对比</label>`:''}</div>
    <div class="caption"><small>${String(index+1).padStart(2,'0')}</small>
      <strong>${image?`<a href="${html(image.url)}" title="${html(image.url)}" target="_blank" rel="noopener noreferrer">${name} ↗</a>`:name}</strong>
      <span class="chips" aria-hidden="true"></span>
    </div>
    <div class="info">${image?html([kinds[image.kind],states[image.status],description].filter(Boolean).join(' · ')):'请移除后重新选图'}</div>
    ${compare?`<p class="observation">${html(labels.note || '暂无画廊观察')}</p>`:''}
    <textarea rows="${compare?4:2}" maxlength="1000" aria-label="${name} 的借鉴点" placeholder="记下这张图的借鉴点…">${html(note)}</textarea>
    ${compare?'':`<div class="actions">
      <button data-action="prev" aria-label="前移 ${name}" ${index?'':'disabled'}>← 前移</button>
      <button data-action="next" aria-label="后移 ${name}" ${index===board.items.length-1?'disabled':''}>后移 →</button>
      <button data-action="remove" aria-label="移除 ${name}">移除</button>
    </div>`}</article>`;
}

function render() {
  $('#count').textContent=board.items.length+' 张参考';
  $('#none').hidden=Boolean(board.items.length);
  references.innerHTML=board.items.map((item,index)=>card(item,index)).join('');
  updateSelection();
}

async function load(identity) {
  lock(true);
  report('#error');
  try {
    const {boards}=await request('/api/boards');
    $('#new').disabled=false;
    $('#projects').hidden=!boards.length;
    $('#projects').innerHTML=boards.map(project=>`<option value="${project.id}">${html(project.name)} · ${project.keys.length} 张</option>`).join('');
    const target=identity || boards[0]?.id;
    $('#welcome').hidden=Boolean(boards.length);
    editor.hidden=true;
    if (!target) {
      board=null;
      history.replaceState(null,'','/boards');
      const {images}=await request('/api/gallery?kind=site');
      $('#collage').innerHTML=images.slice(0,3).map(item=>`<img src="/covers/${encodeURIComponent(item.id)}" alt="">`).join('');
      return;
    }
    board=await request('/api/boards?id='+encodeURIComponent(target));
    $('#projects').value=board.id;
    history.replaceState(null,'','/boards?id='+board.id);
    $('#collect').href='/gallery#'+board.id;
    for (const field of ['name','goal','notes']) $('#'+field).value=board[field];
    selected.clear();
    editor.hidden=false;
    markDirty(false);
    render();
  } catch(error) {
    report('#error',error.message+' 请从导航重新打开项目灵感板。');
  } finally { lock(false); }
}

$('#projects').onchange=event=>{
  if (canLeave()) {
    dirty=false;
    load(event.target.value);
  } else $('#projects').value=board.id;
};
$('#new').onclick=()=>{
  report('#create-error');
  $('#new-name').value='';
  $('#create').showModal();
};
$('#create form').onsubmit=async event=>{
  event.preventDefault();
  if (!canLeave()) return;
  lock(true);
  try {
    const result=await request('/api/boards',{action:'create',name:$('#new-name').value,items:[]});
    $('#create').close();
    dirty=false;
    await load(result.id);
    $('#goal').focus();
  } catch(error) { report('#create-error',error.message); }
  finally { lock(false); }
};
for (const button of document.querySelectorAll('.close-button')) button.onclick=()=>button.closest('dialog').close();
$('#create').oncancel=event=>{if(busy) event.preventDefault();};
$('#delete').onclick=async()=>{
  if (busy || !confirm(`删除「${board.name}」及其全部项目笔记？未保存修改也会丢失。原图和画廊标注会保留。`)) return;
  lock(true);
  try {
    await request('/api/boards',{action:'delete',id:board.id,revision:board.revision,confirm:true});
    dirty=false;
    await load();
    toast('已删除灵感板');
  } catch(error) { report('#error',error.message); }
  finally { lock(false); }
};

$('.brief').oninput=()=>markDirty();
for (const container of [references,$('#pair')]) {
  container.addEventListener('load',event=>{
    if (event.target.matches('img')) event.target.closest('article').querySelector('.chips').innerHTML=sample(event.target).map(chip).join('');
  },true);
  container.addEventListener('error',event=>{
    if (event.target.matches('img')) event.target.replaceWith('无法显示原图，请刷新核对');
  },true);
  container.oninput=event=>{
    if (!event.target.matches('textarea')) return;
    const index=event.target.closest('article').dataset.row;
    board.items[index].note=event.target.value;
    if (container!==references) references.children[index].querySelector('textarea').value=event.target.value;
    markDirty();
  };
}
references.onchange=event=>{
  if (!event.target.matches('input')) return;
  const item=board.items[event.target.closest('article').dataset.row];
  if (event.target.checked) selected.add(item.key);
  else selected.delete(item.key);
  updateSelection();
};
references.onclick=event=>{
  const button=event.target.closest('[data-action]');
  if (!button) return;
  const action=button.dataset.action;
  const index=Number(button.closest('article').dataset.row);
  const item=board.items[index];
  let target=index;
  if (action==='remove') {
    if (!confirm(`移除「${item.title}」和它的项目备注？保存后生效，原图保留。`)) return;
    selected.delete(item.key);
    board.items.splice(index,1);
    target=Math.min(index,board.items.length-1);
  } else {
    target=index+(action==='prev'?-1:1);
    board.items.splice(index,1);
    board.items.splice(target,0,item);
  }
  render();
  markDirty();
  const row=references.children[target];
  (row?.querySelector(`[data-action="${action}"]:enabled`) || row?.querySelector('textarea') || $('#save')).focus();
};
$('#compare').onclick=()=>{
  $('#pair').innerHTML=board.items.map((item,index)=>selected.has(item.key)?card(item,index,true):'').join('');
  spread.showModal();
  $('#pair').scrollLeft=0;
  if ($('#pair').scrollWidth>$('#pair').clientWidth) $('#pair').focus();
};
$('#done').onclick=()=>spread.close();
$('#save').onclick=async()=>{
  if (busy || !dirty || !$('#name').reportValidity()) return;
  lock(true);
  report('#error');
  try {
    const fields={name:$('#name').value,goal:$('#goal').value,notes:$('#notes').value};
    const items=board.items.map(({key,note})=>({key,note}));
    const result=await request('/api/boards',{action:'edit',id:board.id,revision:board.revision,...fields,items});
    Object.assign(board,fields,{revision:result.revision});
    $('#projects').selectedOptions[0].textContent=board.name+' · '+items.length+' 张';
    markDirty(false);
    toast('修改已保存到本机');
  } catch(error) { report('#error',error.message); }
  finally { lock(false); }
};

async function preview() {
  const version=++generation;
  previewRequest=null;
  $('#download').disabled=true;
  report('#export-error');
  $('#manifest').textContent='';
  $('#export-images').hidden=true;
  $('#export-images').replaceChildren();
  $('#summary').textContent='正在核对引用…';
  const options={id:board.id,revision:board.revision,unlisted:$('#unlisted').checked,urls:$('#urls').checked,pictures:$('#pictures').checked};
  $('#download').textContent=options.pictures?'下载 ZIP':'下载 JSON';
  try {
    const {manifest,digest}=await request('/api/boards/preview',options);
    if (generation!==version) return;
    const count=manifest.references.length;
    const pictures=manifest.references.filter(item=>item.file).length;
    if (pictures) {
      $('#export-images').innerHTML=manifest.references.filter(item=>item.file).map(item=>{
        const row=board.items[item.position-1];
        return `<img src="/covers/${encodeURIComponent(row.key.split(':')[0])}?key=${encodeURIComponent(row.key)}" alt="${html(item.title)}" title="${html(item.title)}">`;
      }).join('');
      $('#export-images').hidden=false;
    }
    $('#summary').textContent=`将导出 ${count} 条参考 · ${pictures} 张图片 · 已排除 ${manifest.omitted} 条${count?'':'。请勾选未入库选项，或添加正式库参考。'}`;
    $('#manifest').textContent=JSON.stringify(manifest,null,2);
    $('#manifest').scrollTop=0;
    previewRequest={...options,digest};
    $('#download').disabled=!count;
  } catch(error) {
    if (generation!==version) return;
    $('#summary').textContent='无法预览';
    report('#export-error',error.message);
  }
}
$('#export').onclick=()=>{
  pack.querySelectorAll('input').forEach(field=>field.checked=false);
  pack.showModal();
  preview();
};
pack.onchange=preview;
pack.oncancel=event=>{if(busy)event.preventDefault();};
$('#download').onclick=async()=>{
  if (!previewRequest || busy) return;
  busy=pack.inert=true;
  try {
    const blob=await request('/api/boards/download',previewRequest,true);
    const link=document.createElement('a');
    link.href=URL.createObjectURL(blob);
    link.download='raindesign-project.'+(previewRequest.pictures?'zip':'json');
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    pack.close();
    toast('已请求浏览器下载，请在下载列表核对');
  } catch(error) { report('#export-error',error.message); }
  finally { busy=pack.inert=false; }
};
window.onbeforeunload=event=>{if(dirty||busy){event.preventDefault();event.returnValue='';}};
document.addEventListener('keydown',event=>{
  if ((event.metaKey||event.ctrlKey) && event.key.toLowerCase()==='s' && !document.querySelector('dialog[open]')) {
    event.preventDefault();
    $('#save').click();
  }
});
request('/api/session').then(session=>{
  token=session.token;
  return load(new URLSearchParams(location.search).get('id'));
}).catch(error=>report('#error',error.message));
