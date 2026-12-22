function gardenArt(step,second) {
  const ink='#163f34',paper='#fff8e7',orange='#fa6436',gold='#ffca46';
  const blue=step===1 && second;
  const solid=step===2 && !second;
  const petal=blue?'#6e63d9':orange,fold=blue?'#b4a9ff':'#ffaf76';
  const text=(left,top,size,label,color=ink,weight=600,anchor='start')=>
    '<text x="'+left+'" y="'+top+'" fill="'+color+'" font-weight="'+weight+'" font-size="'+size+'" text-anchor="'+anchor+'">'+label+'</text>';
  const line=(start,end,top)=>'<path d="M'+start+' '+top+'H'+end+'" stroke="'+ink+'" stroke-width="1.3"/>';
  const flower=Array.from({length:9},(_,index)=>{
    const arc=solid?'M-5 0Q-48-96 0-87Q48-96 5 0Z':'M-4 0L-24-67L-13-85L13-89L24-63L4 0Z';
    return '<g transform="rotate('+index*40+')"><path fill="'+petal+'" d="'+arc+'"/>'+
      (solid?'':'<path fill="'+fold+'" d="M1-10L13-89L24-63Z"/>')+'</g>';
  }).join('');
  const plant='<g fill="'+ink+'"><path d="M-4 5L6 0L-3 137L-12 138Z"/>'+
    '<path d="M-8 128Q-79 127-130 54Q-49 40-8 128Z"/><path fill="#5f8754" d="M-8 128L-130 54Q-49 40-8 128Z"/>'+
    '<path d="M-7 115Q37 20 130 26Q115 103-7 115Z"/><path fill="#648d57" d="M-7 115Q37 20 130 26Z"/>'+
    flower+'<circle r="32" fill="'+ink+'"/><circle r="23" fill="'+gold+'"/>'+
    '<path d="M-13-3l7-9 5 6-8 7zm15 15 5-10 6 3-3 9z"/></g>';
  const star='<path d="M0-18L4-5L16 0L4 4L0 18L-4 4L-16 0L-4-5Z"/>';
  const bouquet='<g transform="translate(174 0)">'+plant+'</g><g fill="'+ink+'" transform="translate(58 -44) rotate(14)">'+star+
    '</g><g fill="'+gold+'" transform="translate(299 -62) scale(1.4)">'+star+'</g><circle cx="299" cy="118" r="10" fill="'+orange+'"/>';
  let art='';
  if(step<4) {
    const large=step===0&&!second;
    art='<g transform="translate(0 '+(step===3&&!second?174:241)+')">'+bouquet+'</g><g class="vis-type">'+
      text(25,32,11,'P A P E R   /   G A R D E N')+text(335,32,11,'VOL. 04',ink,600,'end')+
      line(25,335,44)+text(24,83,large?38:19,'纸上花园',ink,750)+text(23,128,large?19:42,'纸艺拼贴课',ink,800)+
      line(25,335,398)+text(25,433,22,'周六 14:00',ink,750)+text(25,458,13,'90 分钟 · 手作工作坊')+
      '<rect x="216" y="414" width="120" height="42" rx="21" fill="'+ink+'"/>'+text(276,441,15,'查看场次 ↗',paper,650,'middle')+'</g>';
  } else {
    const color=step===4&&!second?'#c3431e':ink;
    const full=step===5;
    art=text(22,35,16,'‹　纸上花园')+text(332,35,18,'···',ink,700,'end')+
      '<rect x="18" y="56" width="324" height="153" rx="12" fill="#f5e8c8"/>'+
      '<g transform="translate(78 118) scale(.58)">'+bouquet+'</g>'+
      text(23,254,27,'纸艺拼贴课',color,750)+text(24,283,14,'手作工作坊　/　90 分钟')+line(24,336,307)+
      text(24,348,21,'周六 14:00',color,700)+text(333,348,15,full?'本场已满':'余 1 位',ink,650,'end')+
      text(24,377,13,full?'候补暂不占用座位':'确认报名后保留座位')+
      '<rect x="23" y="401" width="314" height="56" rx="15" fill="'+orange+'"/>'+
      text(180,436,18,full&&second?'加入候补':'立即报名','#201f17',700,'middle');
  }
  return '<svg viewBox="0 0 360 480" width="720" height="960" aria-hidden="true" font-family="Arial, PingFang SC, Microsoft YaHei, sans-serif">'+
    '<rect width="360" height="480" fill="'+paper+'"/>'+art+'</svg>';
}

function setupVisual(course,library,{initialStep=0,onStep=()=>{},onDirty=()=>{}}={}) {
  const project=course.visual;
  const field=name=>document.getElementById('vis-'+name);
  const pair=field('pair');
  const steps=field('steps');
  const code=number=>'V'+String(number+1).padStart(2,'0');
  const work=project.steps.map(()=>({choice:null,answer:'',records:[]}));
  const resources=library.entry(field('kit'),'V01');
  let index=initialStep;
  field('title').textContent=project.title;
  field('brief').textContent=project.brief;
  for(const rule of project.rules)field('rules').append(make('p',rule));
  function size() {
    const width=Math.round(pair.querySelector('svg').getBoundingClientRect().width);
    return (pair.classList.contains('art')?'无字底图 · ':'')+(pair.classList.contains('small')?'缩略图':'适应画面')+' · '+(pair.classList.contains('gray')?'灰度':'原色')+' · 单稿宽 '+width+' CSS px';
  }
  function measure() {
    field('size').textContent=size();
  }
  function choiceLabel(number,choice) {
    return choice===null?'未选':(choice?'B':'A')+'　'+project.steps[number].options[choice];
  }
  function sync() {
    const current=work[index];
    for(const [number,button] of [...pair.children].entries())button.setAttribute('aria-pressed',number===current.choice);
    field('save').disabled=current.choice===null;
    field('count').textContent='已记录 '+work.filter(item=>item.records.length).length+' / '+work.length;
    field('status').textContent=current.records.length?'本步已记录 '+current.records.length+' 轮，可调整后再记录。':'选一稿并写下理由，再记录观察条件。';
  }
  function select(number) {
    index=number;
    const step=project.steps[number];
    for(const [position,button] of [...steps.children].entries()) {
      if(position===number)button.setAttribute('aria-current','step');
      else button.removeAttribute('aria-current');
    }
    for(const key of ['question','task','prompt','example','check'])field(key).textContent=step[key];
    field('variable').textContent='只变一项 · '+step.variable;
    field('output').textContent=code(index)+'　/　'+step.output;
    field('answer').value=work[index].answer;
    field('art').hidden=index!==3;
    field('art').setAttribute('aria-pressed',false);
    pair.classList.remove('art');
    field('save').textContent='下载所选 SVG ↓';
    field('copy').textContent='复制题面与提示词';
    field('image').hidden=!step.image_prompt;
    field('image').open=false;
    field('image-text').textContent=step.image_prompt||'';
    field('copy-image').textContent='复制生图提示词';
    field('next').textContent=index===work.length-1?'导出评审单 ↓':'下一步 →';
    for(const key of ['ask','hint','sample'])field(key).open=false;
    pair.replaceChildren();
    step.options.forEach((label,option)=>{
      const button=make('button','');
      button.innerHTML=gardenArt(number,Boolean(option));
      button.append(make('span',(option?'B':'A')+' · '+label));
      button.onclick=()=>{work[index].choice=option;sync();onDirty(true);};
      pair.append(button);
    });
    resources(code(index));
    sync();
    measure();
    onStep(index);
  }
  project.steps.forEach((step,number)=>{
    const button=make('button',String(number+1).padStart(2,'0')+' '+step.title);
    button.onclick=()=>select(number);
    steps.append(button);
  });
  for(const mode of ['art','gray','small'])field(mode).onclick=()=>{
    field(mode).setAttribute('aria-pressed',pair.classList.toggle(mode));
    field('save').textContent=pair.classList.contains('art')?'下载无字 SVG ↓':'下载所选 SVG ↓';
    measure();
  };
  field('answer').oninput=()=>{
    work[index].answer=field('answer').value;
    field('status').textContent='已修改，记录后保留这一轮。';
    onDirty(true);
  };
  field('copy-image').onclick=()=>copyText('vis-copy-image',project.steps[index].image_prompt);
  field('copy').onclick=()=>{
    const step=project.steps[index];
    const body=[visualContext(project,index),step.prompt];
    if(index===5)body.push(course.toolkit.skills.find(skill=>skill.id==='S05').text);
    copyText('vis-copy',body.join('\n\n'));
  };
  field('record').onclick=()=>{
    const current=work[index];
    if(current.choice===null||!current.answer.trim()){
      field('status').textContent='还需要选一张样稿并写下取舍理由。';
      return;
    }
    const record=[size(),choiceLabel(index,current.choice),current.answer.trim()].join('　/　');
    if(current.records.at(-1)===record){
      field('status').textContent='与上一轮相同，已保留原记录。';
      return;
    }
    current.records.push(record);
    onDirty(true);
    sync();
  };
  function download(filename,content,type) {
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([content],{type}));
    link.download=filename;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),2000);
  }
  field('save').onclick=()=>{
    const choice=work[index].choice;
    const graphic=pair.children[choice].querySelector('svg').cloneNode(true);
    graphic.removeAttribute('aria-hidden');
    const artOnly=pair.classList.contains('art');
    if(artOnly)graphic.querySelector('.vis-type').remove();
    download(code(index)+'-'+(choice?'B':'A')+'-纸上花园'+(artOnly?'-无字':'')+'.svg',new XMLSerializer().serializeToString(graphic),'image/svg+xml');
  };
  field('export').onclick=()=>{
    const lines=['# '+project.title,project.brief,...project.rules,'记录只代表课堂自测。当前草稿可能与已记录的轮次不同。'];
    project.steps.forEach((step,number)=>{
      const item=work[number];
      lines.push('## '+code(number)+' '+step.output,step.variable+'　/　A '+step.options[0]+'　/　B '+step.options[1],
        step.question,'当前选择　'+choiceLabel(number,item.choice),'当前草稿　'+(item.answer.trim()||'未作答'),
        ...item.records.map((record,position)=>'第 '+(position+1)+' 轮　'+record),
        item.records.length?'已记录 '+item.records.length+' 轮':'未记录观察','验收　'+step.check);
    });
    lines.push('## 请 AI 复核',project.review);
    download('纸上花园-视觉评审单.md',lines.join('\n\n')+'\n','text/markdown;charset=utf-8');
    onDirty(false);
  };
  field('next').onclick=()=>{
    if(index===work.length-1)return field('export').click();
    select(index+1);
    steps.scrollIntoView({block:'start'});
  };
  select(initialStep);
  new ResizeObserver(measure).observe(pair);
}
