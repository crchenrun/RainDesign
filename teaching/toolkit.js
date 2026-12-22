function visualContext(project,index) {
  const step=project.steps[index];
  return [project.brief,...project.rules,'本轮只比较'+step.variable,'A　'+step.options[0],'B　'+step.options[1],step.task].join('\n');
}

function revisionContext(project) {
  return [project.brief,project.evidence,...project.figures.map((figure,index)=>
    '图'+(index+1)+' '+figure.title+'　'+figure.groups.map(group=>group.join(' · ')).join(' / ')+'　'+figure.note),
    ...project.versions.map((version,index)=>'第'+(index+1)+'版　'+version)].join('\n');
}

function createToolkit(course,openExercise) {
  const kit=course.toolkit;
  const labels={tools:'工具',prompts:'提示词',skills:'Skill',cases:'案例'};
  const byId=new Map(Object.keys(labels).flatMap(group=>kit[group].map(item=>[item.id,{...item,groupKey:group}])));
  const dialog=document.createElement('dialog');
  dialog.id='toolkit';
  dialog.setAttribute('aria-labelledby','kit-title');
  dialog.innerHTML='<div class="kit-top"><strong id="kit-title">设计资料库</strong><span id="kit-scope"></span><button id="kit-close">关闭 ×</button></div>'+
    '<div class="kit-bar"><div id="kit-tabs" role="group" aria-label="资料分类"></div><input type="search" id="kit-query" placeholder="搜任务、工具或编号" aria-label="搜索设计资料" autocomplete="off"><button id="kit-reset">查看全部</button></div>'+
    '<div class="kit-columns"><div id="kit-list"></div><div id="kit-detail" tabindex="-1"></div></div>';
  document.body.append(dialog);
  const find=selector=>dialog.querySelector(selector);
  const list=find('#kit-list'),detail=find('#kit-detail'),search=find('#kit-query');
  let group='tools',scope=null,selected='',adapt=false;
  const values=['','',''];
  function element(tag,text,style='') {
    const node=document.createElement(tag);
    node.textContent=text;
    node.className=style;
    return node;
  }
  function button(label,action,style='') {
    const node=element('button',label,style);
    node.type='button';
    node.onclick=action;
    return node;
  }
  function note(label,text) {
    detail.append(element('h4',label),element('p',text));
  }
  function relation(prompt) {
    return [prompt.id,...prompt.tools,prompt.skill,prompt.case];
  }
  function related(ids) {
    const links=element('div','','kit-actions');
    for (const id of ids) {
      const target=byId.get(id);
      links.append(button(id+' '+target.title,()=>{
        if(scope && !scope.has(id))scope=null;
        search.value='';
        group=target.groupKey;
        render(id);
        detail.focus();
      }));
    }
    detail.append(links);
  }
  function exerciseLink(code) {
    const prompt=byId.get(code);
    const index=Number(code.slice(1));
    const label='去做练习 · '+prompt.group+' '+code.slice(1)+' '+prompt.title;
    if(openExercise) {
      detail.append(button(label,()=>{
        dialog.close();
        openExercise(code[0],index);
      }));
    } else {
      const link=element('a',label+' ↗');
      const project={Q:'search',E:'enroll',V:'visual',R:'revision'}[code[0]];
      link.href=code.startsWith('J')?'/ai?round='+index+'#judgment':project?'/practice?case='+project+'&step='+index:'/learn?lesson='+index;
      link.target='_blank';
      link.rel='noopener';
      detail.append(link);
    }
  }
  function actions(label,read,filename) {
    const row=element('div','','kit-actions');
    const status=element('span','');
    status.setAttribute('role','status');
    row.append(button(label,async()=>{
      try {
        await navigator.clipboard.writeText(read());
        status.textContent='已复制';
      } catch {
        const area=element('textarea',read());
        area.readOnly=true;
        area.setAttribute('aria-label','手动复制内容');
        row.after(area);
        area.select();
        area.onblur=()=>area.remove();
        status.textContent='请手动复制选区';
      }
    },'kit-primary'),button('下载 '+filename,()=>{
      const link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob([read()],{type:'text/markdown;charset=utf-8'}));
      link.download=filename;
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),2000);
    }),status);
    detail.append(row);
  }
  function original(item) {
    const index=Number(item.id.slice(1))-1;
    const card=course.cards[index];
    const project=course.project,enroll=course.enrollment;
    const lines=['课堂模拟 · '+item.id+' '+item.title];
    if(item.id.startsWith('L'))lines.push(card.context,card.method);
    if(item.id.startsWith('R'))lines.push(revisionContext(course.revision),course.revision.steps[index].question,course.revision.steps[index].task);
    if(item.id.startsWith('J'))lines.push(course.judgment.brief,course.judgment.steps[index].task,course.judgment.steps[index].pair);
    if(item.id.startsWith('V'))lines.push(visualContext(course.visual,index));
    if(item.id.startsWith('Q'))lines.push(project.brief,project.rules,'来源编号 / 资源编号 / 名称 / 主题 / 来源 / 摘录',
      ...project.records.map(row=>[row.id,row.key,row.name,row.topic,row.from,row.note].join(' / ')),project.steps[index].action);
    if(item.id.startsWith('E')) {
      lines.push(enroll.brief,...enroll.rules,...Object.values(enroll.variants));
      if(item.id==='E04')lines.push(...enroll.frames);
      if(index>=4)lines.push('测试预期，实际记录需另附',...enroll.cases.map(row=>row.id+' '+row.input+' → '+row.expected));
      lines.push(enroll.steps[index].task);
    }
    lines.push('',item.original);
    if(['L19','L20','E07','V06','R06'].includes(item.id))lines.push('以下是评审说明，仅作文本练习。',byId.get(item.skill).text);
    return lines.join('\n');
  }
  function promptView(item) {
    const modes=element('div','','kit-actions');
    for(const [index,label] of ['课堂原题','换成我的项目'].entries()) {
      const toggle=button(label,()=>{adapt=Boolean(index);show(item);find('.kit-actions [aria-pressed=true]').focus();});
      toggle.setAttribute('aria-pressed',Boolean(index)===adapt);
      modes.append(toggle);
    }
    detail.append(modes);
    const preview=element('p','','kit-preview');
    if(adapt) {
      detail.append(element('small','只填脱敏材料。输入在本页各题间共用，刷新后清空。'));
      const update=()=>{
        const fields=[...values,item.task];
        let position=0;
        preview.textContent=kit.template.replace(/\[[^\]]+\]/g,placeholder=>fields[position++].trim()||placeholder);
      };
      for(const [index,label] of ['项目目标','输入材料','必须保留或禁止修改'].entries()) {
        const field=element('label',label);
        const input=element('textarea','');
        input.rows=index===1?2:1;
        input.value=values[index];
        input.placeholder=['谁在何时要做什么决定','例如，材料 01 · 两版流程的文字观察','例如，只调整提示，保留原有权限'][index];
        input.autocomplete='off';
        input.oninput=()=>{values[index]=input.value;update();};
        field.append(input);
        detail.append(field);
      }
      update();
    } else {
      preview.textContent=item.original;
    }
    detail.append(preview);
    actions(adapt?'复制项目提示词':'复制题面和提示词',()=>adapt?preview.textContent:original(item),item.id+(adapt?'项目提示词':'课堂练习')+'.md');
    if(!adapt) {
      const details=element('details','');
      details.append(element('summary','查看复制时附带的题面与要求'),element('p',original(item)));
      detail.append(details);
    }
    detail.append(element('h4','相关工具、可选 Skill 与案例'));
    related([...item.tools,item.skill,item.case]);
    exerciseLink(item.id);
  }
  function show(item) {
    detail.replaceChildren();
    detail.scrollTop=0;
    if(!item) {
      detail.append(element('h3','这一类没有匹配项'),element('p','试试其他分类，或查看全部资料。'));
      return;
    }
    detail.append(element('small',item.id+'　/　'+(item.group||labels[group])),element('h3',item.title));
    if(group==='prompts')return promptView(item);
    if(group==='tools') {
      note(item.task+' · 先准备',item.inputs);
      note('怎么做',item.method);
      note('拿到什么',item.output);
      note('没有这个工具',item.fallback);
      detail.append(element('small','工具仅作教学举例，版本、价格与账号权限未核验。'));
    }
    if(group==='skills') {
      note('可以这样问',item.trigger);
      note('核对输出',item.expected);
      note('不适用的请求',item.skip);
      note('怎么试用','打开 '+item.name+' 文件夹里的 SKILL.md，或复制下方说明，附上材料，分别试一次适用请求和反例。只粘贴文字时记录为文本练习。当前页面不会安装或运行 Skill。');
      actions('复制 Skill 说明',()=>item.text,'SKILL.md');
      const details=element('details','');
      details.append(element('summary','展开完整说明'),element('p',item.text));
      detail.append(details);
    }
    if(group==='cases') {
      note(item.question,item.before);
      note('试着这样改',item.after);
      note('用同一条件复测',item.retest);
      note('课堂推演的边界',item.boundary);
      const study={C04:'dashboard',C05:'assistant',C06:'membership'}[item.id];
      if(study && location.protocol.startsWith('http') && !document.documentElement.hasAttribute('data-showcase')) {
        const link=element('a','查看站内专题 ↗');
        link.href='/studies?id='+study+'&step=1';
        link.target='_blank';
        link.rel='noopener';
        detail.append(link);
      }
    }
    const ids=kit.prompts.filter(prompt=>relation(prompt).includes(item.id)).map(prompt=>prompt.id);
    if(item.practice)ids.unshift(item.practice);
    detail.append(element('h4',group==='skills'?'关联练习 · 符合适用条件时再用':'关联提示词'));
    related(new Set(ids));
    if(item.practice)exerciseLink(item.practice);
  }
  function render(id) {
    const terms=search.value.trim().toLowerCase().split(/\s+/);
    let results;
    for(const key of Object.keys(labels)) {
      const matches=kit[key].filter(item=>{
        if(scope&&!scope.has(item.id))return false;
        const content=Object.values(item).join(' ').toLowerCase();
        return terms.every(term=>content.includes(term));
      });
      const tab=find('[data-kit="'+key+'"]');
      tab.textContent=labels[key]+' '+matches.length;
      tab.setAttribute('aria-pressed',key===group);
      if(group===key)results=matches;
    }
    selected=results.find(item=>item.id===id)?.id||results[0]?.id;
    find('#kit-scope').textContent=scope?'当前练习 · '+[...scope][0]:'全部练习';
    list.replaceChildren();
    for(const item of results) {
      const row=button('',()=>{
        selected=item.id;
        for(const option of list.children)option.setAttribute('aria-pressed',option===row);
        show(item);
      });
      row.dataset.code=item.id;
      row.setAttribute('aria-pressed',item.id===selected);
      row.append(element('small',item.id),element('span',item.title));
      list.append(row);
    }
    show(byId.get(selected));
    const active=list.querySelector('[aria-pressed=true]');
    if(active && dialog.open)active.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  for(const key of Object.keys(labels)) {
    const tab=button(labels[key],()=>{group=key;render();});
    tab.dataset.kit=key;
    find('#kit-tabs').append(tab);
  }
  find('#kit-close').onclick=()=>dialog.close();
  find('#kit-reset').onclick=()=>{scope=null;search.value='';render(selected);};
  search.oninput=()=>render();
  function open(key='tools',code) {
    if(byId.get(code)?.groupKey!==key)code=null;
    group=key;
    scope=code && key==='prompts'?new Set(relation(byId.get(code))):null;
    search.value='';
    adapt=false;
    dialog.showModal();
    render(code);
  }
  window.addEventListener('resize',()=>{
    if(dialog.open)list.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});
  });
  function entry(target,code,key='tools') {
    const trigger=button(code?'本题资料 · 工具、提示词、Skill 与案例':'设计资料库 ↗',()=>open(code?'prompts':key,code),'kit-entry');
    target.append(trigger);
    return next=>{code=next;};
  }
  return {entry,open};
}
