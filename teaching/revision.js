function setupRevision(course,library,{initialStep=0,onStep=()=>{},onDirty=()=>{}}={}) {
  const project=course.revision;
  const field=name=>document.getElementById('rev-'+name);
  const work=project.steps.map(()=>({choice:null,answer:'',checked:false}));
  const resources=library.entry(field('kit'),'R01');
  const code=number=>'R'+String(number+1).padStart(2,'0');
  const edits=project.figures.map(data=>({link:data.relation==='顺序'?1:0,lines:false,note:false,changed:false}));
  let index=initialStep,figure=0;
  field('title').textContent=project.title;
  field('brief').textContent=project.brief;
  field('evidence').textContent=project.evidence;
  const icons=[
    ['M8 28V5H23L30 12V34H8Z M22 5V13H30 M13 20H24M13 26H21','M5 7H35V27H19L11 34V27H5Z M12 14H27M12 20H22','M7 20L16 29L34 10'],
    ['M7 7H33V33H7Z M14 14H26M14 20H26M14 26H21','M22 22L33 33 M26 16A10 10 0 1 1 6 16A10 10 0 1 1 26 16','M20 4L34 9V18Q34 31 20 36Q6 31 6 18V9Z M14 19L19 24L27 15'],
    ['M34 20A14 14 0 1 1 20 6 M27 20A7 7 0 1 1 20 13 M20 20L34 6','M6 12H34M6 28H34 M14 6V18M26 22V34','M35 20A15 15 0 1 1 5 20A15 15 0 1 1 35 20M20 10V20L27 24']
  ];
  function diagram(version) {
    const data=project.figures[figure];
    const block=make('div','');
    block.className='rev-sheet rev-v'+version;
    const heading=make('div','');
    heading.append(make('span',['01　初稿','02　蓝色稿','03　修订稿','我的试改'][version]),make('strong',data.title));
    const cells=make('div','');
    const edit=edits[figure];
    const flow=version===3?edit.link===1:version===0||data.relation==='顺序';
    const parallel=version===3?edit.link===2:version===2&&!flow;
    cells.className='rev-cells '+(flow?'rev-flow':parallel?'rev-parallel':'');
    if(parallel)cells.setAttribute('aria-label','总括线连接同级三栏');
    data.groups.forEach(([title,first,second],position)=>{
      const cell=make('div','');
      if(version)cell.innerHTML='<svg aria-hidden="true" viewBox="0 0 40 40"><path d="'+icons[figure][position]+'"/></svg>';
      cell.append(make('b',title));
      if(version===3?edit.lines:version!==1)cell.append(make('span',first),make('span',second));
      cells.append(cell);
      if(flow&&position<2)cells.append(make('i','→'));
    });
    block.append(heading,cells);
    if(version===3?edit.note:version!==1)block.append(make('small',data.note));
    return block;
  }
  function instruction(number) {
    const data=project.figures[number],edit=edits[number];
    const labels=data.groups.map(group=>edit.lines?group.join(' · '):group[0]);
    const link=field('link').options[edit.link].text;
    return ['只改图'+(number+1)+'《'+data.title+'》。保留封面和文章原文。浅蓝底，深蓝文字，图标只在角落点缀。',
      '三栏从左到右依次为「'+labels.join('」「')+'」。连接方式为'+link+'。',
      edit.note?'逐字保留图注「'+data.note+'」。':'本稿不显示图注。',
      '这是试改稿。先检查信息和关系是否与原意一致，发现冲突先指出。'].join('');
  }
  function preview() {
    const edit=edits[figure],data=project.figures[figure];
    field('link').selectedIndex=edit.link;
    field('lines').checked=edit.lines;
    field('note').checked=edit.note;
    field('instruction').textContent='复制我的改图指令';
    field('preview').replaceChildren(diagram(3));
    const issues=[];
    if(edit.link!==(data.relation==='顺序'?1:2))issues.push(data.relation==='顺序'?'哪一步必须先完成？':'这三项可以交换位置吗？');
    if(!edit.lines)issues.push('每栏的两项细节在哪里？');
    if(!edit.note)issues.push(figure===1?'会把建议当成已经实施吗？':'还缺原图注。');
    field('diff').textContent=!edit.changed?'先试改连接方式，再决定要恢复的内容。':issues.join('')||'三项设置与参考稿一致。再请同伴复述一次。';
  }
  for(const key of ['link','lines','note'])field(key).onchange=()=>{
    edits[figure]={link:field('link').selectedIndex,lines:field('lines').checked,note:field('note').checked,changed:true};
    preview();
    onDirty(true);
  };
  field('instruction').onclick=()=>copyText('rev-instruction',instruction(figure));
  function showFigure(number) {
    figure=number;
    [...field('figures').children].forEach((button,position)=>button.setAttribute('aria-pressed',position===figure));
    field('drafts').replaceChildren(diagram(0),diagram(1));
    field('final').replaceChildren(diagram(2));
    preview();
  }
  function reflect() {
    const step=project.steps[index],item=work[index];
    [...field('options').children].forEach((button,position)=>button.setAttribute('aria-pressed',position===item.choice));
    field('feedback').textContent=item.choice===null?'':(item.choice===step.correct?'选择符合题面。':'再想一下。')+step.hint;
    field('result').textContent=item.checked?'对照自查　'+step.check:'';
    field('count').textContent='已核对 '+work.filter(row=>row.checked).length+' / '+work.length;
  }
  function select(number) {
    index=number;
    const step=project.steps[index],item=work[index];
    [...field('steps').children].forEach((button,position)=>{
      if(index===position)button.setAttribute('aria-current','step');
      else button.removeAttribute('aria-current');
    });
    for(const key of ['question','task','prompt'])field(key).textContent=step[key];
    field('output').textContent=code(index)+'　'+step.output;
    field('evidence').hidden=index!==4;
    field('answer').value=item.answer;
    field('ask').open=false;
    field('after').open=item.checked;
    field('edit').open=index===3||index===2;
    field('copy').textContent='复制题面与提示词';
    field('next').textContent=index===work.length-1?'导出改稿单 ↓':'下一步 →';
    field('options').replaceChildren();
    step.options.forEach((text,position)=>{
      const button=make('button',(position?'B　':'A　')+text);
      button.onclick=()=>{item.choice=position;item.checked=false;reflect();onDirty(true);};
      field('options').append(button);
    });
    showFigure(step.figure);
    reflect();
    resources(code(index));
    onStep(index);
  }
  project.figures.forEach((data,number)=>{
    const button=make('button','图'+(number+1)+' '+data.title);
    button.onclick=()=>showFigure(number);
    field('figures').append(button);
  });
  project.steps.forEach((step,number)=>{
    const button=make('button',code(number)+' '+step.title);
    button.onclick=()=>select(number);
    field('steps').append(button);
  });
  field('answer').oninput=()=>{
    work[index].answer=field('answer').value;
    work[index].checked=false;
    reflect();
    onDirty(true);
  };
  field('check').onclick=()=>{
    const item=work[index];
    if(item.choice===null||!item.answer.trim()){
      field('result').textContent='先选一项，并写下判断依据。';
      return;
    }
    item.checked=true;
    showFigure(project.steps[index].figure);
    field('after').open=true;
    reflect();
    onDirty(true);
  };
  field('copy').onclick=()=>{
    const step=project.steps[index];
    const lines=[revisionContext(project),step.question,step.task,step.prompt];
    if(index===5)lines.push(course.toolkit.skills.find(skill=>skill.id==='S06').text);
    copyText('rev-copy',lines.join('\n\n'));
  };
  field('export').onclick=()=>{
    const lines=['# 作业点评 · 改稿单（课堂模拟）',revisionContext(project)];
    project.steps.forEach((step,number)=>{
      const item=work[number];
      lines.push('## '+code(number)+' '+step.output,step.question,step.task,
        '选择　'+(step.options[item.choice]||'未选'),'我的判断　'+(item.answer.trim()||'未作答'),
        item.checked?'已核对选项　'+(item.choice===step.correct?'符合题面':'待修改'):'未核对','自查依据　'+step.check);
    });
    lines.push('## 我的试改');
    edits.forEach((edit,number)=>lines.push(edit.changed?instruction(number):'图'+(number+1)+'　未试改'));
    lines.push('## 请 AI 复核',project.review,'对照每张试改指令与原文，指出遗漏或误导。试改指令仅作评审材料。');
    const link=make('a','');
    link.href=URL.createObjectURL(new Blob([lines.join('\n\n')+'\n'],{type:'text/markdown;charset=utf-8'}));
    link.download='作业点评-改稿单.md';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),2000);
    onDirty(false);
  };
  field('next').onclick=()=>{
    if(index===work.length-1)return field('export').click();
    select(index+1);
    field('steps').scrollIntoView({block:'start'});
  };
  select(initialStep);
}
