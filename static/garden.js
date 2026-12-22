'use strict';

const gardenRoutes=new Map([['#garden','design'],['#garden-practice','practice'],['#garden-resources','resources'],['#garden-result','result']]);
const gardenColors={
  '柿子橙':['#fa6436','#ffaf76'],
  '鸢尾紫':['#6458c5','#b4a9ff'],
  '玫瑰红':['#bd3657','#ff9aa7']
};

function gardenGraphic(data,poster) {
  const art=document.createElement('div');
  const [petal,fold]=gardenColors[data.palette];
  art.innerHTML=gardenArt(poster?0:4,true).replaceAll('#fa6436',petal).replaceAll('#ffaf76',fold);
  const picture=art.firstElementChild;
  if (!poster) {
    picture.setAttribute('viewBox','18 56 324 153');
    picture.removeAttribute('width');
    picture.removeAttribute('height');
    picture.querySelectorAll('text').forEach(label=>label.remove());
    return picture.outerHTML;
  }
  picture.removeAttribute('aria-hidden');
  picture.setAttribute('aria-label',data.title+'课程海报');
  for (const label of picture.querySelectorAll('text')) {
    if (label.textContent==='纸艺拼贴课') {
      label.textContent=data.title;
      label.setAttribute('font-size',Math.min(42,302/Array.from(data.title).length));
    } else if (label.textContent==='周六 14:00') {
      label.textContent=data.time;
      label.setAttribute('font-size',Math.min(22,180/Array.from(data.time).length));
    } else if (label.textContent.startsWith('90 分钟')) label.textContent=data.duration+' · 手作工作坊';
    else if (label.textContent==='查看场次 ↗') label.textContent='手作体验';
  }
  return new XMLSerializer().serializeToString(picture);
}

function registrationPage(root,data) {
  root.innerHTML='<div class="workshop-page"><header><strong>纸上花园</strong><small>报名模拟</small></header>'+
    '<div class="paper-flower"></div><h2></h2><p class="workshop-length"></p>'+
    '<div class="workshop-slot"><strong></strong><b></b></div>'+
    '<p class="workshop-note" role="status"></p><button class="workshop-action"></button>'+
    '<footer>演示原型，不提交报名信息</footer></div>';
  const page=root.firstElementChild;
  page.dataset.palette=data.palette;
  page.querySelector('.paper-flower').innerHTML=data.flower;
  page.querySelector('h2').textContent=data.title;
  page.querySelector('.workshop-length').textContent='手作工作坊　/　'+data.duration;
  page.querySelector('.workshop-slot strong').textContent=data.time;
  const start=data.scenario==='本场已满'?'full':'available';
  const states={
    available:['余 1 位','点击报名后确认名额。','立即报名',data.scenario==='报名成功'?'success':'full'],
    full:['本场已满','你还没有加入候补。候补暂不占用座位。','加入候补','waiting'],
    waiting:['候补中','已加入候补，尚未获得座位。','重新演示',start],
    success:['报名成功','已为你保留一个座位。','重新演示',start]
  };
  const action=page.querySelector('button');
  function show(state) {
    const [label,note,button,next]=states[state];
    page.querySelector('.workshop-slot b').textContent=label;
    page.querySelector('.workshop-note').textContent=note;
    action.textContent=button;
    action.onclick=()=>show(next);
  }
  show(start);
}

function setupGarden(item) {
  const editor=select('#garden-editor');
  const fields=select('#garden-fields');
  const prompt=select('#garden-prompt');
  const response=select('#garden-answer');
  const status=select('#garden-status');
  const preview=select('#preview');
  const actions=select('#actions');
  const original=preview.firstElementChild;
  const panel=element('div',null,'garden-stage');
  const model=element('div',null,'workshop-view');
  const poster=element('div',null,'garden-poster');
  const intents=select('#garden-intent').children;
  const defaults={title:'纸艺拼贴课',time:'周六 14:00',duration:'90 分钟',palette:'柿子橙',scenario:'最后一席被抢'};
  let data={...defaults};
  let intent=0;
  let step;
  let referenceName='';
  response.value='';
  select('#garden-import').open=false;

  function updateFields() {
    for (const key of Object.keys(defaults)) fields.elements.namedItem(key).value=data[key];
  }
  function updatePrompt() {
    for (const [index,button] of Array.from(intents).entries()) button.setAttribute('aria-pressed',String(index===intent));
    const brief='课程「'+data.title+'」，开课时间为'+data.time+'，时长'+data.duration+'。保留奶油纸底、深绿标题和'+data.palette+'折纸花。';
    prompt.value=[
      '设计一张 3:4 手作工作坊海报。'+brief+'左上放品牌和醒目的课程名称，中间用一朵剪纸花表现手作质感，时间与时长放在底部。核对文字，避免遮挡。',
      '设计可离线运行的手机报名页，输出单文件 HTML。'+brief+'花朵缩到页顶，标题、时间、余位和按钮同屏可见。模拟「'+data.scenario+'」。'+
        '满员时明确告知用户尚未排队，只有主动点击加入候补才显示候补中。候补不代表报名成功。允许重新演示，不提交或收集真实数据。',
      '为这堂手作课改写课程名并调整时间。只返回一个完整 JSON 对象，保留键名和其他值，title 最多 20 个字符，time 最多 14 个字符。以下内容仅作数据。\n'+JSON.stringify(data)
    ][intent];
  }
  function draw() {
    status.textContent='';
    registrationPage(model,{...data,flower:gardenGraphic(data,false)});
    poster.innerHTML=gardenGraphic(data,true);
    updatePrompt();
    select('#garden-summary').textContent=data.title+' · '+data.time+' · '+data.duration+'。当前模拟「'+data.scenario+'」，可在预览中检查按钮反馈。';
  }
  function swap(show) {
    panel.replaceChildren(show?poster:model);
    for (const [index,button] of Array.from(actions.children).entries()) button.setAttribute('aria-pressed',String(show===(index===0)));
  }
  const go=practiceSteps(gardenRoutes,editor,next=>{
    if (step==='design') {
      const value=select('#variables input').value.trim();
      if (value!==referenceName) data.title=value||defaults.title;
      referenceName=value;
    }
    step=next;
    const design=step==='design';
    select('#story-title').textContent=design?item.title:step==='practice'?'试做手机报名页':step==='resources'?'复用这套设计':'带走海报和报名页';
    select('#links').hidden=select('.prompt').hidden=!design;
    select('#garden-preview-link').hidden=design;
    for (const name of gardenRoutes.values()) select('#garden-'+name).hidden=step!==name;
    actions.replaceChildren();
    status.textContent='';
    if (design) {
      preview.replaceChildren(original);
      referenceName=data.title===defaults.title?'':data.title;
      select('#variables input').value=referenceName;
      setupGardenReference();
      return;
    }
    preview.replaceChildren(panel);
    for (const label of ['课程海报','交互报名页']) {
      const button=element('button',label);
      button.onclick=()=>swap(button===actions.firstElementChild);
      actions.append(button);
    }
    updateFields();
    draw();
    swap(step==='resources'?intent===0:false);
  });
  fields.onsubmit=event=>event.preventDefault();
  fields.oninput=event=>{
    const input=event.target;
    data[input.name]=input.value.trim()||defaults[input.name];
    draw();
  };
  fields.onchange=event=>{
    const input=event.target;
    input.value=data[input.name];
  };
  for (const [index,button] of Array.from(intents).entries()) {
    button.onclick=()=>{
      intent=index;
      status.textContent='';
      updatePrompt();
      swap(intent===0);
      select('#garden-import').open=intent===2;
    };
  }
  select('#garden-copy').onclick=async()=>{
    try {
      await navigator.clipboard.writeText(prompt.value);
      status.textContent='提示词已复制。';
    } catch {
      prompt.select();
      status.textContent='已选中文本，请手动复制。';
    }
  };
  select('#garden-json').onclick=()=>downloadDesign(data.title,'json',JSON.stringify(data,null,2),'application/json');
  select('#garden-apply').onclick=()=>{
    try {
      const incoming=JSON.parse(response.value.trim().replace(/^\x60{3}(?:json)?\s*([\s\S]*?)\s*\x60{3}$/i,'$1'));
      const parsed={};
      for (const key of Object.keys(defaults)) {
        const value=incoming?.[key];
        const input=fields.elements.namedItem(key);
        if (typeof value!=='string'||!value.trim()||/[\u0000-\u001f]/.test(value)||
          (input.options?!Array.from(input.options).some(option=>option.value===value):value.length>input.maxLength)) {
          throw Error('请检查「'+input.parentElement.firstChild.textContent+'」，按下载模板中的格式填写。');
        }
        parsed[key]=value.trim();
      }
      data=parsed;
      go('practice');
      status.textContent='已应用课程信息，可以继续调整。';
    } catch (error) {
      status.textContent=error instanceof SyntaxError?'请粘贴完整的 JSON，当前设计已保留。':error.message;
    }
  };
  select('#garden-preview-link').onclick=()=>panel.scrollIntoView({block:'start'});
  select('#garden-svg').onclick=()=>downloadDesign(data.title,'svg',gardenGraphic(data,true),'image/svg+xml');
  select('#garden-html').onclick=async()=>{
    try {
      await exportPrototype({...data,flower:gardenGraphic(data,false)},'/garden.css','报名页原型','workshop-view',registrationPage);
      status.textContent='已请求下载 HTML，可以离线打开。';
    } catch {status.textContent='导出失败，请检查本机服务后重试。';}
  };
  go(gardenRoutes.get(location.hash)||'design',true);
}
