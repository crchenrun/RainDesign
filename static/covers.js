let coverIndex = {sites:{},manual:{}};
let topicNames = [];
let pagePreview;
const coverLabels = {manual:'手动配图',page:'单页截图',tab:'标签页截图'};

document.addEventListener('error', event => {
  if (!event.target.matches?.('.real-cover img')) return;
  const container = event.target.closest('.real-cover');
  const item = container.closest('article');
  const record = item ? (state.gallery || state.resources).find(row => row.id === item.querySelector('[data-picture]')?.dataset.picture) : null;
  if (record) container.outerHTML = coverMarkup({...record,fallback:true});
  else container.textContent = '图片不可用';
}, true);

function hasPageCover(item) {
  const kind = coverIndex.details?.[coverIndex.manual[item.url]]?.kind;
  return kind === 'page' || kind === 'tab';
}

function coverFor(item) {
  const custom = coverIndex.manual[item.url];
  if (custom) {
    const details = coverIndex.details?.[custom];
    return {id:custom,label:coverLabels[details?.kind] || '手动配图',saved:details?.saved_at};
  }
  const demo = coverIndex.demos?.[item.url];
  if (demo) return {id:demo,label:'公开演示'};
  const domain = hostName(item.url);
  const site = Object.hasOwn(coverIndex.sites,domain) && coverIndex.sites[domain];
  return site ? {id:site,label:'站点首页'} : null;
}

function coverAction(item) {
  if (!state.covers) return '';
  const prompt = state.previewFilter === 'ready' && state.view !== 'list' && !hasPageCover(item);
  return `<button type="button" class="cover-action${prompt?' capture-action':''}" data-picture="${escapeHTML(item.id)}" aria-label="管理封面 · ${escapeHTML(item.title)}" title="截取页面或管理封面">${icon('picture')}${prompt?'页面预览':''}</button>`;
}

function pageEligible(url) {
  return pagePreview?.available && pagePreview.hosts.includes(hostName(url))
    && /^https:\/\/[a-z0-9.-]+(?:\/[a-zA-Z0-9_./~-]{0,1023})?$/.test(url)
    && !/\/(?:auth|oauth|logout|login|sign[-_]?out|sign[-_]?in|admin|account|invite|reset|settings|unsubscribe|delete|token|callback|confirm|verify|private|billing|download|redirect)(?:[./_-]|$)/i.test(url)
    && !url.slice(8).includes('//') && !/\/\.{1,2}(?:\/|$)/.test(url);
}

async function snapshotTab(signal) {
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video:{displaySurface:'browser'},audio:false,selfBrowserSurface:'exclude',monitorTypeSurfaces:'exclude'
  });
  const video = document.createElement('video');
  const stop = () => stream.getTracks().forEach(track => track.stop());
  let timer;
  try {
    if (signal.aborted) throw Error('已取消截图。');
    const track = stream.getVideoTracks()[0];
    if (track?.getSettings().displaySurface !== 'browser') throw Error('仅支持浏览器标签页，请勿选择整个屏幕或窗口。');
    signal.addEventListener('abort',stop,{once:true});
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    await Promise.race([video.play(), new Promise((resolve,reject) => {
      timer = setTimeout(() => reject(Error('标签页未就绪，请重试。')),5000);
    })]);
    if (signal.aborted || track.readyState !== 'live') throw Error('已停止共享。');
    return await createImageBitmap(video);
  } finally {
    clearTimeout(timer);
    stop();
    signal.removeEventListener('abort',stop);
    video.srcObject = null;
  }
}

function openCover(item) {
  const dialog = $('#cover-dialog');
  const previous = coverIndex.manual[item.url] || null;
  const current = coverFor(item);
  const eligible = pageEligible(item.url);
  const canShare = Boolean(navigator.mediaDevices?.getDisplayMedia);
  const initialStatus = current ? current.label + (current.saved ? ' · ' + new Date(current.saved).toLocaleString() : '') : '当前为离线示意图';
  dialog.innerHTML = dialogHeader('管理封面', item.title, 'cover-title')
    + `<div class="dialog-content">
        <bdi dir="ltr" class="preview-address" tabindex="0">${escapeHTML(item.url)}</bdi>
        <div class="preview-stage">
          <div id="old-cover">${coverMarkup(item)}</div>
          <canvas id="cover-canvas" aria-label="新封面预览" width="720" height="440" hidden></canvas>
        </div>
        <p id="preview-status" role="status">${escapeHTML(initialStatus)}</p>
        <div id="preview-options">
        ${eligible ? `<label class="check-label"><input type="checkbox" id="allow-page">我确认这是公开页面，允许本机 Chrome 访问上方网址并加载所需静态资源。</label>`
          : `<p class="review-help">${pagePreview?.available ? '该网址不在支持范围内。仅可联网截取清单内无参数、无片段的公开 HTTPS 页面。' : '本机单页截图工具不可用。'}可自行提供截图。</p>`}
        <div class="preview-actions">
          ${eligible ? '<button type="button" class="button primary" id="capture-page" disabled>截取此页</button>' : ''}
          ${canShare ? '<button type="button" class="button secondary" id="capture-tab">选取标签页</button>' : ''}
        </div>
        ${canShare ? '<p class="review-help">选取已打开的标签页时，只截取一帧后停止共享。请核对页面与网址相符，避开私人内容。</p>' : ''}
        <p class="error-panel" id="cover-error" role="alert" hidden></p>
        <details id="cover-upload" ${eligible || canShare ? '' : 'open'}><summary>选择本机图片，或直接粘贴</summary>
          <label class="field file-box">从文件选择
            <input id="cover-file" type="file" accept="image/png,image/jpeg,image/webp">
            <small>PNG、JPEG 或 WebP，最大 8 MiB。裁取顶部并缩放至 720 × 440。</small>
          </label>
        </details>
        </div>
        <button type="button" id="discard-preview" class="text-button" hidden>放弃预览，重新选择</button>
        <p class="review-help">保存后仅在本机按完整网址共用，不会导入书签或进入 JSON 导出。</p>
        ${previous ? '<label class="check-label"><input type="checkbox" id="cover-replace">确认替换或移除原有封面</label>' : ''}
      </div>
      <div class="dialog-footer">${previous ? '<button id="cover-remove" class="text-button" disabled>移除封面</button>' : ''}
        <button class="button secondary" data-close>取消</button>
        <button id="cover-save" class="button primary" disabled>保存封面</button></div>`;
  const canvas = $('#cover-canvas');
  const save = $('#cover-save');
  const remove = $('#cover-remove');
  const consent = $('#cover-replace');
  const errorPanel = $('#cover-error');
  const status = $('#preview-status');
  const capture = $('#capture-page');
  const allow = $('#allow-page');
  const tab = $('#capture-tab');
  const fileInput = $('#cover-file');
  const discard = $('#discard-preview');
  const options = $('#preview-options');
  const controller = new AbortController();
  let kind = '';
  let busy = false;
  let loading = false;
  function refresh() {
    const confirmed = !consent || consent.checked;
    save.disabled = busy || loading || !confirmed || canvas.hidden;
    if (remove) remove.disabled = busy || loading || !confirmed;
    if (consent) consent.disabled = busy || loading;
    if (capture) {
      allow.disabled = busy || loading;
      capture.disabled = busy || loading || !allow.checked;
    }
    if (tab) tab.disabled = busy || loading;
    fileInput.disabled = busy || loading;
    discard.hidden = busy || canvas.hidden;
    options.hidden = !canvas.hidden;
  }
  function reset() {
    canvas.getContext('2d',{alpha:false}).clearRect(0,0,canvas.width,canvas.height);
    errorPanel.hidden = true;
    canvas.hidden = true;
    $('#old-cover').hidden = false;
    if (consent) consent.checked = false;
    if (allow) allow.checked = false;
    status.textContent = initialStatus;
    refresh();
  }
  async function loadImage(source, getBitmap) {
    if (busy || loading) return;
    loading = true;
    reset();
    status.textContent = source === 'page' ? '正在用临时 Chrome 截取首屏，通常需要几秒…' : '正在准备图片…';
    try {
      const bitmap = await getBitmap();
      try {
        if (!dialog.open || !canvas.isConnected) return;
        const scale = Math.max(canvas.width / bitmap.width, canvas.height / bitmap.height);
        const context = canvas.getContext('2d',{alpha:false});
        context.fillStyle = '#fff';
        context.fillRect(0,0,canvas.width,canvas.height);
        context.drawImage(bitmap,(canvas.width - bitmap.width*scale)/2,0,bitmap.width*scale,bitmap.height*scale);
        kind = source;
        canvas.hidden = false;
        $('#old-cover').hidden = true;
        status.textContent = coverLabels[kind] + ' · 尚未保存，请先核对画面';
        dialog.scrollTop = 0;
      } finally { bitmap.close(); }
    } catch (error) {
      if (!canvas.isConnected || !dialog.open) return;
      status.textContent = initialStatus;
      showError(errorPanel,error.name === 'NotAllowedError' ? Error('未授权或已取消，未保存图片。') : error);
    } finally {
      loading = false;
      refresh();
      if (!canvas.hidden && canvas.isConnected) (consent || save).focus({preventScroll:true});
    }
  }
  function upload(file) {
    if (!file) return;
    loadImage('manual',async () => {
      if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 8388608 || !file.size) {
        throw Error('请选择不超过 8 MiB 的 PNG、JPEG 或 WebP。');
      }
      return createImageBitmap(file);
    });
  }
  if (capture) {
    allow.onchange = refresh;
    capture.onclick = () => {
      if (!allow.checked) return;
      loadImage('page',async () => {
        const ref = item.snapshot_id ? {snapshot_id:item.snapshot_id,snapshot_index:item.snapshot_index} : {id:item.id};
        const {jpeg} = await api('/api/covers/preview',{method:'POST',body:{...ref,url:item.url,confirmed:true}});
        const bytes = Uint8Array.from(atob(jpeg),char=>char.charCodeAt(0));
        return createImageBitmap(new Blob([bytes],{type:'image/jpeg'}));
      });
    };
  }
  if (tab) tab.onclick = () => loadImage('tab',() => snapshotTab(controller.signal));
  discard.onclick = () => {
    reset();
    (allow || tab || fileInput).focus();
  };
  async function submit(deleting) {
    if (busy || (deleting ? remove.disabled : save.disabled)) return;
    busy = true;
    refresh();
    $$('input,[data-close]',dialog).forEach(element => {element.disabled = true;});
    try {
      const jpeg = deleting ? undefined : canvas.toDataURL('image/jpeg',0.86).split(',')[1];
      const result = await api('/api/covers',{method:'POST',body:{url:item.url, previous, jpeg, kind:kind || "manual", remove:deleting}});
      coverIndex.details ||= {};
      if (previous) delete coverIndex.details[previous];
      if (result.id) {
        coverIndex.manual[item.url] = result.id;
        coverIndex.details[result.id] = result;
      } else delete coverIndex.manual[item.url];
      dialog.close();
      render();
      notify(deleting ? '已恢复默认封面' : '封面已保存在本机');
    } catch (error) { showError(errorPanel,error); }
    finally {
      busy = false;
      refresh();
      $$('[data-close]',dialog).forEach(element => {element.disabled = false;});
    }
  }
  if (consent) consent.onchange = refresh;
  if (remove) remove.onclick = () => submit(true);
  save.onclick = () => submit(false);
  fileInput.onchange = () => {upload(fileInput.files[0]); fileInput.value = '';};
  dialog.onpaste = event => {
    const file = event.clipboardData.files[0];
    if (file) {event.preventDefault(); upload(file);}
  };
  dialog.oncancel = event => { if (busy) event.preventDefault(); };
  dialog.onclose = () => {
    if (dialog.open) return;
    controller.abort();
    dialog.replaceChildren();
    dialog.onpaste = null;
    dialog.oncancel = null;
    dialog.onclose = null;
  };
  dialog.showModal();
  dialog.scrollTop = 0;
}

function renderTopics(items) {
  const library = !state.gallery;
  $('#topic-bar').hidden = library && !state.resources.length && $('#browse-inbox').hidden;
  $('#topic-bar').classList.toggle('library-bar',library);
  $('#topics').hidden = library;
  $('#with-cover').setAttribute('aria-pressed',String(state.withCover));
  if (library) {
    const count = state.withCover ? items.length : items.filter(coverFor).length;
    $('#with-cover').textContent = '仅看有图 ' + count;
    $('#with-cover').hidden = !state.resources.length;
    return items;
  }
  $('#with-cover').hidden = false;
  const counts = new Map();
  const illustrated = [];
  for (const item of items) {
    const topic = item.topic || '未细分';
    if (coverFor(item)) illustrated.push(item);
    else if (state.withCover) continue;
    counts.set(topic,(counts.get(topic) || 0)+1);
  }
  const available = state.withCover ? illustrated : items;
  const labels = ['', ...topicNames, '未细分', '未分类'].filter(name => !name || counts.has(name) || state.topic === name);
  const navigation = $('#topics');
  navigation.innerHTML = labels.map(name => `<button data-topic="${escapeHTML(name)}" aria-pressed="${state.topic===name}">${escapeHTML(name || '全部细分类')} <small>${(name ? counts.get(name) || 0 : available.length).toLocaleString()}</small></button>`).join('');
  const active = $('[aria-pressed=true]',navigation);
  if (active && (active.offsetLeft < navigation.scrollLeft || active.offsetLeft+active.offsetWidth > navigation.scrollLeft + navigation.clientWidth)) {
    navigation.scrollLeft = active.offsetLeft - 8;
  }
  const shown = state.topic ? illustrated.filter(item => (item.topic || '未细分') === state.topic) : illustrated;
  $('#with-cover').textContent = '仅看有图 ' + (state.grouped ? new Set(shown.map(item => item.comparison_group)).size + ' 组' : shown.length + ' 条');
  return state.topic ? available.filter(item => (item.topic || '未细分') === state.topic) : available;
}

function featuredFirst(rows) {
  const pages = [], featured = [], rest = [], seen = new Set();
  for (const row of rows) {
    const cover = coverFor(row);
    if (cover && !seen.has(cover.id)) {
      if (hasPageCover(row)) pages.push(row);
      else featured.push(row);
      seen.add(cover.id);
    } else rest.push(row);
  }
  return pages.concat(featured,rest);
}
