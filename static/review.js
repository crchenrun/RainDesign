const review = {selected:new Set(), acknowledged:new Set(), page:0, query:'', folder:'', status:'all', group:'', confirmed:false};
const REVIEW_PAGE_SIZE = 50;

function invalidatePreview() {
  preview = null;
  review.selected.clear();
  review.acknowledged.clear();
  Object.assign(review, {target:null, useTopics:false, page:0, query:'', folder:'', status:'all', group:'', confirmed:false});
  $('#preview-area').hidden = true;
  $('#preview-area').innerHTML = '';
  $('#commit-import').disabled = true;
  $('#import-error').hidden = true;
  $('#import-count').textContent = '预览不会写入资源库';
}

function setImportBusy(busy) {
  importBusy = busy;
  $$('input,button,select', $('#import-dialog')).forEach(element => { element.disabled = busy; });
  $('#commit-import').disabled = true;
  if (!busy && preview) renderReviewRows();
}

function openImport() {
  closeNavigation();
  preview = null;
  importBusy = false;
  const dialog = $('#import-dialog');
  dialog.innerHTML = dialogHeader('整理一批书签', '预览 → 选择 → 核对。不会扫描浏览器或自动合并。', 'import-title')
    + `<div class="dialog-content"><label class="field">导入格式<select id="import-format"><option value="html">浏览器书签 HTML</option><option value="karakeep">Karakeep 导出 JSON</option></select></label><p id="import-format-help" class="review-help">保留浏览器书签层级；仅导入你选中的网址。</p><div class="field-row"><label class="field">来源名称 *<input id="import-source" required maxlength="150" placeholder="如：Firefox · 研究 / Karakeep · 设计"><small>给浏览器和账号加上区分；来源、文件名、原目录将一起保留。</small></label><div class="field file-box"><label id="bookmark-file-label" for="bookmark-file">选择书签 HTML 文件</label><input id="bookmark-file" type="file" accept=".html,.htm,text/html"><p>UTF-8 · 最大 8 MiB / 展开后 10000 条 · 不接收 ZIP<br><a id="import-sample-link" href="/examples/bookmarks-demo.html" download>下载公开样本</a></p></div></div>
      <div class="heading-actions"><button class="button primary" id="preview-button">预览所选文件</button><button class="button secondary" id="demo-preview">用公开样本试一试</button></div>
      <div id="preview-area" hidden></div><div id="import-error" class="error-panel" role="alert" hidden></div></div>
      <div class="dialog-footer sticky-footer"><p id="import-count" role="status">预览不会写入资源库</p><button class="button secondary" data-close>取消</button><button class="button primary" id="commit-import" disabled>确认导入所选</button></div>`;
  invalidatePreview();
  $('#bookmark-file').onchange = invalidatePreview;
  $('#import-source').oninput = invalidatePreview;
  $('#import-format').onchange = () => {
    invalidatePreview();
    const karakeep = $('#import-format').value === 'karakeep';
    $('#bookmark-file').value = '';
    $('#bookmark-file').accept = karakeep ? '.json,application/json' : '.html,.htm,text/html';
    $('#bookmark-file-label').textContent = karakeep ? '选择 Karakeep 导出 JSON' : '选择书签 HTML 文件';
    $('#import-sample-link').href = karakeep ? '/examples/karakeep-demo.json' : '/examples/bookmarks-demo.html';
    $('#import-format-help').textContent = karakeep ? '兼容导入，不是完整恢复。多目录书签展开为独立候选；不导入文字/附件，不执行智能列表查询，不连接 Karakeep。' : '保留浏览器书签层级；仅导入你选中的网址。';
  };
  $('#preview-button').onclick = () => loadPreview(false);
  $('#demo-preview').onclick = () => loadPreview(true);
  $('#commit-import').onclick = commitImport;
  dialog.showModal();
  $('#import-source').focus();
}

async function readLocalText(file, maximum, extension) {
  if (!file) throw new Error('请先选择文件。');
  if (file.size === 0) throw new Error('文件为空，请重新导出。');
  if (file.size > maximum) throw new Error(`文件超过 ${maximum / 1024 / 1024} MiB。尚未读取或写入，请按目录分批导出。`);
  if (!extension.test(file.name)) throw new Error('文件格式不支持，请选择指定格式，不能上传压缩包。');
  try { return new TextDecoder('utf-8', {fatal:true}).decode(await file.arrayBuffer()); }
  catch { throw new Error('无法以 UTF-8 读取文件，请检查文件权限并重新导出 UTF-8 文件。'); }
}

async function loadPreview(useDemo) {
  if (importBusy) return;
  invalidatePreview();
  setImportBusy(true);
  $('#import-count').textContent = '正在读取和校验… 不会写入资源库';
  try {
    const format = $('#import-format').value;
    let content;
    let filename;
    if (useDemo) {
      filename = format === 'karakeep' ? 'karakeep-demo.json' : 'bookmarks-demo.html';
      const response = await fetch('/examples/' + filename);
      if (!response.ok) throw new Error('无法读取公开样本，请稍后重试。');
      content = await response.text();
      $('#import-source').value = format === 'karakeep' ? 'Karakeep 合成公开样本' : '公开书签样本（非真实浏览器）';
    } else {
      if (!$('#import-source').value.trim()) throw new Error('请先填写来源名称。');
      const file = $('#bookmark-file').files[0];
      content = await readLocalText(file, 8 * 1024 * 1024, format === 'karakeep' ? /\.json$/i : /\.html?$/i);
      filename = file.name;
    }
    preview = await api('/api/import/preview', {method:'POST', body:{format, [format === 'html' ? 'html' : 'content']:content, filename, source:$('#import-source').value.trim()}});
    renderPreview();
  } catch (error) {
    showError($('#import-error'), error);
    $('#import-count').textContent = '未导入任何条目';
  } finally { setImportBusy(false); }
}

function isDuplicate(candidate) {
  return Boolean(candidate.other_batches) || (candidate.existing_duplicate_count || candidate.existing_duplicates.length) > 0
    || (candidate.file_duplicate_count || candidate.file_duplicates.length) > 0;
}

function reviewMatches() {
  const words = review.query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const path = review.folder ? JSON.parse(review.folder) : [];
  return preview.candidates.filter(item => {
    const matchesText = [item.title, item.url, item.description, item.topic, ...item.folder_path, ...item.tags].join(' ').toLocaleLowerCase();
    return (review.target == null || Number(item.candidate_id) === review.target)
      && words.every(word => matchesText.includes(word))
      && path.every((part, index) => item.folder_path[index] === part)
      && (!review.group || item.comparison_key === review.group)
      && (review.status === 'all' || review.status === 'invalid' && item.error
        || review.status === 'design' && item.topic !== '未分类' && (item.design_hint || item.topic)
        || review.status === 'pending' && !item.imported
        || review.status === 'duplicate' && !item.error && isDuplicate(item)
        || review.status === 'new' && !item.error && !isDuplicate(item)
        || review.status === 'selected' && review.selected.has(item.candidate_id));
  });
}

function renderPreview() {
  const area = $('#preview-area');
  const valid = preview.candidates.filter(item => !item.error).length;
  const duplicates = preview.candidates.filter(item => !item.error && isDuplicate(item)).length;
  const folders = new Map();
  preview.candidates.forEach(item => item.folder_path.forEach((part, index) => {
    const path = item.folder_path.slice(0, index + 1);
    folders.set(JSON.stringify(path), path.map(name => JSON.stringify(name)).join(' › '));
  }));
  area.innerHTML = `<div class="notice">${escapeHTML(preview.filename)} · ${escapeHTML(preview.source)}<br>原文件 ${preview.input_count ?? preview.candidates.length} 条 → ${preview.candidates.length} 条候选：${valid} 条有效，${duplicates} 条重复候选。预览 30 分钟有效，最多保留最近 3 个。<br>比较规则保留协议和查询参数，仅归一域名、默认端口、末尾斜线及 #片段；不会自动判定为同一内容。</div>
    ${preview.warnings.map(warning => `<div class="duplicate-panel">${escapeHTML(warning)}</div>`).join('')}
    <div class="review-filters"><label class="field">搜索预览<input id="review-search" type="search" placeholder="标题、网址、标签或目录" value="${escapeHTML(review.query)}"></label>
    <label class="field">原目录（含子目录）<select id="review-folder"><option value="">所有目录</option>${[...folders].map(([key, label]) => `<option value="${escapeHTML(key)}"${review.folder === key ? ' selected' : ''}>${escapeHTML(label)}</option>`).join('')}</select></label>
    <label class="field">核对范围<select id="review-status">${Object.entries({all:'全部条目',...(preview.format === 'browser' ? {design:'设计相关',pending:'尚未导入'} : {}),new:'非重复项',duplicate:'重复候选',invalid:'不可导入项',selected:'仅看已选择'}).map(([key,label]) => `<option value="${key}"${review.status === key ? ' selected' : ''}>${label}</option>`).join('')}</select></label></div>
    <div class="import-summary"><button id="select-new" class="text-button">选择筛选内的非重复项</button><button id="select-page" class="text-button">勾选本页有效项</button><button id="select-none" class="text-button">清空全部选择</button><button id="reset-review" class="text-button">清除预览筛选</button></div>
    <div id="review-range" role="status"></div><div class="import-list" id="review-list"></div>
    <div class="review-pagination"><button id="review-prev" class="button secondary">上一页</button><span id="review-page"></span><button id="review-next" class="button secondary">下一页</button></div>
    <label class="check-label import-confirm"><input type="checkbox" id="confirm-selection"${review.confirmed ? ' checked' : ''}>我已核对所有已选条目（包括其他页面）、来源和原目录。</label><p class="review-help">选中不等于导入。每条重复项需单独确认；切页或筛选不会丢失选择。</p>`;
  area.hidden = false;
  if (preview.format === 'browser' && preview.candidates.some(item => item.topic)) {
    $('.import-confirm', area).insertAdjacentHTML('beforebegin','<label class="check-label import-confirm"><input type="checkbox" id="apply-topics">采用已选条目的人工指定或建议分类，不勾选则全部以未分类导入</label>');
    $('#apply-topics').checked = review.useTopics;
    $('#apply-topics').onchange = event => {review.useTopics = event.target.checked; selectionChanged();};
  }
  if (review.target != null) {
    $('.notice', area).textContent = '仅核对这条书签。未勾选的内容不会写入，重复项需单独确认。';
    for (const selector of ['.duplicate-panel','.import-summary','.review-pagination','#review-range','.review-help']) {
      $$(selector, area).forEach(element => {element.hidden = true;});
    }
    $('#review-list').classList.add('single-review');
    const expand = document.createElement('button');
    expand.className = 'button secondary';
    expand.id = 'expand-batch';
    expand.textContent = '只看当前卡片 · 展开整批核对';
    expand.onclick = () => {review.target = null; renderPreview(); $('#review-search').focus();};
    $('.review-filters', area).before(expand);
    $('.review-filters', area).hidden = true;
  }
  $('#review-search').oninput = event => { review.query = event.target.value; review.page = 0; renderReviewRows(); };
  $('#review-folder').onchange = event => { review.folder = event.target.value; review.page = 0; renderReviewRows(); };
  $('#review-status').onchange = event => { review.status = event.target.value; review.page = 0; renderReviewRows(); };
  $('#select-new').onclick = () => { reviewMatches().filter(item => !item.error && !isDuplicate(item)).forEach(item => review.selected.add(item.candidate_id)); selectionChanged(); renderReviewRows(); };
  $('#select-page').onclick = () => { reviewMatches().slice(review.page * REVIEW_PAGE_SIZE, (review.page + 1) * REVIEW_PAGE_SIZE).filter(item => !item.error).forEach(item => review.selected.add(item.candidate_id)); selectionChanged(); renderReviewRows(); };
  $('#select-none').onclick = () => { review.selected.clear(); review.acknowledged.clear(); selectionChanged(); renderReviewRows(); };
  $('#reset-review').onclick = () => { Object.assign(review, {target:null,query:'',folder:'',status:'all',group:'',page:0}); renderPreview(); };
  $('#review-prev').onclick = () => { review.page -= 1; renderReviewRows(); $('#review-next').focus(); };
  $('#review-next').onclick = () => { review.page += 1; renderReviewRows(); $('#review-prev').focus(); };
  $('#confirm-selection').onchange = event => { review.confirmed = event.target.checked; updateImportSelection(); };
  renderReviewRows();
}

function selectionChanged() {
  review.confirmed = false;
  if ($('#confirm-selection')) $('#confirm-selection').checked = false;
  updateImportSelection();
}

function renderReviewRows() {
  const rows = reviewMatches();
  review.page = Math.max(0, Math.min(review.page, Math.ceil(rows.length / REVIEW_PAGE_SIZE) - 1));
  const page = rows.slice(review.page * REVIEW_PAGE_SIZE, (review.page + 1) * REVIEW_PAGE_SIZE);
  $('#review-range').textContent = `筛选结果 ${rows.length} 条${review.group ? ' · 当前只看同网址候选组' : ''}；每页最多 50 条`;
  $('#review-page').textContent = `${review.page + 1} / ${Math.max(1, Math.ceil(rows.length / REVIEW_PAGE_SIZE))}`;
  $('#review-prev').disabled = review.page === 0;
  $('#review-next').disabled = (review.page + 1) * REVIEW_PAGE_SIZE >= rows.length;
  $('#review-list').innerHTML = page.length ? page.map(item => `<div class="import-row${item.error ? ' invalid' : ''}"><label><input type="checkbox" data-candidate="${item.candidate_id}" aria-label="选择 ${escapeHTML(item.title)}"${item.error ? ' disabled' : ''}${review.selected.has(item.candidate_id) ? ' checked' : ''}><span class="row-data"><strong>${Number(item.candidate_id) + 1}. ${escapeHTML(item.title)}</strong><small>${escapeHTML(item.url)}</small><small>来源：${escapeHTML(preview.source)} / ${escapeHTML(preview.filename)}</small><small>原目录：${escapeHTML(item.folder_path.join(' / ') || '根目录')}</small><small>${escapeHTML(item.tags.join('、'))}</small>${item.description ? `<small>${escapeHTML(item.description.slice(0,200))}${item.description.length > 200 ? '…（预览摘要；完整描述会保留）' : ''}</small>` : ''}${item.error ? `<small class="invalid-note">不可选：${escapeHTML(item.error)}</small>` : ''}</span></label>
    ${!item.error && isDuplicate(item) ? `<div class="duplicate-note"><strong>重复候选 · 必须人工核对</strong><details class="duplicate-details"><summary>展开比对：库内 ${item.existing_duplicate_count || item.existing_duplicates.length} 条 / 本文件 ${item.file_duplicate_count || item.file_duplicates.length} 条</summary>${item.existing_duplicates.map(existing => `<div class="compare-item">库内：${escapeHTML(existing.title)}<br>${escapeHTML(existing.url)}<br>${escapeHTML(existing.source)} · ${escapeHTML(existing.folder_path.map(part=>JSON.stringify(part)).join(' › ') || '根目录')}<br>原因：${escapeHTML(existing.reason || '网址规范化后匹配。')}</div>`).join('')}
    ${(item.existing_duplicate_count || 0) > 10 ? `<button class="text-button" data-compare="${item.candidate_id}">分页核对全部 ${item.existing_duplicate_count} 个库内候选</button>` : ''}
    ${item.file_duplicates.map(id => {const other=preview.candidates[Number(id)];return `<div class="compare-item">文件第 ${Number(id)+1} 条：${escapeHTML(other.title)}<br>${escapeHTML(other.url)}<br>${escapeHTML(other.folder_path.join(' / ') || '根目录')}<br>${item.url === other.url ? '网址原文相同' : '网址规范化后匹配；可能只是片段或末尾斜线不同'}</div>`;}).join('')}
    ${(item.file_duplicate_count || 0) > 10 ? `<button class="text-button" data-group="${item.candidate_id}">分页核对本文件同组 ${item.file_duplicate_count + 1} 条</button>` : ''}
    </details><label class="check-label"><input type="checkbox" data-ack="${item.candidate_id}"${review.acknowledged.has(item.candidate_id) ? ' checked' : ''}${review.selected.has(item.candidate_id) ? '' : ' disabled'}>确认此项另存；保留全部已有记录</label></div>` : ''}</div>`).join('') : '<div class="empty-state"><h3>当前筛选下没有条目</h3><p>清除预览筛选可查看其他条目。已选内容仍然保留。</p></div>';
  $('#review-list').scrollTop = 0;
  if (preview.format === 'browser') $$('.import-row', $('#review-list')).forEach((element, index) => {
    const item = page[index];
    const note = document.createElement('small');
    note.textContent = (item.imported ? '本条已导入 · ' : '') + (item.design_hint ? '设计线索 · ' + item.design_hint : '设计相关性待判断');
    if (item.topic) note.textContent = (item.imported ? '本条已导入 · ' : '') + (item.evidence === 'manual' ? '人工分类 · ' : '建议分类 · ') + item.topic + '（' + item.topic_reason + '）';
    if (item.separator) note.textContent = '目录分隔符 · 仅在原快照中保留';
    element.querySelector('.row-data').append(note);
    const link = document.createElement('a');
    link.className = 'text-button review-link';
    link.href = item.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = '打开原网址 ↗';
    element.querySelector('label').after(link);
    if (item.other_batches) {
      const details = element.querySelector('.duplicate-details');
      details.querySelector('summary').textContent += ' / 其他批次 ' + item.other_batches + ' 条（最多展示 3 条）';
      for (const other of item.other_examples) {
        const comparison = document.createElement('div');
        comparison.className = 'compare-item';
        comparison.textContent = [other.source + ' · 第 ' + other.part + ' 批第 ' + (other.index + 1) + ' 条',
          other.title, other.url, other.folder_path.join(' › '), other.reason].join('\n');
        details.append(comparison);
      }
    }
  });
  if (preview.format === 'karakeep') $$('.import-row', $('#review-list')).forEach((element, index) => {
    const origin = page[index].external;
    const note = document.createElement('small');
    note.textContent = `原文件第 ${origin.item_index + 1} 条${page[index].error ? '' : ' · 列表 ID：' + (origin.list_id ?? '根目录') + ' · 上游归档：' + (origin.archived ? '是' : '否') + '（仅保留来源状态）'}`;
    element.querySelector('.row-data').append(note);
  });
  $$('[data-candidate]').forEach(input => { input.onchange = () => {
    const identity = input.dataset.candidate;
    if (input.checked) review.selected.add(identity); else { review.selected.delete(identity); review.acknowledged.delete(identity); }
    selectionChanged();
  }; });
  $$('[data-ack]').forEach(input => { input.onchange = () => { input.checked ? review.acknowledged.add(input.dataset.ack) : review.acknowledged.delete(input.dataset.ack); updateImportSelection(); }; });
  $$('[data-group]').forEach(button => { button.onclick = () => { Object.assign(review,{target:null,group:preview.candidates[Number(button.dataset.group)].comparison_key,query:'',folder:'',status:'all',page:0}); renderPreview(); }; });
  $$('[data-compare]').forEach(button => { button.onclick = () => openComparison(preview.candidates[Number(button.dataset.compare)]); });
  updateImportSelection();
}

function updateImportSelection() {
  if (!preview) return;
  $$('[data-candidate]').forEach(input => { input.disabled = importBusy || Boolean(preview.candidates[Number(input.dataset.candidate)].error); });
  $$('[data-ack]').forEach(input => { input.disabled = importBusy || !review.selected.has(input.dataset.ack); input.checked = review.acknowledged.has(input.dataset.ack); });
  const missing = [...review.selected].filter(id => isDuplicate(preview.candidates[Number(id)]) && !review.acknowledged.has(id)).length;
  const visibleSelected = reviewMatches().filter(item => review.selected.has(item.candidate_id)).length;
  $('#import-count').textContent = `共选 ${review.selected.size} 条 · 筛选外 ${review.selected.size-visibleSelected} 条${missing ? ' · '+missing+' 条重复项待确认' : ''}`;
  $('#commit-import').textContent = `确认导入 ${review.selected.size} 条`;
  $('#commit-import').disabled = importBusy || !review.selected.size || missing > 0 || !review.confirmed;
}

async function commitImport() {
  if (!preview || importBusy || $('#commit-import').disabled) return;
  setImportBusy(true);
  $('#import-error').hidden = true;
  try {
    const result = await api('/api/import/commit', {method:'POST', body:{token:preview.token, selected:[...review.selected], acknowledged:[...review.acknowledged], use_topics:review.useTopics}});
    $('#import-dialog').close();
    notify(`已导入 ${result.imported} 条${result.replayed ? '（回读原回执，未重复写入）' : '，已有记录未改动'}`);
    await reload();
  } catch (error) {
    if (error.data?.conflicts) {
      error.data.conflicts.forEach(conflict => { Object.assign(preview.candidates[Number(conflict.candidate_id)], conflict); review.acknowledged.delete(conflict.candidate_id); });
      review.confirmed = false;
      renderPreview();
    }
    showError($('#import-error'), error);
  } finally { setImportBusy(false); }
}

async function openComparison(candidate) {
  const dialog = $('#comparison-dialog');
  let page = 0;
  async function show() {
    try {
      const result = await api('/api/duplicates?' + new URLSearchParams({url:candidate.url, offset:page*50, limit:50}));
      dialog.innerHTML = dialogHeader('库内重复候选对照', candidate.url, 'comparison-title') + `<div class="dialog-content"><p>共 ${result.total} 条。只读核对，不自动合并；核对后返回导入窗口逐项决定。</p>${result.duplicates.map(item=>`<div class="compare-item"><strong>${escapeHTML(item.title)}</strong><p>${escapeHTML(item.url)}</p><p>${escapeHTML(item.source)} · ${escapeHTML(item.folder_path.join(' / '))}</p><p>${escapeHTML(item.reason)}</p></div>`).join('')}<div class="review-pagination"><button id="compare-prev" class="button secondary"${page===0?' disabled':''}>上一页</button><span>${page+1} / ${Math.max(1,Math.ceil(result.total/50))}</span><button id="compare-next" class="button secondary"${!result.has_more?' disabled':''}>下一页</button></div></div>`;
      $('#compare-prev').onclick=()=>{page-=1;show();};$('#compare-next').onclick=()=>{page+=1;show();};
      if (!dialog.open) dialog.showModal();
    } catch(error) { notify(error.message); }
  }
  await show();
}
