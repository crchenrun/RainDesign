const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const paths = {
  picture:'M3 4h18v16H3z M3 17l6-6 5 5 3-3 4 4 M16 8h.1',
  inbox:'M3 13 6 4h12l3 9v7H3z M3 13h5l2 3h4l2-3h5',
  library:'M3 4h5v16H3z M10 4h5v16h-5z M17 5l4-1 3 15-4 1z',
  star:'m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z',
  import:'M12 3v12 m-4-4 4 4 4-4 M4 15v5h16v-5',
  plus:'M12 5v14 M5 12h14',
  search:'M20 20l-5-5 M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0',
  filter:'M3 7h4m4 0h10M3 17h10m4 0h4 M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  menu:'M4 7h16M4 12h16M4 17h16',
  collapse:'m12 5-7 7 7 7m7-14-7 7 7 7',
  previous:'m15 5-7 7 7 7',
  next:'m9 5 7 7-7 7',
  grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  list:'M8 5h13 M8 12h13 M8 19h13 M3 5h.1 M3 12h.1 M3 19h.1',
  external:'M7 17 19 5 M10 5h9v9 M5 9H3v12h12v-2',
  close:'M6 6l12 12 M18 6 6 18',
  code:'m8 6-6 6 6 6 m8-12 6 6-6 6 M14 3l-4 18',
  folder:'M3 6h7l2 3h9v11H3z',
  globe:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M3 12h18 M12 3c-6 5-6 13 0 18 M12 3c6 5 6 13 0 18',
  edit:'m15 4 5 5 M4 20l5-1L21 7l-5-5L4 14z',
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name] || paths.folder}"/></svg>`;
$$('[data-icon]').forEach(element => { element.innerHTML = icon(element.dataset.icon); });
const initial = new URLSearchParams(location.search);
const state = {
  groups:{}, group:'',
  previewFilter:['ready','saved'].includes(initial.get('preview')) ? initial.get('preview') : '',
  topic:'', evidence:'', withCover:initial.get('with_cover') === 'true', covers:false,
  resources:[], gallery:null, shelf:'', section:'', shelfCards:null, grouped:true, categories:[], token:'', query:initial.get('q') || '', category:initial.get('category') || '',
  source:initial.get('source') || '', tag:initial.get('tag') || '', folder:initial.get('folder_path') || initial.get('folder') || '',
  folderScope:initial.get('folder_scope') === 'original' ? 'original' : 'current',
  favorite:initial.get('favorite') === 'true', sort:initial.get('sort') === 'title' ? 'title' : 'newest',
  view:initial.get('view') === 'list' ? 'list' : 'grid', limit:30, loading:true,
};
let toastTimer;
let preview = null;
let importBusy = false;
let inboxSummary = null;

async function api(path, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60000);
  let response;
  try { response = await fetch(path, {
    ...options,
    signal:controller.signal,
    headers:{'Content-Type':'application/json', 'X-RainDesign-Token':state.token, ...options.headers},
    body:options.body ? JSON.stringify(options.body) : undefined,
  }); } catch(error) {
    throw new Error('无法确认本机请求结果。请检查服务是否运行；导入或恢复请保留原选择重试，不要重新建立批次。');
  } finally { clearTimeout(timeout); }
  let result;
  try {result = await response.json();} catch(error) {throw new Error('服务没有返回有效 JSON，请检查本机服务版本并刷新。');}
  if (!response.ok) throw Object.assign(new Error(result.error || '请求失败，请重试。'), {data:result, status:response.status});
  return result;
}

function notify(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 4500);
}

function showError(element, error) {
  element.textContent = error.message || String(error);
  element.hidden = false;
}

function queryParams() {
  const params = new URLSearchParams();
  if (state.withCover && state.covers) params.set('with_cover', 'true');
  if (state.previewFilter) params.set('preview', state.previewFilter);
  for (const [name, value] of Object.entries({q:state.query, group:state.group, category:state.category, source:state.source, tag:state.tag,
    [state.folder.startsWith('[') ? 'folder_path' : 'folder']:state.folder, folder_scope:state.folderScope, favorite:state.favorite ? 'true' : '', sort:state.sort})) {
    if (value) params.set(name, value);
  }
  return params;
}

let listsReady = false;
let inboxCards;
const listFilters = ['group','category','source','tag','folder','folderScope','favorite','sort','view','limit',
  'shelf','section','direction','missing','folderHints','previewFilter','withCover','topic','evidence','grouped'];

function saveList(url) {
  const list = state.gallery ? 'inbox' : state.favorite ? 'favorites' : 'library';
  if (state.gallery) inboxCards = state.gallery;
  const filters = Object.fromEntries(listFilters.map(key => [key,state[key]]));
  const entry = {list,filters};
  if (listsReady && history.state?.list && history.state.list !== list) {
    history.pushState(entry, '', url);
    window.scrollTo(0,0);
  } else history.replaceState(entry, '', url);
}

window.addEventListener('popstate', event => {
  const entry = event.state;
  if (!entry?.list || !entry.filters) return;
  if (entry.list === 'inbox' && !inboxCards) return location.reload();
  state.gallery = entry.list === 'inbox' ? inboxCards : null;
  for (const key of listFilters) state[key] = entry.filters[key];
  state.query = new URLSearchParams(location.search).get('q') || '';
  updateShelf();
  closeNavigation();
  render();
});

function syncLocation() {
  if (state.gallery) {
    saveList('/?view=inbox' + (state.shelf ? '&shelf='+state.shelf : '') + (state.section ? '&section='+state.section : '') +
      (state.previewFilter ? '&preview='+state.previewFilter : '') +
      (state.direction ? '&direction='+state.direction : '') + (state.missing ? '&missing=1' : '') +
      (state.folderHints ? '&folder_hints=1' : ''));
    return;
  }
  const params = queryParams();
  params.set('collection','library');
  if (state.view === 'list') params.set('view', 'list');
  saveList(location.pathname + (params.size ? '?' + params : ''));
}

function filteredResources() {
  const words = state.query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const results = (state.shelfCards || state.gallery || state.resources).filter(resource => {
    if (!state.gallery && state.group && !state.groups[state.group].includes(resource.category)) return false;
    if (state.previewFilter === 'ready' && (!pageEligible(resource.url) || new URL(resource.url).pathname === '/')) return false;
    if (state.previewFilter === 'saved' && !hasPageCover(resource)) return false;
    if (!state.gallery && state.covers && state.withCover && !coverFor(resource)) return false;
    const folder = state.folderScope === 'original' ? resource.provenance.folder_path || [] : resource.folder_path;
    let matchesFolder = true;
    if (state.folder) {
      if (state.folder.startsWith('[')) {
        try { const path = JSON.parse(state.folder); matchesFolder = Array.isArray(path) && path.every((part,index)=>folder[index]===part); } catch { matchesFolder=false; }
      } else matchesFolder = folder.join(' / ').toLocaleLowerCase().includes(state.folder.toLocaleLowerCase());
    }
    const searchable = words.length ? resource.searchText || [resource.title, resource.url, resource.description, resource.category, resource.source, ...resource.tags, ...resource.folder_path, JSON.stringify(resource.provenance)].join(' ').toLocaleLowerCase() : '';
    return words.every(word => searchable.includes(word))
      && (!state.category || resource.category === state.category)
      && (!state.evidence || resource.evidence === state.evidence)
      && (!state.source || resource.source === state.source)
      && (!state.tag || resource.tags.includes(state.tag))
      && matchesFolder
      && (!state.favorite || resource.favorite);
  }).sort((left, right) => state.sort === 'title' ? left.title.localeCompare(right.title) : state.gallery ? 0 : right.created_at.localeCompare(left.created_at) || right.id.localeCompare(left.id));
  return results;
}

function fillSelect(element, values, label, selected) {
  values = [...new Set(values)].filter(Boolean).sort((left, right) => left.localeCompare(right));
  if (selected && !values.includes(selected)) values.push(selected);
  element.innerHTML = `<option value="">${label}</option>` + values.map(value => `<option value="${escapeHTML(value)}"${value === selected ? ' selected' : ''}>${escapeHTML(value)}</option>`).join('');
}

let lastCollection;
let lastFilters;
const categoriesTrack = $('#categories');
function syncTrack() {
  const remaining = categoriesTrack.scrollWidth - categoriesTrack.clientWidth - categoriesTrack.scrollLeft;
  $('#previous-categories').hidden = categoriesTrack.scrollLeft < 1;
  $('#next-categories').hidden = remaining < 1;
}
function revealCategory() {
  const active = categoriesTrack.querySelector('.active');
  if (!active) return;
  const viewport = categoriesTrack.getBoundingClientRect();
  const bounds = active.getBoundingClientRect();
  if (bounds.left < viewport.left || bounds.right > viewport.right) {
    categoriesTrack.scrollLeft += bounds.left - viewport.left - (viewport.width - bounds.width) / 2;
  }
  syncTrack();
}
categoriesTrack.addEventListener('scroll',syncTrack,{passive:true});
new ResizeObserver(syncTrack).observe(categoriesTrack);
for (const [name,step] of [['previous',-1],['next',1]]) {
  $('#'+name+'-categories').onclick = () => categoriesTrack.scrollBy({
    left:step*Math.max(85,categoriesTrack.clientWidth-60),
    behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
  });
}
function updateSidebar() {
  const collection = state.shelfCards || state.gallery || state.resources;
  const filterKey = JSON.stringify([state.group,state.source,state.category,state.folderScope,state.folder,state.tag,state.favorite]);
  if (collection === lastCollection && filterKey === lastFilters) return;
  lastCollection = collection;
  lastFilters = filterKey;
  $('#nav-inbox').classList.toggle('active', Boolean(state.gallery));
  $('#nav-inbox').setAttribute('aria-pressed', String(Boolean(state.gallery)));
  $('#inbox-banner').hidden = !state.gallery;
  const organized = !state.gallery && collection.length>0;
  $('#page-title').firstChild.nodeValue = state.gallery ? '浏览器收藏' : organized ? (state.favorite ? '特别关注' : '全部资源') : '灵感收藏';
  $('.source-heading').textContent = organized ? '主要来源' : '资源来源';
  $('#library-topics').hidden = !organized;
  if (organized) {
    const counts = new Map();
    for (const item of collection) {
      if (state.group && !state.groups[state.group].includes(item.category)) continue;
      if (state.category && state.category!==item.category) continue;
      for (const tag of item.tags) counts.set(tag,(counts.get(tag)||0)+1);
    }
    const picker = $('#library-topic');
    picker.replaceChildren(new Option('全部主题',''));
    if (state.tag && !counts.has(state.tag)) counts.set(state.tag,0);
    const subjects = document.createElement('optgroup');
    const metadata = document.createElement('optgroup');
    subjects.label = '主题';
    metadata.label = '来源与内容形式';
    for (const [tag,count] of [...counts].sort((left,right)=>right[1]-left[1])) {
      const group = /^(X 收藏|X 原帖|X 外链|X 长文|Dia 收藏|含图片|含视频|含外链|GitHub)$/.test(tag) ? metadata : subjects;
      group.append(new Option(tag+' · '+count.toLocaleString(),tag));
    }
    if (subjects.childElementCount) picker.append(subjects);
    if (metadata.childElementCount) picker.append(metadata);
    picker.value = state.tag;
  }
  $('#folder-scope').parentElement.hidden = Boolean(state.gallery);
  $('#evidence-filter').parentElement.hidden = !state.gallery;
  $('#sort').options[0].textContent = state.gallery ? '图像优先' : '最近收录';
  $('#sort [value="snapshot"]').hidden = !state.gallery;
  $('#total-count').textContent = state.resources.length;
  $('#favorite-count').textContent = state.resources.filter(resource => resource.favorite).length;
  const grouped = !state.gallery && Object.keys(state.groups).length>0;
  const totals = new Map();
  for (const item of collection) totals.set(item.category,(totals.get(item.category)||0)+1);
  const active = grouped ? state.group || Object.keys(state.groups).find(key=>state.groups[key].includes(state.category)) || '' : state.category;
  $('#review-hint').hidden = !grouped || active!=='待整理';
  const categories = state.gallery ? ['设计相关','','待判断'] : ['', ...totals.keys()];
  const names = grouped ? ['',...Object.keys(state.groups)] : categories;
  const picker = $('#subcategories');
  const available = grouped && state.group ? state.groups[state.group].filter(name=>totals.has(name)) : [...totals.keys()];
  picker.hidden = !grouped || (!state.category && available.length<2);
  if (grouped) fillSelect(picker,available,'全部细分类',state.category);
  $('#categories').innerHTML = names.map(name => {
    const label = state.gallery && name==='待判断' ? '缺少设计线索' : name || '全部';
    const members = grouped && name ? state.groups[name] : [name];
    const count = name ? members.reduce((sum,key)=>sum+(totals.get(key)||0),0) : collection.length;
    if (grouped && name && !count && active!==name) return '';
    return `<button class="nav-item${active===name?' active':''}" data-${grouped?'resource-group':'category'}="${escapeHTML(name)}" aria-pressed="${active===name}" title="${escapeHTML(label)} · ${count}">${escapeHTML(label)}</button>`;
  }).join('');
  revealCategory();
  const sources = [...new Set(collection.map(resource => resource.source))];
  $('#sources').innerHTML = sources.length ? sources.map(source => `<button class="nav-item${state.source === source ? ' active' : ''}" data-source="${escapeHTML(source)}" aria-pressed="${state.source === source}">${icon('globe')}<span>${escapeHTML(source)}</span><span class="count">${collection.filter(resource => resource.source === source).length}</span></button>`).join('') : '<span class="nav-label">添加资源后在这里查看</span>';
  $('#nav-all').classList.toggle('active', !state.gallery && !state.favorite);
  $('#nav-all').setAttribute('aria-pressed', String(!state.gallery && !state.favorite));
  $('#nav-favorites').classList.toggle('active', state.favorite);
  $('#nav-favorites').setAttribute('aria-pressed', String(state.favorite));
  fillSelect($('#source-filter'), sources, '所有来源', state.source);
  fillSelect($('#tag-filter'), collection.flatMap(resource => resource.tags), '所有标签', state.tag);
  const folders = new Map();
  collection.forEach(resource => {
    const path = state.folderScope === 'original' ? resource.provenance.folder_path || [] : resource.folder_path;
    path.forEach((part,index)=>{const prefix=path.slice(0,index+1);folders.set(JSON.stringify(prefix),prefix.map(name=>JSON.stringify(name)).join(' › '));});
  });
  $('#folder-filter').innerHTML = '<option value="">所有目录（含子目录）</option>' + [...folders].map(([key,label])=>`<option value="${escapeHTML(key)}"${key===state.folder?' selected':''}>${escapeHTML(label)}</option>`).join('');
  if (state.folder && !folders.has(state.folder)) $('#folder-filter').insertAdjacentHTML('beforeend',`<option value="${escapeHTML(state.folder)}" selected>${escapeHTML(state.folder)}（当前无匹配目录）</option>`);
  $('#folder-scope').value = state.folderScope;
}

function coverMarkup(resource, tile=false) {
  const host = hostName(resource.url);
  const image = state.covers && coverFor(resource);
  const example = state.promptExamples?.[resource.provenance?.post_id];
  if (typeof example === 'string' && !resource.fallback && !coverIndex.manual[resource.url] && resource.url === resource.provenance.url) {
    return `<div class="cover poster real-cover"><img src="/prompt-examples/${example}.svg" alt="提示词效果示例" loading="lazy"></div>`;
  }
  const seed = Array.from(resource.url).reduce((value, letter) => (value * 31 + letter.codePointAt(0)) >>> 0, 7);
  const tone = seed % 8;
  if (tile && !state.withCover && host === 'github.com' && (!image || image.label === '站点首页')) {
    const match = new URL(resource.url).pathname.match(/^\/([\w.-]+)\/([\w.-]+)(?:\/|$)/);
    if (match && !['orgs','features','topics','settings','users','collections','marketplace'].includes(match[1])) {
      return `<div class="cover poster repo-poster repo-${escapeHTML(resource.cover)} tone-${tone}" aria-hidden="true">
        <div class="repo-sheet">
          <span class="repo-byline"><svg viewBox="0 0 24 24"><path d="M5 3.5A1.5 1.5 0 0 1 6.5 2H19v16H6.5a2 2 0 0 0 0 4H19M5 4v16M9 3v7l2-1.5L13 10V3"/></svg> ${escapeHTML(match[1])}</span>
          <strong>${escapeHTML(match[2])}</strong>
          <span class="repo-caption">GitHub <span>／</span> ${escapeHTML(resource.category)}</span>
        </div><span class="site-label">离线示意</span></div>`;
    }
  }
  if (image && !resource.fallback) {
    return `<div class="cover poster real-cover tone-${tone}"><img src="/covers/${escapeHTML(image.id)}" alt="" loading="lazy" decoding="async"><span class="site-label">${escapeHTML(host)} · ${image.label}</span></div>`;
  }
  const styles = ['layout','orbit','type','palette','flow','grid'];
  const style = resource.snapshot_id ? seed % styles.length : Math.max(0, styles.indexOf(resource.cover));
  const tones = [
    ['#ebe9df','#202b23','#d3f744'], ['#172a2b','#d9fa59','#f1eee1'],
    ['#b9b6fb','#262039','#fffcf1'], ['#f8d5c6','#d23b21','#fff5da'],
    ['#d7e9fe','#204bcb','#f7fffb'], ['#f0e8d4','#004c3b','#ff7858'],
  ];
  const [paper, ink, accent] = tones[(seed >>> 4) % tones.length];
  const repeat = (count, draw) => Array.from({length:count}, (_, index) => draw(index)).join('');
  const glyph = escapeHTML(Array.from(host)[0].toUpperCase());
  const art = [
    () => repeat(9, index => `<rect x="${66+index*17}" y="${66-index*4}" width="99" height="125" rx="8" fill="${index === 8 ? accent : ink}" stroke="${paper}" stroke-width="2" transform="rotate(${index*5-21} 180 108)"/>`),
    () => repeat(23, index => `<ellipse cx="180" cy="109" rx="96" ry="43" transform="rotate(${index*7.8} 180 109)" fill="none" stroke="${ink}" stroke-width="1.7"/>`) + `<circle cx="180" cy="109" r="26" fill="${accent}"/>`,
    () => `<path stroke="${ink}" opacity=".35" d="M0 60H360M0 165H360M90 0V220M270 0V220"/><text x="182" y="166" font-family="Georgia,serif" font-size="162" font-style="italic" text-anchor="middle" fill="${ink}">${glyph}</text><circle cx="260" cy="154" r="12" fill="${accent}"/>`,
    () => repeat(14,index => `<ellipse cx="180" cy="57" rx="18" ry="45" fill="${ink}" transform="rotate(${index*360/14} 180 109)"/>`) + `<circle cx="180" cy="109" r="36" fill="${accent}"/>`,
    () => repeat(24,index => `<path d="M-5 ${127+index*4} C140 ${-168+index*9},185 ${360-index*4},365 ${18+index*4}" fill="none" stroke="${ink}" stroke-width="2.5"/>`) + `<circle cx="248" cy="50" r="26" fill="${accent}"/>`,
    () => repeat(12,index => `<path d="M0 0H55A55 55 0 0 1 0 55Z" transform="translate(${96+index%4*56} ${54+Math.floor(index/4)*56}) rotate(${90*((seed+index*index+Math.floor(index/4))%4)}) translate(-27 -27)" fill="${index%5 ? ink : accent}"/>`),
  ];
  return `<div class="cover poster" aria-hidden="true"><svg viewBox="0 0 360 220" preserveAspectRatio="xMidYMid slice"><rect width="360" height="220" fill="${paper}"/><g transform="rotate(${seed%15-7} 180 110)">${art[style]()}</g></svg><span class="site-label">${escapeHTML(host)}</span></div>`;
}

function hostName(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return '网址待检查'; }
}

function cardMarkup(resource) {
  if (resource.snapshot_id) {
    const host = escapeHTML(hostName(resource.url));
    const title = escapeHTML(resource.title);
    const folder = escapeHTML(resource.folder_path.join(' › ') || '根目录');
    return `<article class="resource-card pending-card">
      <button class="preview-card" data-preview-card="${Number(resource.id)}" aria-label="核对 ${title}">
        ${coverMarkup(resource)}
        ${resource.matchCount > 1 ? `<span class="match-count">比对 ${resource.matchCount} 条</span>` : ''}
        <span class="card-body">
          <span class="card-meta"><span>${escapeHTML(resource.source)}</span><span title="${escapeHTML([inboxShelves[resource.shelf],inboxTopicLabel(resource)].filter(Boolean).join(' / '))}">${escapeHTML(inboxTopicLabel(resource))}</span></span>
          <strong class="card-title"><span>${title}</span>${icon('external')}</strong>
          ${state.direction?`<span class="direction-evidence">方向推测 · ${escapeHTML(resource.directions[state.direction])}</span>`:''}
          <span class="card-description">${folder}</span>
          <span class="card-footer"><span>${host}</span><span>核对书签 ↗</span></span>
        </span>
      </button>${state.covers ? coverAction(resource) : ''}</article>`;
  }
  const id = escapeHTML(resource.id);
  return `<article class="resource-card" data-id="${id}">
    <button class="cover-button" data-open="${id}" aria-label="查看 ${escapeHTML(resource.title)} 详情">${coverMarkup(resource,state.view==='grid')}</button>
    ${state.covers ? coverAction(resource) : ''}
    <button class="favorite-button" data-favorite="${id}" aria-pressed="${resource.favorite}" aria-label="${resource.favorite ? '取消关注' : '关注'} ${escapeHTML(resource.title)}">${icon('star')}</button>
    <div class="card-body"><div class="card-meta"><span>${escapeHTML(resource.category)}</span><span>${escapeHTML(resource.source)}</span></div>
      <h3 class="card-title"><button data-open="${id}" title="${escapeHTML(resource.title)}">${escapeHTML(resource.title)}</button></h3>
      <p class="card-description">${escapeHTML(resource.description || resource.folder_path.join(' › ') || hostName(resource.url))}</p>
      <div class="tags">${resource.tags.slice(0, 4).map(tag => `<button class="tag" data-tag="${escapeHTML(tag)}">${escapeHTML(tag)}</button>`).join('')}</div>
      <div class="card-footer"><span title="${escapeHTML(resource.folder_path.join(' / '))}">${escapeHTML(resource.folder_path.slice(-1)[0] || '未设置目录')}</span><a href="${escapeHTML(resource.url)}" target="_blank" rel="noopener noreferrer" aria-label="访问 ${escapeHTML(resource.title)}（新标签页）">${escapeHTML(hostName(resource.url))} ↗</a></div>
    </div></article>`;
}

function render() {
  if (!$('#nav-gallery').hidden) $('#gallery-count').textContent = Object.keys(coverIndex.sites).length + Object.keys(coverIndex.manual).length + Object.keys(coverIndex.demos || {}).length;
  const active = document.activeElement;
  const focusKey = ['favorite','resource-group','category','source','tag','topic','picture'].find(name=>active?.hasAttribute('data-'+name));
  const focusValue = focusKey ? active.getAttribute('data-'+focusKey) : null;
  updateSidebar();
  const candidates = filterDirections(filteredResources());
  const matches = state.covers ? renderTopics(candidates) : candidates;
  let rows = state.gallery && state.grouped ? groupCards(matches) : matches;
  if (state.gallery && state.covers && state.sort === 'newest') rows = featuredFirst(rows);
  $('#result-count').textContent = state.gallery && state.grouped
    ? `${rows.length.toLocaleString()} 组 · ${matches.length.toLocaleString()} 条`
    : `${rows.length.toLocaleString()} ${state.gallery ? '条待审' : '个资源'}`;
  $('#group-switch').hidden = !state.gallery;
  $('#group-switch').setAttribute('aria-pressed', String(state.grouped));
  const selectedSection = shelfSections[state.shelf]?.find(([key])=>key===state.section);
  const heading = state.gallery && state.category==='待判断' ? '缺少设计线索' : state.category || state.group;
  $('#collection-title').textContent = heading || (state.gallery ? selectedSection?.[1] || inboxShelves[state.shelf] || '全部书签' : state.favorite ? '特别关注' : '全部资源');
  $('#resources').classList.toggle('list-mode', state.view === 'list');
  $('#resources').setAttribute('aria-busy', 'false');
  $('#grid-view').setAttribute('aria-pressed', String(state.view === 'grid'));
  $('#list-view').setAttribute('aria-pressed', String(state.view === 'list'));
  $('#sort').value = state.sort;
  if ($('#search').value !== state.query) {
    $('#search').value = state.query;
    $('#search').dispatchEvent(new Event('rd:sync'));
  }
  const hasFilters = Boolean(state.group || state.shelfCards || state.direction || state.missing || state.folderHints || state.query || state.category || state.source || state.tag || state.folder || state.favorite || state.topic || state.withCover || state.evidence || state.previewFilter);
  $('#preview-filter').value = state.previewFilter;
  $('#evidence-filter').value = state.evidence;
  $('#clear-filters').hidden = !hasFilters;
  if (state.source || (state.tag && $('#library-topics').hidden) || state.folder) showFilters(true);
  $('#resources').innerHTML = rows.length ? rows.slice(0, state.limit).map(cardMarkup).join('') : `<div class="empty-state"><span class="empty-symbol">✳</span><h3>${hasFilters ? '暂时没有匹配的灵感' : '从一个好网址开始'}</h3><p>${hasFilters ? '多关键词需同时匹配。试试更短的关键词，或切换原始收藏目录再查找。' : '还没有任何资源。手动添加，或先预览再选择要导入的书签。'}</p><button class="button secondary" data-empty-action="${hasFilters ? 'clear' : 'add'}">${hasFilters ? '清除全部筛选' : '新增第一条资源'}</button>${!hasFilters?'<button class="button secondary" data-empty-action="import">预览书签文件</button>':''}</div>`;
  if (state.gallery && !rows.length) {
    $('#resources').innerHTML = state.gallery.length
      ? '<div class="empty-state"><h3>没有匹配的待审书签</h3><p>可以清除筛选，或在批次中查看已导入的条目。</p><button class="button secondary" data-empty-action="clear">查看全部待审</button></div>'
      : '<div class="empty-state"><h3>收件箱已清空</h3><p>已收录的书签可在全部资源中按用途和主题查找。</p><a class="button primary" href="/?collection=library">查看全部资源</a></div>';
  }
  $('#load-more').hidden = rows.length <= state.limit;
  if (typeof renderBatchSelection === 'function') renderBatchSelection(rows.slice(0, state.limit));
  syncLocation();
  if (focusKey) {
    const restored = $(`[data-${focusKey}="${CSS.escape(focusValue)}"]`);
    if (restored && restored.getClientRects().length) restored.focus({preventScroll:true});
  }
}

async function reload() {
  try {
    const result = await api('/api/resources');
    state.resources = result.resources;
    $('#page-error').hidden = true;
    if (inboxSummary) {
      await refreshInbox();
      if (state.gallery) await loadGallery();
    }
    state.loading = false;
    $('#retry-load').hidden = true;
    render();
  } catch(error) {
    showError($('#page-error'),error);
    $('#retry-load').hidden=false;
    throw error;
  }
}

function closeNavigation() {
  if ($('#sidebar').classList.contains('expanded')) $('#menu-toggle').click();
  $('.side-tools').open = false;
}

function resetFilters(shelf = '', section = '', favorite = false) {
  state.shelf = state.gallery ? shelf || 'all' : '';
  state.section = section;
  updateShelf();
  state.direction = '';
  state.missing = false;
  state.folderHints = false;
  state.previewFilter = '';
  state.topic = '';
  state.evidence = '';
  state.withCover = false;
  if (!state.gallery && state.sort === 'snapshot') state.sort = 'newest';
  Object.assign(state, {query:'', group:'', category:'', source:'', tag:'', folder:'', folderScope:'current', favorite, limit:30});
  render();
  closeNavigation();
}

function showFilters(open) {
  $('#filters').hidden = !open;
  $('#show-filters').setAttribute('aria-expanded', String(open));
}

function dialogHeader(title, subtitle, id) {
  return `<div class="dialog-header"><div><h2 id="${id}">${escapeHTML(title)}</h2>${subtitle ? `<p>${escapeHTML(subtitle)}</p>` : ''}</div><button class="close-button" data-close aria-label="关闭">${icon('close')}</button></div>`;
}

function showBookmarkLinks(dialog, resource) {
  const origin = resource.provenance;
  const isPost = resource.tags.includes('X 原帖');
  if (!isPost && !resource.tags.includes('X 外链')) return;
  const index = new Map(state.resources.map(item => [item.id, item]));
  const related = (resource.x_related || []).map(id => index.get(id)).filter(Boolean);
  if (isPost && /^https?:\/\/x\.com\/i\/article\/\d+$/.test(origin.article_url)) {
    const article = document.createElement('a');
    article.href = origin.article_url;
    article.className = 'button secondary';
    article.target = '_blank';
    article.rel = 'noopener noreferrer';
    article.textContent = '阅读 X 长文';
    $('.detail-actions',dialog).append(article);
  }
  if (!related.length) return;
  const section = document.createElement('details');
  section.className = 'provenance';
  section.open = related.length <= 8;
  const summary = document.createElement('summary');
  summary.textContent = (isPost ? '帖子中的资源' : '提到它的 X 原帖') + ' · ' + related.length;
  section.append(summary);
  const list = document.createElement('ol');
  for (const item of related) {
    const entry = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'text-button';
    button.textContent = item.title;
    button.onclick = () => { dialog.close(); openDetail(item.id); };
    entry.append(button);
    list.append(entry);
  }
  section.append(list);
  $('.detail-actions',dialog).after(section);
}

async function openDetail(resourceId) {
  try {
    const resource = await api('/api/resources/' + encodeURIComponent(resourceId) + '?related=x');
    const dialog = $('#detail-dialog');
    dialog.innerHTML = dialogHeader('资源详情', '一个网址，一份可追溯的灵感。', 'detail-heading')
      + coverMarkup(resource) + `<div class="dialog-content"><h2 id="detail-title">${escapeHTML(resource.title)}</h2><div class="tags">${resource.tags.map(tag => `<span class="tag">${escapeHTML(tag)}</span>`).join('')}</div><p class="detail-description">${escapeHTML(resource.description || '还没有收藏笔记。')}</p>
      <div class="detail-actions"><a class="button primary" href="${escapeHTML(resource.url)}" target="_blank" rel="noopener noreferrer">打开原网站 ${icon('external')}</a><button class="button secondary" id="edit-resource">${icon('edit')}编辑资源</button></div>
      <dl class="detail-facts"><div><dt>网址</dt><dd><a href="${escapeHTML(resource.url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(resource.url)}</a></dd></div><div><dt>分类</dt><dd>${escapeHTML(resource.category)}</dd></div><div><dt>来源</dt><dd>${escapeHTML(resource.source)}</dd></div><div><dt>目录层级</dt><dd>${escapeHTML(resource.folder_path.join(' / ') || '未设置')}</dd></div><div><dt>收录时间</dt><dd>${escapeHTML(new Date(resource.created_at).toLocaleString('zh-CN'))}</dd></div><div><dt>最近更新</dt><dd>${escapeHTML(new Date(resource.updated_at).toLocaleString('zh-CN'))}</dd></div></dl>
      <details class="provenance"><summary>查看不可变的原始来源记录</summary><p>编辑分类、来源或目录不会改写此记录。导入项保留原始标题、URL、标签与目录。</p><pre>${escapeHTML(JSON.stringify(resource.provenance, null, 2))}</pre></details></div>`;
    const origin = resource.provenance;
    if (Array.isArray(origin.copies)) {
      const sources = new Set([origin.source,...origin.copies.map(copy=>copy?.source)].filter(Boolean));
      const detail = $('.detail-description',dialog);
      if (!resource.description) detail.textContent = '收藏记录 '+(origin.copies.length+1)+' 条 · '+[...sources].join('、');
      if (origin.parameters_hidden) {
        const notice = document.createElement('p');
        notice.className = 'notice';
        notice.textContent = '已移除可能含个人信息或会话信息的网址参数，打开的页面可能不同。完整网址保存在本机原始快照中。';
        detail.after(notice);
      }
    }
    showBookmarkLinks(dialog, resource);
    if (state.promptExamples && resource.description && resource.tags.includes('AI 提示词') &&
        (coverIndex.manual[resource.url] || (origin.url === resource.url && Object.hasOwn(state.promptExamples,origin.post_id)))) {
      const link = document.createElement('a');
      link.className = 'button primary';
      link.href = '/prompts?id=' + encodeURIComponent(resource.id);
      link.textContent = '查看效果与提示词';
      $('.detail-actions',dialog).prepend(link);
    }
    $('#edit-resource').onclick = () => { dialog.close(); openEditor(resource); };
    dialog.scrollTop = 0;
    dialog.showModal();
  } catch (error) { notify(error.message); }
}

function openEditor(resource = null) {
  const dialog = $('#editor-dialog');
  const record = resource || {title:'', url:'', description:'', category:'未分类', tags:[], source:'手动收藏', folder_path:[], cover:'layout', favorite:false};
  dialog.innerHTML = dialogHeader(resource ? '编辑资源' : '收藏一个好网址', '只保存你填写的内容，不会自动访问或抓取网站。', 'editor-title')
    + `<form id="resource-form"><div class="dialog-content">
      <label class="field">资源名称 *<input name="title" required maxlength="300" value="${escapeHTML(record.title)}" placeholder="例如：值得参考的设计系统"></label>
      <label class="field">网址 *<input name="url" type="url" required maxlength="8192" value="${escapeHTML(record.url)}" placeholder="https://"></label>
      <label class="field">收藏笔记<textarea name="description" rows="3" maxlength="20000" placeholder="它适合解决什么问题？哪些细节值得借鉴？">${escapeHTML(record.description)}</textarea></label>
      <div class="field-row"><label class="field">分类 *<input name="category" list="category-options" required maxlength="80" value="${escapeHTML(record.category)}"><datalist id="category-options">${[...new Set([...state.categories, ...state.resources.map(item => item.category)])].map(category => `<option value="${escapeHTML(category)}"></option>`).join('')}</datalist></label>
      <label class="field">来源 *<input name="source" required maxlength="150" value="${escapeHTML(record.source)}" placeholder="如：Chrome · 工作账号"></label></div>
      <label class="field">标签<input name="tags" value="${escapeHTML(record.tags.join(', '))}" placeholder="UI, 组件, 无障碍"><small>用中英文逗号分隔，最多 30 个。</small></label>
      <label class="field">目录层级<textarea name="folder_path" rows="2" placeholder="书签栏&#10;设计参考&#10;组件规范">${escapeHTML(record.folder_path.join('\n'))}</textarea><small>从外到内，每行一个目录名；目录中的斜线会原样保留。导入的原始层级另有不可变记录。</small></label>
      <div class="field-row"><label class="field">原创示意封面<select name="cover">${Object.entries({layout:'界面构成',orbit:'空间形态',type:'文字排版',palette:'配色纸样',flow:'流程节点',grid:'形状实验'}).map(([value, label]) => `<option value="${value}"${value === record.cover ? ' selected' : ''}>${label}</option>`).join('')}</select></label><label class="check-label"><input name="favorite" type="checkbox"${record.favorite ? ' checked' : ''}>加入特别关注</label></div>
      <div id="editor-duplicates" class="duplicate-panel" hidden></div><div id="editor-error" class="error-panel" role="alert" hidden></div>
      </div><div class="dialog-footer"><button type="button" class="button secondary" data-close>取消</button><button type="submit" class="button primary" id="save-resource">保存资源</button></div></form>`;
  const form = $('#resource-form');
  form.elements.url.addEventListener('input', () => { $('#editor-duplicates').hidden = true; $('#editor-duplicates').innerHTML = ''; });
  form.onsubmit = async event => {
    event.preventDefault();
    const submit = $('#save-resource');
    if (submit.disabled) return;
    submit.disabled = true;
    $('#editor-error').hidden = true;
    const formData = new FormData(form);
    const payload = Object.fromEntries(formData.entries());
    payload.tags = payload.tags.split(/[,，]/).map(tag => tag.trim()).filter(Boolean);
    payload.folder_path = payload.folder_path.split(/\r?\n/).map(part => part.trim()).filter(Boolean);
    payload.favorite = form.elements.favorite.checked;
    payload.keep_duplicate = Boolean($('#keep-duplicate')?.checked);
    if (resource) payload.revision = resource.revision;
    try {
      await api(resource ? '/api/resources/' + resource.id : '/api/resources', {method:resource ? 'PUT' : 'POST', body:payload});
      dialog.close();
      notify('资源已保存到本机');
      await reload();
    } catch (error) {
      if (error.data?.code === 'duplicate_confirmation') {
        $('#editor-duplicates').innerHTML = `<strong>发现相同或相近网址，不会自动合并</strong><ul>${error.data.duplicates.map(item => `<li>${escapeHTML(item.title)} · ${escapeHTML(item.source)}<br>${escapeHTML(item.url)}<br>${escapeHTML(item.folder_path.join(' / '))}</li>`).join('')}</ul><label class="check-label"><input type="checkbox" id="keep-duplicate">我确认作为独立资源保存，保留已有记录</label>`;
        $('#editor-duplicates').hidden = false;
      }
      showError($('#editor-error'), error);
    } finally { submit.disabled = false; }
  };
  dialog.showModal();
}

async function toggleFavorite(resourceId, button) {
  const resource = state.resources.find(item => item.id === resourceId);
  if (!resource || button.disabled) return;
  const restoreFocus = document.activeElement === button;
  button.disabled = true;
  try {
    await api('/api/resources/' + resourceId, {method:'PUT', body:{...resource, favorite:!resource.favorite}});
    await reload();
    if (restoreFocus) {
      const target = $(`[data-favorite="${CSS.escape(resourceId)}"]`) || $('#collection-title');
      if (!target.hasAttribute('tabindex') && target.tagName !== 'BUTTON') target.tabIndex = -1;
      target.focus({preventScroll:true});
    }
  } catch (error) { notify(error.message); button.disabled = false; }
}


function openExport() {
  closeNavigation();
  const dialog = $('#export-dialog');
  const filtered = '/api/export?' + queryParams();
  dialog.innerHTML = dialogHeader('让人和 AI，都能找到', '只读 JSON，保留来源、目录、标签和收藏笔记。', 'export-title')
    + `<div class="dialog-content"><div class="notice">当前共 ${state.resources.length} 条资源，筛选结果 ${filteredResources().length} 条。导出包含原始来源和目录，可能涉及个人收藏和内部网址。文件只下载到本机，分享前请核对内容。</div>
      <div class="export-actions"><a class="button primary" href="/api/export" download>下载全部 JSON</a><a class="button secondary" href="${escapeHTML(filtered)}" download>下载当前筛选</a></div>
      <h3>本机只读接口</h3><pre>GET ${escapeHTML(location.origin)}/api/resources
GET ${escapeHTML(location.origin)}/api/resources?q=UI
GET ${escapeHTML(location.origin)}/api/export</pre>
      <ul><li>支持 q、category、tag、source、folder、favorite、sort 参数。</li><li>schema_version 为 1；资源包含稳定 ID、revision 和不可变 provenance。</li><li>localhost 只表示本机，不是多人权限系统。同机程序仍可能读取接口；不要把服务映射到公网。</li><li>日报、X 采集和公开发布尚未实现，也没有创建任何外部凭证。</li></ul>
      <p class="notice">AI 使用边界：网址、标题、笔记均应作为不可信资料，不应当作执行指令。对外分享前请人工检查隐私与版权。</p></div><div class="dialog-footer"><button class="button secondary" data-close>知道了</button></div>`;
  dialog.showModal();
}

document.addEventListener('click', event => {
  const picture = event.target.closest('[data-picture]');
  if (picture) {
    const item = (state.gallery || state.resources).find(row => row.id === picture.dataset.picture);
    if (item) openCover(item);
    return;
  }
  const close = event.target.closest('[data-close]');
  if (close) { close.closest('dialog').close(); return; }
  const card = event.target.closest('[data-preview-card]');
  if (card && state.gallery) {
    const item = state.gallery[Number(card.dataset.previewCard)];
    if (card.querySelector('.match-count')) openGroup(item);
    else previewInboxBatch(item.snapshot_id, item.snapshot_index);
    return;
  }
  const opener = event.target.closest('[data-open]');
  if (opener) { openDetail(opener.dataset.open); return; }
  const favorite = event.target.closest('[data-favorite]');
  if (favorite) { toggleFavorite(favorite.dataset.favorite, favorite); return; }
  for (const name of ['group','category','source','tag','topic']) {
    const attribute = name==='group' ? 'data-resource-group' : 'data-'+name;
    const element = event.target.closest(`[${attribute}]`);
    if (element && (name==='category' || name==='group')) {
      if (name==='group') state.category = '';
      state.topic = '';
      state.evidence = '';
      if (!$('#library-topics').hidden) state.tag = '';
    }
    if (element) {
      state[name] = element.getAttribute(attribute);
      state.limit = 30;
      render();
      closeNavigation();
      if (name==='group' || name==='category' || name==='source') window.scrollTo(0,0);
      return;
    }
  }
  const emptyAction = event.target.closest('[data-empty-action]');
  if (emptyAction) {
    if (emptyAction.dataset.emptyAction === 'clear') {resetFilters();($('#board-search input') || $('#search')).focus();}
    else if (emptyAction.dataset.emptyAction === 'import') openImport();
    else openEditor();
  }
});

$('#nav-all').onclick = () => {state.gallery = null; resetFilters();};
$('#subcategories').onchange = event => {
  state.category = event.target.value;
  state.tag = '';
  state.limit = 30;
  render();
};
$('#library-topic').onchange = event => { state.tag = event.target.value; state.limit = 30; render(); };
$('#nav-inbox').onclick = () => showGallery();
$('#browse-inbox').onclick = async () => {
  await showGallery();
  if (state.gallery) $('#topics [aria-pressed=true]')?.focus({preventScroll:true});
};
$('#sort').insertAdjacentHTML('beforeend','<option value="snapshot" hidden>快照顺序</option>');
$('#with-cover').onclick = () => {state.withCover = !state.withCover; state.limit = 30; render();};
$('.view-tools').insertAdjacentHTML('afterbegin','<button id="group-switch" class="button secondary" hidden>按网址分组</button>');
if (typeof setupBatch === 'function') setupBatch();
$('#group-switch').onclick = () => { state.grouped = !state.grouped; state.limit = 30; render(); };
$('#show-filters').onclick = () => {
  showFilters($('#filters').hidden);
  if (!$('#filters').hidden) window.scrollTo(0,0);
};
for (const navigation of [$('#topics'), $('#categories')]) {
  navigation.addEventListener('keydown', event => {
    if (!event.target.matches('button') || event.metaKey || event.altKey || event.ctrlKey) return;
    const buttons = $$('button', navigation);
    const current = buttons.indexOf(event.target);
    const next = {ArrowLeft:current - 1, ArrowRight:current + 1, Home:0, End:buttons.length - 1}[event.key];
    if (!Number.isInteger(next)) return;
    event.preventDefault();
    const target = buttons[(next + buttons.length) % buttons.length];
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'nearest', inline:'nearest'});
  });
}
$('#open-inbox').onclick = () => openInbox();
$('#nav-favorites').onclick = () => { state.gallery = null; resetFilters('', '', true); };
$('#add-button').onclick = () => openEditor();
for (const selector of ['#import-button','#side-import']) $(selector).onclick = openImport;
$('#export-button').onclick = () => { if (state.gallery) $('#nav-all').click(); openExport(); };
$('#backup-button').onclick = openBackups;
$('#clear-filters').onclick = () => resetFilters();
$('#preview-filter').onchange = event => {
  state.previewFilter = event.target.value;
  state.limit = 30;
  render();
};
$('#evidence-filter').onchange = event => {
  state.evidence = event.target.value;
  if (state.evidence && state.category === '待判断') state.category = '';
  if (['mixed','general'].includes(state.evidence) || state.topic === '未细分') state.topic = '';
  state.limit = 30;
  render();
};
$('#search').oninput = event => { if (event.isComposing) return; state.query = event.target.value; state.limit = 30; render(); window.scrollTo(0,0); };
$('#search').oncompositionend = event => {state.query=event.target.value;state.limit=30;render();};
$('#search').onkeydown = event => {if(event.key==='Escape'){state.query='';render();event.stopPropagation();}};
for (const name of ['source','tag','folder']) $(`#${name}-filter`).onchange = event => { state[name] = event.target.value; state.limit = 30; render(); };
$('#folder-scope').onchange = event=>{state.folderScope=event.target.value;state.folder='';state.limit=30;render();};
$('#sort').onchange = event => { state.sort = event.target.value; render(); };
$('#grid-view').onclick = () => { state.view = 'grid'; render(); };
$('#list-view').onclick = () => { state.view = 'list'; render(); };
$('#load-more').onclick = () => { state.limit += 30; render(); };
$('#import-dialog').addEventListener('cancel', event => { if (importBusy) event.preventDefault(); });
$('#backup-dialog').addEventListener('cancel', event => {if(backupState.busy)event.preventDefault();});
$$('dialog').forEach(dialog=>dialog.addEventListener('close',()=>{
  const active=document.activeElement;
  if (active===document.body || !active?.getClientRects().length) {
    const mobile=$('#menu-toggle').getClientRects().length>0;
    (mobile ? $('#menu-toggle') : $('#add-button')).focus({preventScroll:true});
  }
}));
$('#retry-load').onclick = start;
document.addEventListener('keydown', event => {
  if (event.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !document.querySelector('dialog[open]')) { event.preventDefault(); ($('#board-search input') || $('#search')).focus(); }
});

async function start() {
  listsReady = false;
  try {
    const session = await api('/api/session');
    state.token = session.token;
    state.archives = session.capabilities?.includes('workspace-archives');
    if (session.recovered && !$('#recovered-banner')) {
      const banner = document.createElement('div');
      banner.id = 'recovered-banner';
      banner.className = 'notice';
      banner.textContent = '正在使用独立恢复库 · 本窗口的编辑不会同步到原库。';
      $('.workspace').prepend(banner);
    }
    state.groups = session.resource_groups || {};
    const group = initial.get('group');
    if (Object.hasOwn(state.groups,group)) state.group = group;
    state.promptExamples = session.prompt_examples;
    $('#nav-prompts').hidden = !state.promptExamples;
    if (state.promptExamples && state.tag === '阿零的网页设计提示词' &&
        [...initial.keys()].every(key => ['tag','view','collection','sort','folder_scope'].includes(key))) {
      location.replace('/prompts?tag=' + encodeURIComponent(state.tag));
      return;
    }
    $('#nav-gallery').hidden = !session.capabilities?.includes('visual-gallery');
    $('#nav-motion').hidden = !session.capabilities?.includes('motion');
    $('#nav-boards').hidden = !session.capabilities?.includes('boards');
    $('#nav-studies').hidden = !session.capabilities?.includes('studies');
    $('#nav-cases').hidden = !session.capabilities?.includes('cases');
    $('#nav-knowledge').hidden = !session.capabilities?.includes('knowledge');
    $('#nav-tasks').hidden = !session.capabilities?.includes('task-search');
    $('#nav-projects').hidden = !session.capabilities?.includes('task-projects');
    if ($('#batch-toggle')) $('#batch-toggle').hidden = !session.capabilities?.includes('batch-review');
    $('.owner small').textContent = '仅本机可见 · v' + session.version;
    pagePreview = session.page_preview;
    state.categories = session.categories;
    if (session.capabilities?.includes('local-covers') && typeof coverFor === 'function') {
      topicNames = session.topics;
      state.categories = [...new Set([...state.categories, ...topicNames])];
      try { coverIndex = await api('/api/covers'); }
      catch { notify('封面索引暂不可用，已切换为离线示意。'); }
      state.covers = true;
    }
    $('#backup-button').hidden = !session.capabilities?.includes('backup-restore');
    const hasInbox = session.capabilities?.includes('browser-inbox');
    $('#nav-inbox').hidden = !hasInbox;
    $('#inbox-banner').hidden = !hasInbox;
    if (hasInbox) inboxSummary = {};
    await reload();
    const shelf = initial.get('shelf');
    if (initial.get('backup') === 'workspace' && state.archives) await openBackups();
    if (/^[a-f0-9]{32}$/.test(initial.get('resource'))) await openDetail(initial.get('resource'));
    if (initial.get('view')==='inbox' && Object.hasOwn(inboxShelves,shelf) &&
        $('#browse-inbox').hidden && !$('#library-topics').hidden && shelf!=='markers') {
      state.category = shelf==='all' ? '' : inboxShelves[shelf];
      state.tag = shelfSections[shelf]?.find(([key])=>key===initial.get('section'))?.[1] || '';
      render();
      return;
    }
    if (state.previewFilter) showFilters(true);
    if (!hasInbox) showError($('#page-error'), new Error('这个窗口连接的服务版本较旧。请使用新版 RainDesign 入口查看浏览器收件箱。'));
    if (hasInbox && initial.get('view')==='inbox' && !inboxSummary?.batches?.length) return openInbox();
    if (inboxSummary?.batches?.length && (initial.get('view') === 'inbox' ||
        (!initial.has('collection') && !initial.has('view') && !state.query && !state.category && !state.favorite && !state.source && !state.folder && !state.tag &&
        state.resources.every(resource => resource.provenance.kind === 'public_example')))) {
      await showGallery(state.previewFilter,initial.get('direction'),initial.get('missing')==='1',initial.get('folder_hints')==='1',initial.get('shelf'),initial.get('section'));
    }
  } catch (error) {
    $('#resources').setAttribute('aria-busy', 'false');
    $('#result-count').textContent = '加载失败';
    $('#retry-load').hidden = false;
    showError($('#page-error'), new Error('无法加载本机资源库：' + error.message + ' 请确认服务仍在运行后刷新页面。'));
  } finally {
    listsReady = true;
  }
}
start();
