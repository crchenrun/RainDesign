const batchSelection = { active:false, inbox:new Set(), library:new Set(), visible:[] };
const batchKey = item => item.snapshot_id ? item.snapshot_id + ':' + item.snapshot_index : item.id;
const currentSelection = () => state.gallery ? batchSelection.inbox : batchSelection.library;
const batchLimit = 50;

function setupBatch() {
  $('.view-tools').insertAdjacentHTML('afterbegin', '<button class="button secondary" id="batch-toggle" aria-pressed="false" hidden>批量整理</button>');
  $('#batch-toggle').onclick = () => {
    batchSelection.active = !batchSelection.active;
    if (!batchSelection.active) {
      batchSelection.library.clear();
      batchSelection.inbox.clear();
    }
    render();
  };
  $('#batch-exit').onclick = () => {
    $('#batch-toggle').click();
    $('#batch-toggle').focus();
  };
  $('#batch-clear').onclick = () => {
    currentSelection().clear();
    updateSelection();
  };
  $('#batch-visible').onclick = () => {
    const selected = currentSelection();
    for (const item of batchSelection.visible) {
      if (selected.size === batchLimit) break;
      selected.add(batchKey(item));
    }
    updateSelection();
  };
  $('#batch-open').onclick = () => {
    const selected = currentSelection();
    const rows = new Map((state.gallery || state.resources).map(item => [batchKey(item),item]));
    const items = [...selected].map(key => rows.get(key)).filter(Boolean);
    if (items.length) openBatch(items);
  };
}

function renderBatchSelection(visible) {
  const active = batchSelection.active;
  $('#batch-toggle').setAttribute('aria-pressed', String(active));
  $('#batch-bar').hidden = !active;
  $('#resources').classList.toggle('selecting', active);
  if (!active) return;
  const selected = currentSelection();
  const keys = new Set((state.gallery || state.resources).map(batchKey));
  for (const key of selected) if (!keys.has(key)) selected.delete(key);
  batchSelection.visible = visible;
  $$('#resources article').forEach((card,index) => {
    const item = visible[index];
    const label = document.createElement('label');
    label.className = 'batch-pick';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('aria-label', '选择 ' + item.title + ' · ' + item.source);
    input.onchange = () => {
      if (input.checked && selected.size < batchLimit) selected.add(batchKey(item));
      else selected.delete(batchKey(item));
      updateSelection();
    };
    label.append(input);
    card.prepend(label);
    for (const control of $$('button,a',card)) control.inert = true;
    card.onclick = event => {
      if (!label.contains(event.target)) input.click();
    };
  });
  updateSelection();
}

function updateSelection() {
  const selected = currentSelection();
  const visible = batchSelection.visible;
  const full = selected.size >= batchLimit;
  $$('.batch-pick input').forEach((input,index) => {
    input.checked = selected.has(batchKey(visible[index]));
    input.disabled = full && !input.checked;
  });
  $('#batch-count').textContent = `已选 ${selected.size} / ${batchLimit} 条`;
  $('#batch-visible').textContent = '选中已显示 ' + Math.min(batchLimit-selected.size, visible.filter(item=>!selected.has(batchKey(item))).length) + ' 条';
  $('#batch-visible').disabled = full || visible.every(item=>selected.has(batchKey(item)));
  $('#batch-clear').disabled = $('#batch-open').disabled = !selected.size;
  $('#batch-bar').classList.toggle('group-selection',Boolean(state.gallery && state.grouped));
}

function batchRef(item) {
  return item.snapshot_id ? {snapshot_id:item.snapshot_id, snapshot_index:item.snapshot_index,
    previous:item.evidence === 'manual' ? item.topic : null, url:item.url}
    : {id:item.id, revision:item.revision, url:item.url};
}

function batchRestriction(url) {
  if (!pagePreview?.available) return '本机截图工具不可用';
  if (pageEligible(url)) return '';
  if (!url.startsWith('https://')) return '仅支持 HTTPS';
  if (/[?#]/.test(url)) return '含参数或片段';
  if (!pagePreview.hosts.includes(hostName(url))) return '不在公开站点清单';
  return '路径或地址不符合公开截图规则';
}

function openBatch(items) {
  const dialog = $('#batch-dialog');
  const inbox = Boolean(items[0].snapshot_id);
  const addresses = new Map();
  const rows = items.map(item => {
    const previous = coverIndex.manual[item.url] || null;
    const restriction = batchRestriction(item.url);
    if (!addresses.has(item.url)) addresses.set(item.url, {
      item, previous, restriction, included:!restriction && !previous, phase:'idle', count:0,
    });
    const job = addresses.get(item.url);
    job.count++;
    return {item,job};
  });
  const jobs = [...addresses.values()];
  const status = {idle:'可截图', queued:'排队中', capturing:'截图中', ready:'待审核', failed:'失败',
    saved:'已保存', discarded:'已放弃', stopped:'已停止'};
  const list = $('#batch-list');
  const detail = $('#batch-detail');
  const allow = $('#batch-allow');
  let current = 0;
  let running = false;
  let paused = false;
  let closed = false;
  let writing = false;
  let started = false;
  let dirty = false;
  const pending = () => jobs.some(job=>job.jpeg || ['capturing','queued'].includes(job.phase));
  function warn(event) {
    if (pending() || writing) {
      event.preventDefault();
      event.returnValue = '';
    }
  }
  function closeBatch() {
    if (writing || closed) return;
    if (pending() && !confirm('退出会丢弃未保存的候选图并停止排队，正在访问的页面可能仍会完成。已保存的修改保留。确定退出？')) return;
    closed = true;
    window.removeEventListener('beforeunload',warn);
    for (const job of jobs) delete job.jpeg;
    dialog.close();
    detail.replaceChildren();
    list.replaceChildren();
    for (const button of $$('button', dialog)) button.onclick = null;
    dialog.oncancel = dialog.onkeydown = allow.onchange = null;
    if (dirty) {
      if (inbox) state.gallery = [...state.gallery];
      else state.resources = [...state.resources];
      render();
    }
    $('#batch-open').focus({preventScroll:true});
  }
  function showProgress() {
    const included = jobs.filter(job=>job.included);
    const count = phase => included.filter(job=>job.phase===phase).length;
    const done = included.length-count('idle')-count('queued')-count('capturing')-count('stopped');
    $('#batch-progress').textContent = started
      ? `完成 ${done}/${included.length} · 待审 ${count('ready')} · 失败 ${count('failed')} · 已存 ${count('saved')}`
      : `可截图 ${jobs.filter(job=>!job.restriction).length} · 已勾选 ${included.length} 个网址`;
    $('#batch-meter').max = included.length || 1;
    $('#batch-meter').value = done;
    $('#batch-meter').hidden = !started;
    $('#batch-start').hidden = $('#batch-consent').hidden = started || !included.length;
    $('#batch-start').textContent = `生成 ${included.length} 张候选图`;
    $('#batch-start').disabled = started || writing || !allow.checked || !included.length;
    $('#batch-jump').hidden = !included.some(job=>job.phase==='ready' && job!==rows[current].job);
    $('#batch-jump').disabled = writing;
    $('#batch-stop').hidden = $('#batch-pause').hidden = !count('queued');
    $('#batch-pause').textContent = paused ? '继续' : '暂停';
    $('#batch-retry').hidden = running || paused || !count('failed');
    $('#batch-retry').textContent = '重试失败项 · ' + count('failed');
    $('#batch-status').textContent = paused ? '已暂停排队，当前页仍会完成。'
      : running ? '逐页访问中，停止只取消尚未开始的任务。'
      : !started && !included.length ? '未勾选截图网址，可直接整理分类。'
      : started ? '候选图仅保留在当前窗口，请逐张核对。' : '';
    $('#batch-finish').disabled = $('#batch-close').disabled = writing;
    $('#batch-gallery').hidden = $('#nav-gallery').hidden || !jobs.some(job=>job.phase==='saved');
    rows.forEach(({job},index) => {
      const entry = list.children[index];
      const checkbox = $('input',entry);
      checkbox.checked = job.included;
      checkbox.disabled = started || Boolean(job.restriction);
      entry.className = 'batch-entry ' + job.phase;
      $('button',entry).setAttribute('aria-current',String(index === current));
      $('small',entry).textContent = (job.restriction || (started && !job.included ? '未勾选' : status[job.phase])) + (job.previous && job.phase!=='saved' ? ' · 已配图' : '')
        + (job.count>1 ? ` · ${job.count} 条共用` : '');
    });
  }
  function updateStage() {
    const {job,item} = rows[current];
    const stage = $('#batch-stage');
    const ready = job.phase === 'ready';
    stage.innerHTML = ready ? '<canvas width="720" height="440" aria-label="待审核候选图"></canvas>' : coverMarkup(item);
    const note = $('#batch-note');
    note.textContent = job.error || job.restriction || (ready ? '候选图 · 尚未保存' :
      status[job.phase] + ' · ' + (coverFor(item)?.label || '离线示意'));
    $('#batch-replace-label').hidden = !ready || !job.previous;
    const replace = $('#batch-replace');
    replace.checked = false;
    const save = $('#batch-save');
    save.hidden = $('#batch-discard').hidden = !ready;
    save.disabled = true;
    $('#batch-one').hidden = !['failed','stopped'].includes(job.phase) || running || paused;
    $('#batch-one').textContent = job.phase==='stopped' ? '重新截取此页' : '重试此页';
    $('#batch-manage').hidden = !job.restriction && job.phase !== 'failed';
    if (!ready) return;
    const canvas = $('canvas',stage);
    const bytes = Uint8Array.from(atob(job.jpeg),char=>char.charCodeAt(0));
    createImageBitmap(new Blob([bytes],{type:'image/jpeg'})).then(bitmap => {
      if (canvas.isConnected) {
        canvas.getContext('2d').drawImage(bitmap,0,0);
        replace.onchange = () => { save.disabled = writing || Boolean(job.previous && !replace.checked); };
        replace.onchange();
      }
      bitmap.close();
    }).catch(() => {
      if (canvas.isConnected) {
        delete job.jpeg;
        job.phase = 'failed';
        job.error = '图片解码失败，可重试。';
        updateStage();
        showProgress();
      }
    });
  }
  function showDetail(index) {
    if (writing || index<0 || index>=rows.length) return;
    current = index;
    const {item,job} = rows[current];
    const categories = inbox ? [...topicNames,'未分类'] : [...new Set([...state.categories,...state.resources.map(row=>row.category)])];
    const chosen = inbox ? item.topic : item.category;
    detail.innerHTML = `<div class="batch-step">
        <button id="batch-prev" aria-label="上一条" ${!index?'disabled':''}>←</button>
        <span>${index+1} / ${rows.length}</span>
        <button id="batch-next" aria-label="下一条" ${index===rows.length-1?'disabled':''}>→</button>
        <strong>${escapeHTML(item.title)}</strong></div>
      <bdi dir="ltr" class="batch-address" tabindex="0">${escapeHTML(item.url)}</bdi>
      <div id="batch-stage"></div>
      <div id="batch-review">
        <span id="batch-note" role="status"></span>
        <label class="check-label" id="batch-replace-label"><input type="checkbox" id="batch-replace">替换已有封面</label>
        <button class="button secondary" id="batch-discard">放弃</button>
        <button class="button primary" id="batch-save">保存并继续</button>
        <button class="button secondary" id="batch-one"></button>
        <button class="button secondary" id="batch-manage">单独配图</button>
      </div>
      <div class="batch-source">${escapeHTML(item.source)} · ${escapeHTML(item.folder_path.join(' › ') || '根目录')}</div>
      <div class="batch-category">
        <select id="batch-category" aria-label="调整分类">
          ${inbox?'<option value="">恢复规则 · '+escapeHTML(item.evidence==='manual' ? item.rule_topic || '未细分' : chosen || '未细分')+'</option>':''}
          ${categories.map(name=>`<option${name===chosen?' selected':''}>${escapeHTML(name)}</option>`).join('')}
        </select>
        <button class="button secondary" id="batch-classify">保存本条分类</button>
        ${items.length>1?`<button class="text-button" id="batch-all">应用到全部 ${items.length} 条</button>`:''}
      </div>
      <div class="batch-tip" id="batch-feedback" role="status">${inbox ? (item.evidence==='manual'?'人工指定':'规则建议')+' · '+escapeHTML(chosen || '未细分')+'。仅更改待审分类，导入时需勾选采用。' : '保存分类会直接更新正式库。'}</div>
      <div id="batch-error" role="alert" class="error-panel" hidden></div>`;
    $('#batch-prev').onclick = () => move(current-1);
    $('#batch-next').onclick = () => move(current+1);
    $('#batch-one').onclick = () => retry([job]);
    $('#batch-discard').onclick = () => finishImage(job,'discarded');
    $('#batch-save').onclick = () => saveImage(job);
    $('#batch-manage').onclick = () => {
      openCover(item);
      $('#cover-dialog').addEventListener('close',()=>{
        if (closed) return;
        const id = coverIndex.manual[item.url] || null;
        if (job.previous !== id) {
          job.previous = id;
          job.phase = id ? 'saved' : 'discarded';
          job.error = '';
        }
        updateStage();
        showProgress();
      },{once:true});
    };
    $('#batch-classify').onclick = () => classifyRows([item]);
    if ($('#batch-all')) $('#batch-all').onclick = () => classifyRows(items);
    updateStage();
    showProgress();
  }
  function move(index) {
    if (writing || index<0 || index>=rows.length) return;
    showDetail(index);
    const entry = list.children[index];
    list.scrollTop = entry.offsetTop - list.clientHeight/2 + entry.clientHeight/2;
    $('button',entry).focus({preventScroll:true});
  }
  function finishImage(job,phase) {
    job.phase = phase;
    delete job.jpeg;
    move(nextReady() ?? current);
  }
  function nextReady() {
    const order = rows.map((row,index)=>(index+current+1)%rows.length);
    return order.find(index=>rows[index].job!==rows[current].job && rows[index].job.phase==='ready')
      ?? order.find(index=>['queued','capturing'].includes(rows[index].job.phase));
  }
  async function persist(action) {
    if (writing) return;
    writing = true;
    detail.inert = list.inert = true;
    $('#batch-error').hidden = true;
    showProgress();
    try {
      const complete = await action();
      dirty = true;
      writing = false;
      list.inert = detail.inert = false;
      complete();
    } catch (error) {
      showError($('#batch-error'),error);
    } finally {
      writing = false;
      list.inert = detail.inert = false;
      showProgress();
    }
  }
  function saveImage(job) {
    if ($('#batch-save').disabled || !job.jpeg || (job.previous && !$('#batch-replace').checked)) return;
    persist(async()=>{
      const result = await api('/api/covers',{method:'POST',body:{url:job.item.url,previous:job.previous,kind:'page',jpeg:job.jpeg}});
      if (job.previous) delete coverIndex.details[job.previous];
      coverIndex.manual[job.item.url] = result.id;
      coverIndex.details ||= {};
      coverIndex.details[result.id] = result;
      return () => finishImage(job,'saved');
    });
  }
  function classifyRows(targets) {
    const category = $('#batch-category').value;
    if (targets.length>1 && !confirm(`将全部 ${targets.length} 条（含未勾选截图的记录）${category?'改为「'+category+'」':'恢复规则分类'}？`)) return;
    persist(async()=>{
      const result = await api('/api/categories',{method:'POST',body:{
        scope:inbox?'inbox':'library', category, items:targets.map(batchRef)
      }});
      targets.forEach((item,index)=>{
        Object.assign(item,result.items[index]);
      });
      if (inbox) organizeInbox();
      return () => {
        showDetail(current);
        $('#batch-feedback').textContent = `已保存 ${targets.length} 条分类 · ${category || '已恢复规则'}`;
        $('#batch-category').focus({preventScroll:true});
      };
    });
  }
  async function pump() {
    if (running || paused || closed) return;
    running = true;
    while (!closed && !paused) {
      const job = jobs.find(entry=>entry.phase==='queued');
      if (!job) break;
      job.phase = 'capturing';
      job.error = '';
      showProgress();
      if (job===rows[current].job) updateStage();
      try {
        const result = await api('/api/covers/preview',{method:'POST',body:{...batchRef(job.item),confirmed:true}});
        if (closed) return;
        job.jpeg = result.jpeg;
        job.phase = 'ready';
      } catch (error) {
        if (closed) return;
        job.phase = 'failed';
        job.error = error.message;
      }
      if (job===rows[current].job) updateStage();
    }
    running = false;
    showProgress();
    if (['failed','stopped'].includes(rows[current].job.phase)) updateStage();
  }
  function retry(targets) {
    if (running || paused || !targets.length) return;
    if (!confirm('允许本机 Chrome 再次访问以下公开页面并加载静态资源？\n'+targets.map(job=>job.item.url).join('\n'))) return;
    for (const job of targets) job.phase = 'queued';
    pump();
  }
  list.replaceChildren();
  rows.forEach(({item,job},index)=>{
    const entry = document.createElement('div');
    entry.innerHTML = `<input type="checkbox" aria-label="联网截图 · ${escapeHTML(item.url)}">
      <button><strong>${escapeHTML(item.title)}</strong><bdi dir="ltr">${escapeHTML(item.url)}</bdi><small></small></button>`;
    $('input',entry).onchange = event=>{
      if (started || job.restriction) return;
      job.included = event.target.checked;
      allow.checked = false;
      showProgress();
    };
    $('button',entry).onclick = () => showDetail(index);
    list.append(entry);
  });
  $('#batch-summary').textContent = `${items.length} 条收藏 · ${jobs.length} 个网址。勾选仅控制截图，完整网址相同的收藏共用封面，分类独立。`;
  allow.checked = false;
  allow.onchange = showProgress;
  $('#batch-start').onclick = () => {
    if (!allow.checked || started || writing) return;
    started = true;
    allow.checked = false;
    for (const job of jobs) if (job.included && !job.restriction) job.phase = 'queued';
    move(rows.findIndex(row=>row.job.phase==='queued'));
    pump();
  };
  $('#batch-retry').onclick = () => retry(jobs.filter(job=>job.phase==='failed'));
  $('#batch-jump').onclick = () => move(nextReady() ?? current);
  $('#batch-pause').onclick = () => {
    paused = !paused;
    showProgress();
    if (!paused) pump();
  };
  $('#batch-stop').onclick = () => {
    paused = false;
    for (const job of jobs) if (job.phase==='queued') job.phase='stopped';
    showProgress();
    if (rows[current].job.phase==='stopped') updateStage();
  };
  $('#batch-close').onclick = $('#batch-finish').onclick = closeBatch;
  dialog.oncancel = event=>{event.preventDefault();closeBatch();};
  dialog.onkeydown = event=>{
    if (event.target.matches('select,input') || event.altKey || event.ctrlKey || event.metaKey) return;
    if (['ArrowLeft','ArrowRight'].includes(event.key)) {
      event.preventDefault();
      move(current+(event.key==='ArrowRight'?1:-1));
    }
  };
  window.addEventListener('beforeunload',warn);
  showDetail(0);
  dialog.showModal();
  list.scrollTop = dialog.scrollTop = 0;
}
