const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const player = $('#player');

const icons = {
  play:'M6 4l13 8-13 8Z',
  pause:'M7 5v14M17 5v14',
  restart:'M3 5v6h6M3 11a9 9 0 1 1 2 7',
};
function control(button, action, name, showText=false) {
  button.setAttribute('aria-label',name);
  button.title = name;
  button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${line(icons[action],'currentColor',action==='pause'?3:2)}</svg>${showText?name:''}`;
}

function prepare(example) {
  const article = document.createElement('article');
  article.innerHTML = `<button class="preview" aria-haspopup="dialog">
    <span class="stage" aria-hidden="true"><svg viewBox="0 0 400 276">${example.art}</svg></span>
    <strong>${example.title}</strong><small>${example.category} · ${example.duration/1000} 秒</small>
    </button><div class="clip-actions"><button></button><button></button></div>`;
  $('#examples').append(article);
  const animations = animateExample(example,article);
  const [toggle,restart] = article.querySelectorAll('.clip-actions button');
  const clip = {...example,article,toggle,animations,visible:false,enabled:!reduced.matches};
  control(restart,'restart','重播'+clip.title);
  restart.onclick = ()=>replay(clip);
  toggle.onclick = ()=>setPlaying(clip,!clip.enabled);
  article.querySelector('.preview').onclick = ()=>inspect(clip);
  return clip;
}

let active = null;
let frame;
const clips = examples.map(prepare);
function sync(clip) {
  const visible = active ? active===clip : clip.visible && !clip.article.hidden;
  const play = clip.enabled && visible && !document.hidden;
  for (const animation of clip.animations) {
    if (play && animation.playState!=='running') animation.play();
    if (!play && animation.playState!=='paused') animation.pause();
  }
}
function updateControls() {
  const playing = clips.some(clip=>!clip.article.hidden && clip.enabled);
  control($('#toggle-all'),playing?'pause':'play',playing?'全部暂停':'全部播放',true);
  document.body.classList.toggle('still',!playing);
}
function setPlaying(clip,enabled) {
  clip.enabled = enabled;
  control(clip.toggle,enabled?'pause':'play',(enabled?'暂停':'播放')+clip.title);
  sync(clip);
  updateControls();
  if (clip===active) {
    control($('#play'),enabled?'pause':'play',enabled?'暂停':'播放');
    updateTime();
  }
}
function replay(clip) {
  for (const animation of clip.animations) animation.currentTime = 0;
  setPlaying(clip,true);
}
function updateTime() {
  cancelAnimationFrame(frame);
  if (!active) return;
  const position = active.animations[0].currentTime % active.duration;
  $('#position').value = position;
  $('#time').textContent = (position/1000).toFixed(1)+'s';
  if (active.enabled && !document.hidden) frame = requestAnimationFrame(updateTime);
}
function inspect(clip) {
  active = clip;
  $('#example-title').textContent = clip.title;
  $('#note').textContent = clip.note;
  $('#motion-method').href='/#motion-'+clips.indexOf(clip);
  $('#position').max = clip.duration-1;
  $('#speed').value = '1';
  $('#player .stage').append(clip.article.querySelector('.stage svg'));
  player.showModal();
  clips.forEach(sync);
  setPlaying(clip,clip.enabled);
}
player.onclose = ()=>{
  active.article.querySelector('.stage').append($('#player .stage svg'));
  for (const animation of active.animations) animation.updatePlaybackRate(1);
  active = null;
  updateTime();
  clips.forEach(sync);
};
$('.close-button').onclick = ()=>player.close();
$('#play').onclick = ()=>setPlaying(active,!active.enabled);
control($('#restart'),'restart','重播');
$('#restart').onclick = ()=>replay(active);
$('#speed').onchange = event=>{
  for (const animation of active.animations) animation.updatePlaybackRate(Number(event.target.value));
};
$('#position').oninput = event=>{
  const time = event.target.valueAsNumber;
  setPlaying(active,false);
  for (const animation of active.animations) animation.currentTime = time;
  updateTime();
};

const observer = new IntersectionObserver(entries=>{
  for (const entry of entries) {
    const clip = clips.find(item=>item.article===entry.target);
    clip.visible = entry.isIntersecting;
    sync(clip);
  }
});
for (const clip of clips) {
  observer.observe(clip.article);
  setPlaying(clip,clip.enabled);
}
document.addEventListener('visibilitychange',()=>{
  clips.forEach(sync);
  updateTime();
});
reduced.onchange = event=>clips.forEach(clip=>setPlaying(clip,!event.matches));
if (/^#\d+$/.test(location.hash)) {
  const requested=clips[Number(location.hash.slice(1))];
  if (requested) inspect(requested);
}
$('#toggle-all').onclick = ()=>{
  const enabled = !clips.some(clip=>!clip.article.hidden && clip.enabled);
  clips.forEach(clip=>setPlaying(clip,enabled));
};
for (const group of ['全部',...new Set(clips.map(clip=>clip.category))]) {
  const button = document.createElement('button');
  const matches = clip=>group==='全部'||group===clip.category;
  button.innerHTML = `${group}<small>${clips.filter(matches).length}</small>`;
  button.setAttribute('aria-pressed',String(group==='全部'));
  button.onclick = ()=>{
    for (const item of $('#groups').children) item.setAttribute('aria-pressed',String(item===button));
    for (const clip of clips) {
      clip.article.hidden = !matches(clip);
      sync(clip);
    }
    updateControls();
  };
  $('#groups').append(button);
}
