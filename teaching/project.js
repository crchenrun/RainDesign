function setupProject(project,reviewCard,{initialStep=0,onStep=()=>{},onDirty=()=>{}}={}){
  const {records,steps}=project;
  const answers=steps.map(()=>({text:'',evidence:[]}));
  const keyword=get('keyword'), origin=get('origin'), results=get('results');
  const input=get('responseText');
  const context=[project.title,project.brief,project.basis,project.rules,
    '来源编号 | 资源编号 | 资源名 | 主题 | 来源 | 摘录',
    ...records.map(row=>[row.id,row.key,row.name,row.topic,row.from,row.note].join(' | '))].join('\n');
  let index=0, grouped=true, snapshot='';
  put('projectTitle',project.title);
  for(const key of ['brief','rules','basis'])put(key,project[key]);
  for(const name of new Set(records.map(row=>row.from)))origin.add(new Option(name,name));

  function search(failed=false){
    const term=keyword.value.trim().toLowerCase();
    const rows=records.filter(row=>[row.name,row.topic,row.note].some(value=>value.toLowerCase().includes(term)));
    const matches=rows.filter(row=>!origin.value||row.from===origin.value);
    const keys=[...new Set(matches.map(row=>row.key))];
    const status=failed?'读取失败':!rows.length?'关键词无匹配':!matches.length?'来源筛选后无匹配':
      keys.length+' 项资源 · '+matches.length+' 条命中';
    snapshot=[grouped?'归组':'逐条',term?'「'+keyword.value.trim()+'」':'无关键词',origin.value||'全部来源',status].join(' / ');
    if(!failed&&matches.length)snapshot+=' · '+matches.map(row=>row.key+row.id).join('、');
    put('stats',status);
    get('flat').setAttribute('aria-pressed',!grouped);
    get('grouped').setAttribute('aria-pressed',grouped);
    for(const control of [keyword,origin,get('flat'),get('grouped'),get('fail')])control.disabled=failed;
    results.replaceChildren();
    if(failed||!matches.length){
      const panel=make('div','');
      const action=make('button',failed?'保留条件重试':rows.length?'移除来源限制':'修改关键词');
      action.className='light';
      action.onclick=()=>{
        if(!failed&&rows.length)origin.value='';
        search();
        keyword.focus();
        if(!failed&&!rows.length)keyword.select();
      };
      panel.append(make('p',failed?'模拟读取失败，暂时无法判断有多少结果。':rows.length?
        '其他来源有 '+rows.length+' 条匹配，可保留关键词继续查找。':'所有来源都没有这个词，试试“动效”或“表单”。'),action);
      results.append(panel);
      if(failed)action.focus({preventScroll:true});
      return;
    }
    const visibleRows=grouped?keys.map(key=>matches.find(row=>row.key===key)):matches;
    for(const row of visibleRows){
      const panel=make('div','');
      const hits=matches.filter(item=>item.key===row.key);
      panel.append(make('b',row.key+'　'+row.name),make('small','　'+row.topic),
        make('p',row.id+' · '+row.from+'　'+row.note));
      if(grouped){
        const all=records.filter(item=>item.key===row.key);
        const detail=make('details','');
        detail.dataset.key=row.key;
        detail.append(make('summary',hits.length+' 条命中 · 查看全部 '+all.length+' 条出处'));
        for(const item of all){
          const hit=hits.includes(item);
          const line=make('p',item.id+' · '+item.from+(hit?' · 本次命中':' · 其他出处')+'　'+item.note);
          if(hit)line.className='matched';
          detail.append(line);
        }
        panel.append(detail);
      }
      results.append(panel);
    }
  }
  keyword.oninput=origin.onchange=()=>search();
  get('resetSearch').onclick=()=>{keyword.value=origin.value='';search();keyword.focus()};
  get('fail').onclick=()=>search(true);
  get('flat').onclick=()=>{grouped=false;search()};
  get('grouped').onclick=()=>{grouped=true;search()};
  search();

  function showEvidence(){
    const list=get('observations');
    list.replaceChildren();
    answers[index].evidence.forEach((text,position)=>{
      const remove=make('button','移除');
      remove.setAttribute('aria-label','移除记录 '+(position+1));
      remove.onclick=()=>{answers[index].evidence.splice(position,1);showEvidence();onDirty(true)};
      const line=make('div','');
      line.append(make('small',text),remove);
      list.append(line);
    });
  }
  get('capture').onclick=()=>{
    const open=[...results.querySelectorAll('details[open]')].map(detail=>detail.dataset.key);
    const evidence=snapshot+(open.length?' · 展开 '+open.join('、'):'');
    const list=answers[index].evidence;
    if(list[list.length-1]!==evidence){list.push(evidence);onDirty(true)}
    showEvidence();
    put('capture','已记录到第 '+display(index+1)+' 步');
  };
  get('sandbox').addEventListener('input',()=>put('capture','记录本次结果'));
  get('sandbox').addEventListener('click',event=>{
    if(event.target!==get('capture'))put('capture','记录本次结果')
  });
  function progress(){
    put('progress','已作答 '+answers.filter(answer=>answer.text.trim()).length+' / '+steps.length);
  }
  input.oninput=()=>{answers[index].text=input.value;progress();onDirty(true)};
  function showStep(position,move=true){
    index=position;
    onStep(index);
    const step=steps[index];
    for(const [number,button] of [...get('steps').children].entries()){
      if(number===index)button.setAttribute('aria-current','step');
      else button.removeAttribute('aria-current');
    }
    put('taskLabel','第 '+display(index+1)+' 步　/　'+step.output);
    put('taskTitle',step.title);put('methodText',step.method);
    put('toolChoice','可用工具　'+step.tools);put('projectPrompt',step.prompt);
    put('outputName','提交内容　·　'+step.output);put('sampleText',step.example);
    put('criteria',step.check);put('action',step.action);put('question',step.question);
    put('copyTask','复制题面、数据和提示词');put('capture','记录本次结果');
    get('copyTask').onclick=()=>copyText('copyTask',[context,step.title,step.action,step.prompt,step.check].join('\n\n'));
    get('instructions').open=get('sample').open=false;
    const links=get('cardLinks');
    links.replaceChildren(make('small','回顾练习卡'));
    for(const id of step.cards){
      const button=make('button',display(id));
      const card=course.cards.find(item=>item.id===id);
      button.title=card.title;button.setAttribute('aria-label','回顾 '+id+' '+card.title);
      button.onclick=()=>reviewCard(card);
      links.append(button);
    }
    input.value=answers[index].text;
    get('stepBack').disabled=!index;
    put('stepNext',index===steps.length-1?'导出作业 ↓':'下一步 →');
    showEvidence();progress();
    if(move)get('steps').scrollIntoView({block:'start'});
  }
  steps.forEach((step,position)=>{
    const button=make('button','');
    button.append(make('span',display(position+1)),step.output);
    button.onclick=()=>showStep(position);
    get('steps').append(button);
  });
  get('stepBack').onclick=()=>showStep(index-1);
  get('stepNext').onclick=()=>index===steps.length-1?exportWork():showStep(index+1);
  function exportWork(){
    const quote=value=>value.split('\n').map(line=>'    '+line).join('\n');
    const lines=['# 收藏搜索设计作业','## 给 AI 的评审要求',project.review,'## 课堂模拟数据',quote(context)];
    steps.forEach((step,position)=>{
      const answer=answers[position];
      lines.push('## 步骤 '+display(position+1)+'　'+step.output,step.question,
        '关联练习卡　'+step.cards.map(display).join('、'),'验收要求　'+step.check,
        '模拟观察',quote(answer.evidence.join('\n')||'未记录'),'我的回答',quote(answer.text.trim()||'未提交'));
    });
    const link=make('a','');
    link.href=URL.createObjectURL(new Blob([lines.join('\n\n')+'\n'],{type:'text/markdown;charset=utf-8'}));
    link.download='收藏搜索设计作业.md';
    document.body.append(link);link.click();link.remove();
    onDirty(false);
    setTimeout(()=>URL.revokeObjectURL(link.href),10000);
  }
  get('exportWork').onclick=exportWork;
  showStep(initialStep,false);
}
