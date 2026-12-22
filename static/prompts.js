'use strict';

const find = selector => document.querySelector(selector);
const params = new URLSearchParams(location.search);
const strip = find('main nav');
const dialog = find('dialog');
const statusLine = find('#status');
let items = [];
let selected = 0;

async function read(path, token) {
  const response = await fetch(path, {headers:token ? {'X-RainDesign-Token':token} : {}});
  if (!response.ok) throw Error('资源暂时不可用，请刷新重试。');
  return response.json();
}

function show(index) {
  selected = (index + items.length) % items.length;
  const item = items[selected];
  const {resource, title, image, custom} = item;
  find('#count').textContent = (selected + 1) + ' / ' + items.length;
  find('h2').textContent = title;
  const origin = resource.provenance;
  const curated = origin.kind === 'curated_prompt' && custom && origin.cover_id === custom;
  find('#caption').textContent = curated ? (origin.image_type === 'frame' ? '演示视频截图' : '设计参考图') + ' · 提示词整理版'
    : custom ? '本地配图' : 'RainDesign 根据提示词制作的首屏示例';
  for (const picture of [find('#preview'),find('dialog img')]) {
    picture.alt = title + '效果示例';
    picture.src = image;
  }
  setupReferenceDownload(find('#save-image'),image,title);
  setupImageCopy(find('#copy-image'),find('#preview'));
  showPromptEditor(find('.prompt-editor'),resource.id,{prompt:resource.description});
  Array.from(strip.children).forEach((button, offset) => {
    if (offset === selected) button.setAttribute('aria-current','true');
    else button.removeAttribute('aria-current');
  });
  const active = strip.children[selected];
  strip.scrollLeft += active.getBoundingClientRect().left - strip.getBoundingClientRect().left
    + (active.offsetWidth - strip.clientWidth) / 2;
  if (dialog.open) dialog.scrollTo(0,0);
  params.set('id',resource.id);
  history.replaceState(null,'','/prompts?' + params);
}

async function start() {
  const session = await read('/api/session');
  if (params.has('tag')) find('#return-gallery').href='/prompts?tag='+encodeURIComponent(params.get('tag'));
  items=await promptLibrary(read,session,params.get('tag'));
  for (const [index,{title,image}] of items.entries()) {
    const button = document.createElement('button');
    const thumbnail = new Image();
    thumbnail.alt = '';
    thumbnail.src = image;
    const label = document.createElement('span');
    label.textContent = title;
    button.append(thumbnail,label);
    button.onclick = () => show(index);
    strip.append(button);
  }
  if (!items.length) {
    statusLine.textContent = '还没有效果图。给带有「AI 提示词」标签的资源添加笔记和配图后，即可在这里查看。';
    return;
  }
  const initial = items.findIndex(item => item.resource.id === params.get('id'));
  if (params.has('id') && initial < 0) {
    const back = document.createElement('a');
    back.href = '/prompts';
    back.textContent = '返回画廊 ↗';
    statusLine.textContent = '这条提示词或配图已不在画廊中。';
    statusLine.append(back);
    return;
  }
  statusLine.hidden = true;
  find('main').hidden = false;
  find('#controls').hidden = items.length < 2;
  show(Math.max(0,initial));
}

find('#enlarge').onclick = () => dialog.showModal();
dialog.onclick = () => dialog.close();
find('#next').onclick = () => show(selected + 1);
find('#prev').onclick = () => show(selected - 1);
document.addEventListener('keydown',event => {
  if (event.target.closest?.('input,textarea,select')) return;
  if (!items.length || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    show(selected + (event.key === 'ArrowRight' ? 1 : -1));
    if (strip.contains(document.activeElement)) strip.children[selected].focus({preventScroll:true});
  }
});
start().catch(error => {
  statusLine.hidden = false;
  statusLine.textContent = error.message;
});
