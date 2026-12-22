function setupEnrollment(course,reviewCard,{initialStep=0,onStep=()=>{}}={}){
  const project=course.enrollment;
  const field=name=>get('en-'+name);
  const write=(name,value)=>put('en-'+name,value);
  const answers=project.steps.map(()=>'');
  const log=[];
  const checked=new Map();
  const names={am:'上午场 10:00–11:30',pm:'下午场 14:00–15:30'};
  const notes=[project.brief,project.basis,...project.rules];
  const tests=project.cases.map(test=>test.id+'　'+test.input+' → '+test.expected);
  const scenario=field('case'), version=field('version'), action=field('submit');
  let index,round=0,slot,phase,tries,full,viewing,timer,dirty=false;
  function warn(event){event.preventDefault();event.returnValue=true}
  function markDirty(value){
    if(dirty===value)return;
    dirty=value;
    if(dirty)window.addEventListener('beforeunload',warn);
    else window.removeEventListener('beforeunload',warn);
  }
  write('title',project.title);
  write('brief',project.brief);
  write('basis',project.basis);
  for(const rule of project.rules)field('rules').append(make('p',rule));
  for(const frame of project.frames)field('frames').append(make('p',frame));
  for(const text of tests)field('cases').append(make('li',text));
  for(const item of project.cases)scenario.add(new Option(item.id+' '+item.label,item.id));
  for(const [key,label] of Object.entries(project.variants))version.add(new Option(label,key));
  version.value='early';
  function record(event){
    const text='第 '+round+' 轮 · '+scenario.value+' · '+project.variants[version.value][0]+' · '+
      (names[slot]||'未选')+' · '+event+' · 提交 '+tries+' 次';
    log.push(text);
    field('records').prepend(make('p',text));
    write('latest',text);
    if(round>1||log.length>1)markDirty(true);
  }
  function coverage(){
    const missing=project.cases.filter(test=>!checked.has(test.id)).map(test=>test.id);
    write('coverage','已回查 '+checked.size+' / '+project.cases.length+' 条路径　'+(missing.length?'待补 '+missing.join('、'):'请核对每条预期'));
    return project.cases.map(test=>test.id+' '+test.label+'　'+(checked.get(test.id)||'待补测或未回查'));
  }
  function checkPath(){
    const id=scenario.value;
    const morning=slot==='am';
    const joined=phase==='joined'&&morning;
    const matches={
      T1:joined&&tries===1,
      T2:morning&&full&&phase==='queued'&&tries===2,
      T3:joined&&tries===1,
      T4:joined&&tries===2,
      T5:!morning&&phase==='queued'&&tries===1
    };
    if(matches[id]){
      checked.set(id,'第 '+round+' 轮 · '+project.variants[version.value][0]+' 版已回查');
      field('paths').replaceChildren(...coverage().map(text=>make('p',text)));
    }else if(phase==='joined'||phase==='queued'){
      write('input','本轮场次或结果与 '+id+' 不符。请重新演练　'+project.cases[scenario.selectedIndex].input);
    }
  }
  function atCapacity(){return slot==='pm'||full}
  function render(move=false){
    const locked=['waiting','unknown','joined','queued'].includes(phase);
    const complete=phase==='joined'||phase==='queued';
    const availability=atCapacity()?'已满':'余 1 位';
    const states={
      ready:[slot?(atCapacity()?'加入候补':'确认报名'):'请选择场次',!slot?'选择不占位，名额以提交结果为准。':availability+(atCapacity()?'。候补暂时没有座位，需主动加入。':'。请确认时间，提交后不能更换。')],
      waiting:['正在提交…','请稍候，请勿重复提交。'],
      conflict:['加入候补','刚刚满员，你还没有加入候补。可更换场次或主动候补。'],
      unknown:['核对报名结果','请求超时，尚不确定是否已报名。请先核对。'],
      retry:['重新报名','已核对，尚未报名。上午场仍有 1 位，可以重试。'],
      joined:['查看我的报名','已报名，已保留座位。'],
      queued:['查看我的报名','候补中，尚无座位。']
    };
    const [label,message]=states[phase];
    write('view',viewing?'我的报名':'选择场次');
    field('mine').hidden=viewing;
    field('mine').disabled=phase==='waiting';
    field('slots').hidden=viewing;
    for(const key of Object.keys(names)){
      field(key).disabled=locked;
      field(key).setAttribute('aria-pressed',slot===key);
      const show=version.value==='early'||slot===key;
      const status=key==='pm'||full||phase==='joined'?'已满':'余 1 位';
      const selected=key===slot;
      write(key+'Info',selected&&complete?(phase==='joined'?'✓ 已报名':'✓ 候补中'):
        selected&&['unknown','waiting'].includes(phase)?'✓ 待确认':(selected?'✓ 已选 · ':'')+(show?status:'选择'));
    }
    const hasStatus=complete||phase==='unknown';
    write('notice',viewing?(hasStatus?names[slot]+'\n'+message:'还没有报名或候补记录。'):message);
    action.textContent=viewing?'返回场次':label;
    action.disabled=!viewing&&(!slot||phase==='waiting');
    write('count','第 '+round+' 轮　·　提交 '+tries+' 次');
    write('size','');
    if(move)(action.disabled?field('notice'):action).focus({preventScroll:true});
  }
  function start(){
    clearTimeout(timer);
    write('input','本轮任务　'+project.cases[scenario.selectedIndex].input);
    round++;slot='';phase='ready';tries=0;full=false;viewing=false;
    render();
    record('开始 · '+(version.value==='early'?'上午余 1 位，下午已满':'选择后展示余位'));
  }
  scenario.onchange=version.onchange=field('restart').onclick=start;
  for(const key of Object.keys(names)){
    field(key).onclick=()=>{
      slot=key;phase='ready';render();
      record('选择 · '+field(key+'Info').textContent);
    };
  }
  function toggleView(){
    viewing=!viewing;
    render(true);
    record((viewing?'查看记录':'返回场次')+' · '+field('notice').textContent.replace('\n',' '));
    if(viewing)checkPath();
  }
  field('mine').onclick=toggleView;
  action.onclick=()=>{
    if(viewing||phase==='joined'||phase==='queued')return toggleView();
    if(phase==='unknown'){
      phase=scenario.value==='T3'?'joined':'retry';
      render(true);record('核对 · '+field('notice').textContent);
      return;
    }
    if(!slot||phase==='waiting')return;
    const queue=atCapacity();
    tries++;phase='waiting';render();
    record(queue?'主动加入候补':'提交报名');
    timer=setTimeout(()=>{
      if(queue)phase='queued';
      else if(scenario.value==='T2'){full=true;phase='conflict'}
      else if(tries===1&&['T3','T4'].includes(scenario.value))phase='unknown';
      else phase='joined';
      render(true);
      record(field('notice').textContent);
    },480);
  };
  field('measure').onclick=()=>{
    const measure=node=>{
      const rect=node.getBoundingClientRect();
      return Math.round(rect.width)+' × '+Math.round(rect.height);
    };
    const result='原型宽 '+Math.round(field('view').closest('.en-phone').getBoundingClientRect().width)+
      (viewing?'':' · 上午场行 '+measure(field('am')))+' · 主按钮 '+measure(action)+' CSS px';
    write('size',result);record('浏览器测量 · '+result);
  };
  function progress(){
    write('progress','已写 '+answers.filter(text=>text.trim()).length+' / '+answers.length);
  }
  field('answer').oninput=()=>{
    answers[index]=field('answer').value;progress();markDirty(true);
  };
  function stepAt(position,move=true){
    index=position;
    const step=project.steps[index];
    for(const [number,button] of [...field('steps').children].entries()){
      if(number===index)button.setAttribute('aria-current','step');
      else button.removeAttribute('aria-current');
    }
    write('label','步骤 '+display(index+1)+'　/　'+step.tools);
    write('heading',step.title);write('taskText',step.task);write('output',step.output);
    for(const key of ['prompt','question','example'])write(key,step[key]);
    write('check','检查　'+step.check);
    const last=index===answers.length-1;
    write('copy',last?'复制任务、记录与 Skill':'复制任务与记录');
    field('copy').onclick=()=>copyText('en-copy',[...notes,...tests,step.task,step.prompt,step.check,
      ...(index===3?project.frames:[]),'本页模拟记录，按实际场次判断是否符合用例条件',...log,
      ...(last?[course.skill]:[])].join('\n\n'));
    field('answer').value=answers[index];
    field('sample').open=field('instruction').open=false;
    field('guide').open=index===3;
    const links=field('links');
    links.replaceChildren(make('small','回顾练习卡'));
    for(const id of step.cards){
      const button=make('button',display(id));
      const card=course.cards.find(item=>item.id===id);
      button.title=card.title;
      button.setAttribute('aria-label','回顾练习 '+id+' '+card.title);
      button.onclick=()=>reviewCard(card);
      links.append(button);
    }
    field('prev').disabled=!index;
    write('next',last?'导出交接单 ↓':'下一步 →');
    progress();onStep(index);
    if(move)field('steps').scrollIntoView();
  }
  project.steps.forEach((step,position)=>{
    const button=make('button',display(position+1)+' '+step.output);
    button.onclick=()=>stepAt(position);
    field('steps').append(button);
  });
  function save(){
    const body=['# 工作坊报名设计交接单','## 题面与范围',...notes,'## 设计目标，待对照画板',...project.frames,
      '## 模拟测试预期',...tests,'## 路径核对',...coverage(),
      '已回查只表示对应场次、结果和提交次数可在模拟记录中复查。连点拦截、键盘体验及真实服务行为需要单独证据。',
      '## 本页实际操作',Object.values(project.variants).join('　'),
      '以实际场次和动作判断路径。只选了场景或中途重新演练都不能证明通过。',...log.map(text=>'- '+text)];
    project.steps.forEach((step,number)=>{
      body.push('## '+display(number+1)+' '+step.output,step.question,'验收要求　'+step.check,
        (answers[number].trim()||'未提交').split('\n').map(line=>'    '+line).join('\n'));
    });
    body.push('## 交给 AI 的评审要求',project.review);
    const link=make('a','');
    link.href=URL.createObjectURL(new Blob([body.join('\n\n')+'\n'],{type:'text/markdown;charset=utf-8'}));
    link.download='工作坊报名设计交接单.md';
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),10000);
    markDirty(false);
  }
  field('export').onclick=field('save').onclick=save;
  field('prev').onclick=()=>stepAt(index-1);
  field('next').onclick=()=>index===answers.length-1?save():stepAt(index+1);
  field('paths').replaceChildren(...coverage().map(text=>make('p',text)));
  start();stepAt(initialStep,false);
}
