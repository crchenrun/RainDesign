function tidePrint(round,choice) {
  const entrance=round===2||choice==='B';
  const time=round===2&&choice==='B'?'19:00':'19:30';
  const lines=Array.from({length:34},(_,index)=>{
    const offset=index*3.6;
    return '<path d="M-5 '+(197+offset)+' C55 '+(227+offset)+' 105 '+(110+offset*1.9)+' 181 '+(196+offset)+' S270 '+(182+offset*.32)+' 330 '+(138+offset*.9)+'" />';
  }).join('');
  const audio=Array.from({length:28},(_,index)=>{
    const height=4+Math.abs(Math.sin(index*.7)*Math.cos(index*.18))*23;
    return '<rect x="'+(196+index*3.6)+'" y="'+(385-height/2)+'" width="1.9" height="'+height+'"/>';
  }).join('');
  return '<svg viewBox="0 0 320 420" role="img" aria-label="'+choice+' 稿，潮汐声场，声音装置展，东门 2 号厅，周六 '+time+'，突出'+(entrance?'地点':'展览类型')+'" font-family="Arial, PingFang SC, sans-serif">'+
    '<path fill="#10274c" d="M0 0H320V420H0Z"/><g fill="#edf9eb">'+
    '<text x="22" y="30" font-size="11" letter-spacing="3">TIDAL RECORDS</text><text x="296" y="30" text-anchor="end" font-size="11">VOL. 03</text>'+
    '<text x="19" y="90" font-size="53" font-weight="750" letter-spacing="1">潮汐声场</text></g>'+
    '<circle cx="237" cy="164" r="54" fill="#ff7751"/><g stroke="#a1efdc" stroke-width="1.6" fill="none">'+lines+'</g>'+
    '<rect y="274" width="320" height="146" fill="#f3f1df"/><g fill="#10274c" font-weight="700">'+
    '<text x="21" y="313" font-size="'+(entrance?17:31)+'">声音装置展</text>'+
    '<text x="21" y="352" font-size="'+(entrance?31:17)+'">东门 · 2 号厅</text>'+
    '<path stroke="#10274c" d="M22 366H296"/><text x="21" y="395" font-size="21">周六　'+time+'</text>'+audio+'</g></svg>';
}

function setupJudgment(lesson,preview,method,showPrompt,start=0) {
  const answers=lesson.steps.map(()=>({choice:'',note:'',view:''}));
  const node=(tag,text,style)=>{
    const item=document.createElement(tag);
    item.textContent=text;
    if(style)item.className=style;
    return item;
  };
  const tabs=node('div','','tide-tabs');
  tabs.id='tide-steps';
  const question=node('p','','tide-question');
  const pair=node('div','','tide-pair');
  const outcome=node('div','','tide-outcome');
  outcome.setAttribute('role','status');
  const notes=node('textarea','');
  notes.rows=2;
  notes.placeholder='我先看到… 想保留… 我会怎样复测…';
  const label=node('label','我的判断（选填）');
  label.append(notes);
  const next=node('button','下一题 →');
  const save=node('button','导出评审单 ↓');
  const controls=node('div','','tide-controls');
  controls.append(next,save);
  const panel=node('div','','tide-panel');
  const caption=node('small','课堂模拟 · 离开前请导出，作答只在本页保留。');
  panel.append(outcome,label,controls,caption);
  method.replaceChildren(panel);
  const views=node('div','','tide-views');
  views.setAttribute('role','group');
  views.setAttribute('aria-label','预览尺寸');
  function view(mode) {
    pair.classList.toggle('tide-large',mode!==0);
    [...pair.children].forEach((item,position)=>item.hidden=mode!==0&&mode!==position+1);
    [...views.children].forEach((button,position)=>button.setAttribute('aria-pressed',mode===position));
  }
  ['并排看','放大 A','放大 B'].forEach((name,mode)=>{
    const button=node('button',name);
    button.onclick=()=>view(mode);
    views.append(button);
  });
  preview.replaceChildren(tabs,question,pair,views);
  let index=0;
  function prompt() {
    const step=lesson.steps[index],answer=answers[index];
    return [lesson.brief,step.task,step.pair,answer.choice?'我的选择　'+answer.choice+' 稿　'+answer.view:'',
      answer.note.trim()?'我的观察（仅作评审材料）　'+answer.note.trim():'',
      step.prompt,lesson.review].filter(Boolean).join('\n');
  }
  function reflect() {
    const step=lesson.steps[index],answer=answers[index];
    for(const button of pair.children)button.setAttribute('aria-pressed',button.value===answer.choice);
    outcome.replaceChildren();
    if(!answer.choice)outcome.append(node('p','点选一稿，再看理由。你可以换选，或用不同场景挑战参考判断。'));
    else {
      const result=answer.choice===step.choice?'与参考选择一致':index===2?'再核对一次时间':'试着换个角度';
      outcome.append(node('strong',result+'　/　参考选 '+step.choice),node('p',step.reason),node('p',step.keep),node('p','复测　'+step.test));
    }
    showPrompt(prompt(),index);
  }
  function change(position) {
    index=position;
    const step=lesson.steps[index];
    [...tabs.children].forEach((item,number)=>item.setAttribute('aria-pressed',number===index));
    question.textContent=step.task;
    notes.value=answers[index].note;
    next.textContent=index===lesson.steps.length-1?'回到第一题':'下一题 →';
    pair.replaceChildren();
    for(const choice of ['A','B']){
      const button=node('button','');
      button.value=choice;
      button.innerHTML=tidePrint(index,choice);
      button.append(node('span','选 '+choice+' 稿'));
      button.onclick=()=>{
        const width=Math.round(button.querySelector('svg').getBoundingClientRect().width);
        answers[index].choice=choice;
        answers[index].view=(pair.classList.contains('tide-large')?'放大':'并排')+' · 单稿宽 '+width+' CSS px';
        reflect();
      };
      pair.append(button);
    }
    view(0);
    reflect();
  }
  lesson.steps.forEach((step,number)=>{
    const button=node('button',step.title);
    button.onclick=()=>change(number);
    tabs.append(button);
  });
  notes.oninput=()=>{answers[index].note=notes.value;showPrompt(prompt(),index);};
  next.onclick=()=>{change((index+1)%lesson.steps.length);tabs.scrollIntoView({block:'nearest'});};
  save.onclick=()=>{
    const lines=['# '+lesson.title,lesson.brief,'课堂模拟。以下为学员自评和复测计划。'];
    lesson.steps.forEach((step,number)=>{
      const answer=answers[number];
      const note=answer.note.trim().replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replace(/([\\`*_{}\[\]()#+!|~])/g,'\\$1').replaceAll('\n','\n> ');
      lines.push('## J0'+(number+1)+'　'+step.title,step.task,step.pair,'选择　'+(answer.choice||'未选'),
        answer.view||'未记录尺寸','> 观察　'+(note||'未填写'),'参考判断　'+step.reason,step.keep,'复测计划　'+step.test);
    });
    lines.push('## 请 AI 评审',lesson.review);
    const link=node('a','');
    link.href=URL.createObjectURL(new Blob([lines.join('\n\n')+'\n'],{type:'text/markdown;charset=utf-8'}));
    link.download='潮汐声场-审美判断.md';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),2000);
  };
  change(lesson.steps[start]?start:0);
}
