const backupState = {preview:null, busy:false};

const archiveNames = {
  resources:'收藏', imports:'操作回执', public:'公开预览图', covers:'自存截图', cover_sources:'截图来源',
  visual_labels:'标注记录', boards:'灵感板', studies:'个人专题', cards:'知识卡', projects:'任务',
};

function archiveSize(bytes) {
  return bytes < 1048576 ? Math.ceil(bytes/1024)+' KiB' : (bytes/1048576).toFixed(1)+' MiB';
}

async function archiveRequest(action, body) {
  const upload = action === 'upload';
  const response = await fetch('/api/archives/'+action, {
    method:'POST', headers:{'X-RainDesign-Token':state.token,'Content-Type':upload?'application/zip':'application/json'},
    body:upload ? body : JSON.stringify(body),
  });
  if (response.ok && action==='download') return response.blob();
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error), {status:response.status});
  return result;
}

async function openArchives(dialog) {
  dialog.innerHTML = dialogHeader('全库备份与恢复','ZIP 包只保存在本机，未加密。请仅使用自己保管的备份。','backup-title') + `
    <div class="dialog-content archive-content">
      <section class="archive-start">
        <div><h3>保留收藏和项目关联</h3><p>收藏、来源与目录、回执、公开预览图、自存截图（含未入库网址）、视觉标注、灵感板、个人专题、知识卡和任务。</p>
        <p>不含浏览器收件箱、待审分类、教学进度、历史备份或程序文件。</p></div>
        <button id="archive-create" class="button primary">创建全库备份</button>
      </section>
      <div class="archive-tools">
        <button id="archive-choose" class="button secondary">选择 ZIP 并预览</button>
        <input hidden type="file" id="archive-file" accept=".zip,application/zip">
        <small>最大 256 MiB · 仅在本机校验</small>
        <button id="legacy-backup" class="text-button">仅备份或恢复资源 JSON →</button>
      </div>
      <div id="archive-status" role="status"></div><div id="archive-error" class="error-panel" role="alert" hidden></div>
      <div id="archive-review"></div>
      <section id="archive-copies"></section>
      <h3>本机全库备份</h3><div id="archive-list"></div>
    </div>`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  let preview;
  const review = $('#archive-review');
  const status = $('#archive-status');
  const error = $('#archive-error');
  const copies = $('#archive-copies');
  const list = $('#archive-list');
  function reset() {
    preview = null;
    review.replaceChildren();
  }
  function enable() {
    const commit = $('#archive-restore');
    if (commit) commit.disabled = backupState.busy || preview.free < preview.required ||
      !$('#archive-accept').checked || $('#archive-phrase').value !== preview.confirm_text;
  }
  async function run(message, operation) {
    if (backupState.busy) return;
    backupState.busy = true;
    error.hidden = true;
    status.textContent = message;
    $$('button,input',dialog).forEach(element=>element.disabled=true);
    try {
      await operation();
      if (status.textContent===message) status.textContent='';
    } catch (reason) {
      if ([409,410].includes(reason.status)) reset();
      if (status.textContent===message) status.textContent='';
      showError(error,reason instanceof TypeError ? new Error('无法确认操作结果。请重新打开备份列表核对，或按原确认重试。') : reason);
      error.scrollIntoView({block:'center'});
    } finally {
      backupState.busy=false;
      $$('button,input',dialog).forEach(element=>element.disabled=false);
      enable();
    }
  }
  function showPreview(data, name) {
    preview=data;
    const enough=data.free>=data.required;
    review.innerHTML=`<section class="restore-summary" tabindex="-1"><h3>校验通过 · 尚未恢复</h3>
      <small>${escapeHTML(name)} · SHA-256 ${escapeHTML(data.checksum)}</small>
      <table><thead><tr><th>内容</th><th>当前</th><th>备份</th><th>新增</th><th>减少</th><th>变更</th></tr></thead>
      <tbody>${Object.entries(data.changes).map(([key,row])=>`<tr><th scope="row">${archiveNames[key]}</th><td>${row.current}</td><td>${row.present?row.target:'—'}</td><td>${row.added}</td><td>${row.removed}</td><td>${row.changed}</td></tr>`).join('')}</tbody></table>
      <p>— 表示备份中未建此表。差异仅供对照，原库保持不变。缺少目标的直接引用 ${data.missing} 处，恢复后还需核对引用版本。</p>
      <p class="${enough?'notice':'error-panel'}">预计至少需要 ${archiveSize(data.required)}，可用 ${archiveSize(data.free)}。${enough?'先保存当前全库的回退 ZIP，再生成独立库。预览有效期 15 分钟。':'空间不足，已停止恢复。'}</p>
      <label class="check-label"><input id="archive-accept" type="checkbox">已核对差异与来源，理解新库和原库将分别保存。</label>
      <label class="field">输入「${data.confirm_text}」确认<input id="archive-phrase" autocomplete="off"></label>
      <button class="button primary" id="archive-restore" disabled>保留回退副本并恢复到新库</button>
      <button class="button secondary" id="archive-cancel">取消预览</button></section>`;
    $('#archive-accept').onchange=enable;
    $('#archive-phrase').oninput=enable;
    $('#archive-cancel').onclick=()=>{reset();$('#archive-choose').focus();};
    $('#archive-restore').onclick=()=>run('正在校验回退副本和独立库…',async()=>{
      const result=await archiveRequest('restore',{token:preview.token,accepted:$('#archive-accept').checked,confirm_text:$('#archive-phrase').value});
      reset();
      status.textContent='已恢复到独立库，原库未切换。回退副本 '+result.rollback;
      await refresh();
      status.scrollIntoView({block:'center'});
    });
    review.firstElementChild.focus({preventScroll:true});
    review.scrollIntoView({block:'start'});
  }
  async function refresh() {
    const data=await api('/api/archives');
    copies.innerHTML=data.copies.length ? '<h3>独立恢复库</h3>'+data.copies.map(copy=>`
      <article class="backup-item"><div><strong>${new Date(copy.created).toLocaleString('zh-CN')} · ${escapeHTML(copy.id.slice(-8))}</strong>
      <p>另开本机端口，随主服务停止。编辑仅保存在此副本。</p>
      <details><summary>单独启动命令</summary><code>${escapeHTML(copy.command)}</code></details></div>
      <div class="backup-actions"><button class="button secondary" data-open-copy="${copy.id}">启动独立库</button></div></article>`).join('') : '';
    list.innerHTML=data.backups.map(item=>`<article class="backup-item"><div>
      <strong>${item.id.startsWith('rollback-')?'恢复前回退副本':'手动全库备份'} · ${archiveSize(item.size)}</strong>
      <p>${new Date(item.modified*1000).toLocaleString('zh-CN')}</p><small>${escapeHTML(item.id)}</small></div>
      <div class="backup-actions"><button class="button secondary" data-archive-preview="${item.id}">校验并预览</button>
      <button class="button secondary" data-archive-download="${item.id}">下载 ZIP</button></div></article>`).join('') ||
      '<p>还没有全库备份。创建后可在这里核对和下载。</p>';
    $$('[data-archive-preview]',list).forEach(button=>button.onclick=()=>run('正在核对清单与当前库…',async()=>{
      reset();
      const id=button.dataset.archivePreview;
      showPreview(await archiveRequest('preview',{id}),id);
    }));
    $$('[data-archive-download]',list).forEach(button=>button.onclick=()=>run('正在校验下载文件…',async()=>{
      const id=button.dataset.archiveDownload;
      const link=document.createElement('a');
      link.href=URL.createObjectURL(await archiveRequest('download',{id}));
      link.download=id;
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    }));
    $$('[data-open-copy]',copies).forEach(button=>button.onclick=()=>run('正在启动独立库…',async()=>{
      const {port}=await archiveRequest('open',{id:button.dataset.openCopy});
      const link=document.createElement('a');
      link.className='button primary';
      link.target='_blank';
      link.rel='noopener';
      link.href='http://127.0.0.1:'+port+'/?collection=library';
      link.textContent='打开独立库 ↗';
      button.replaceWith(link);
      link.focus();
    }));
  }
  $('#archive-create').onclick=()=>run('正在创建并回读全库备份…',async()=>{
    reset();
    const result=await archiveRequest('create',{});
    status.textContent=`已保存并回读校验 · ${result.counts.resources} 条收藏 · ${result.counts.public+(result.counts.covers||0)} 张图 · ${result.missing} 处缺失引用`;
    await refresh();
  });
  $('#archive-choose').onclick=()=>$('#archive-file').click();
  $('#archive-file').onchange=event=>{
    const file=event.target.files[0];
    event.target.value='';
    if (!file) return;
    run('正在本机校验所选 ZIP…',async()=>{
      reset();
      if (!file.size || file.size>256*1048576 || !/\.zip$/i.test(file.name)) throw new Error('请选择不超过 256 MiB 的非空全库 ZIP。');
      showPreview(await archiveRequest('upload',file),file.name);
    });
  };
  $('#legacy-backup').onclick=()=>openBackups(true);
  await run('正在加载本机列表…',refresh);
  $('#archive-create')?.focus({preventScroll:true});
}

function invalidateRestore() {
  backupState.preview = null;
  $('#restore-review').innerHTML = '';
  $('#restore-commit').disabled = true;
  $('#backup-error').hidden = true;
}

function backupBusy(busy) {
  backupState.busy = busy;
  $$('button,input,select,a', $('#backup-dialog')).forEach(element => {
    if (element.tagName !== 'A') element.disabled = busy;
    else { element.setAttribute('aria-disabled',String(busy)); element.tabIndex = busy ? -1 : 0; }
  });
  updateRestoreConfirmation();
}

async function refreshBackups() {
  const result = await api('/api/backups');
  $('#backup-list').innerHTML = result.backups.length ? result.backups.map(item => `<article class="backup-item"><div><strong>${item.valid ? (item.kind==='before-restore' ? '恢复前回退副本' : '手动完整备份') : '损坏或不支持的备份'}</strong><small>${escapeHTML(item.id)}</small><p>${item.valid ? escapeHTML(new Date(item.created_at).toLocaleString('zh-CN'))+' · '+item.resources+' 条资源' : escapeHTML(item.error)}</p></div><div class="backup-actions">${item.valid ? `<a class="button secondary" href="/api/backups/${escapeHTML(item.id)}" download>下载备份</a><button class="button secondary" data-preview-backup="${escapeHTML(item.id)}">校验并预览恢复</button>` : ''}</div></article>`).join('') : '<div class="empty-state"><h3>还没有完整备份</h3><p>先创建一次。备份只保存在本机，不会上传。</p></div>';
  $$('[data-preview-backup]').forEach(button => {button.onclick=()=>previewRestore({backup_id:button.dataset.previewBackup});});
}

async function openBackups(legacy = false) {
  if (backupState.busy) return;
  closeNavigation();
  backupState.preview = null;
  backupState.busy = false;
  const dialog = $('#backup-dialog');
  if (state.archives && legacy !== true) return openArchives(dialog);
  dialog.innerHTML = dialogHeader('仅备份资源 · JSON', '恢复会替换当前库的收藏与回执。其他项目可能失去关联。', 'backup-title')
    + `<div class="dialog-content"><div class="notice">正式库备份包括资源、稳定 ID、来源层级、版本与导入回执。知识卡、个人专题、灵感板、图片、视觉标注和收件箱另存，需单独保管。AI 导出不能用于恢复。<br>备份保存在本机，未加密、不会自动清理。请勿上传到公共位置。</div>
      <button id="create-backup" class="button primary">创建资源备份</button>
      ${state.archives ? '<button class="button secondary" id="to-archives">返回全库备份</button>' : ''}
      <p id="backup-status" role="status"></p><div id="backup-list">正在加载本机备份…</div>
      <hr><label class="field file-box">或者选择你保存的完整备份 JSON<input id="restore-file" type="file" accept=".json,application/json"><small>最大 32 MiB，仅校验选定文件；不扫描其他目录。</small></label><button id="preview-restore-file" class="button secondary">校验并预览所选备份</button>
      <div id="restore-review"></div><div id="backup-error" class="error-panel" role="alert" hidden></div></div>
      <div class="dialog-footer sticky-footer"><button class="button secondary" data-close>关闭</button><button id="restore-commit" class="button danger" disabled>创建回退副本并恢复</button></div>`;
  $('#restore-file').onchange = invalidateRestore;
  if ($('#to-archives')) $('#to-archives').onclick = () => openBackups();
  $('#preview-restore-file').onclick = async () => {
    if (backupState.busy) return;
    invalidateRestore();
    backupBusy(true);
    try {
      const content = await readLocalText($('#restore-file').files[0],32*1024*1024,/\.json$/i);
      await fetchRestorePreview({backup_text:content});
    } catch(error) { showError($('#backup-error'),error); }
    finally { backupBusy(false); }
  };
  $('#create-backup').onclick = async () => {
    if (backupState.busy) return;
    backupBusy(true);
    $('#backup-error').hidden = true;
    try {
      const result = await api('/api/backups',{method:'POST',body:{}});
      $('#backup-status').textContent = `已创建并回读校验：${result.resources} 条资源，文件 ${result.id}。`;
      await refreshBackups();
    } catch(error) { showError($('#backup-error'),error); }
    finally { backupBusy(false); }
  };
  $('#restore-commit').onclick = commitRestore;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  $('#create-backup').focus();
  backupBusy(true);
  try { await refreshBackups(); } catch(error) {showError($('#backup-error'),error);}
  finally {backupBusy(false);}
}

async function previewRestore(payload) {
  if (backupState.busy) return;
  invalidateRestore();
  backupBusy(true);
  try { await fetchRestorePreview(payload); } catch(error) {showError($('#backup-error'),error);}
  finally {backupBusy(false);}
}

async function fetchRestorePreview(payload) {
  const result = await api('/api/restore/preview',{method:'POST',body:payload});
  backupState.preview = result;
  $('#restore-review').innerHTML = `<section class="restore-summary" aria-labelledby="restore-summary-title"><h3 id="restore-summary-title">校验通过，但尚未恢复</h3>
    <p>当前 ${result.current_count} 条 → 备份 ${result.restored_count} 条。</p><p>新增 ${result.added} · 移出当前库 ${result.removed} · 还原变更 ${result.changed} · 不变 ${result.unchanged}</p>
    <div class="duplicate-panel">这是整库替换，不是合并。当前库中的新增或修改可能从活动库消失。执行前会先生成并验证可恢复的完整回退副本；备份失败则不继续。预览 15 分钟有效。</div>
    ${Object.entries(result.examples).map(([kind,items])=>`<details><summary>${{added:'新增',removed:'移出',changed:'还原变更'}[kind]}样例（最多 10 条）</summary><ul>${items.map(item=>`<li>${escapeHTML(item.title)} · ${escapeHTML(item.source)}</li>`).join('') || '<li>无</li>'}</ul></details>`).join('')}
    <label class="check-label"><input id="restore-accept" type="checkbox">我已核对差异，理解整库替换；恢复前必须保留回退副本。</label>
    <label class="field">请输入「${result.confirm_text}」确认<input id="restore-phrase" autocomplete="off" placeholder="${result.confirm_text}"></label></section>`;
  $('#restore-phrase').oninput = updateRestoreConfirmation;
  $('#restore-accept').onchange = updateRestoreConfirmation;
  $('#restore-review').scrollIntoView({block:'start'});
}

function updateRestoreConfirmation() {
  if (!$('#restore-commit')) return;
  $('#restore-commit').disabled = backupState.busy || !backupState.preview || !$('#restore-accept')?.checked
    || $('#restore-phrase')?.value !== backupState.preview.confirm_text;
}

async function commitRestore() {
  if (backupState.busy || $('#restore-commit').disabled) return;
  const payload = {token:backupState.preview.token, confirm_text:$('#restore-phrase').value};
  backupBusy(true);
  $('#backup-error').hidden = true;
  try {
    let result;
    try { result = await api('/api/restore/commit',{method:'POST',body:payload}); }
    catch(error) {
      if (error.status !== 403) throw error;
      state.token = (await api('/api/session')).token;
      result = await api('/api/restore/commit',{method:'POST',body:payload});
    }
    state.token = (await api('/api/session')).token;
    invalidateRestore();
    $('#backup-status').textContent = `已恢复 ${result.restored} 条。回退副本：${result.rollback_backup_id}。需要撤回时，可对该副本再次预览恢复。`;
    await reload();
    await refreshBackups();
    notify('恢复完成，回退副本已保留；其他窗口请刷新后再编辑');
  } catch(error) {
    if (error.status===409 || error.status===410) invalidateRestore();
    showError($('#backup-error'),error);
  } finally {backupBusy(false);}
}
