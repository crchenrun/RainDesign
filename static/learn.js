const paths = lessonGuide.paths;
const params = new URLSearchParams(location.search);
const page = lessonGuide.section(params);
const direction = Object.hasOwn(paths,page) ? page : 'workflow';
const path = paths[direction];
const route = '/learn?path='+direction;
const lessonURL = number=>'/learn?path='+direction+'&lesson='+number;
const format = number=>String(number).padStart(2,'0');
const {progressKey,completed}=lessonGuide;

function trackLesson(id) {
  const box=$('#completed');
  const unavailable=()=>{
    box.disabled=true;
    $('#progress-hint').textContent='当前浏览器无法保存进度';
  };
  try {
    localStorage.setItem(progressKey+'last',id);
    localStorage.setItem(progressKey+'path',direction);
  }
  catch {unavailable();}
  box.checked=completed(id);
  for (const event of ['pageshow','storage']) window.addEventListener(event,()=>{
    box.checked=completed(id);
    $('#progress-hint').textContent=box.checked?'已在当前浏览器标记完成':'进度仅保存在当前浏览器';
  });
  box.onchange=()=>{
    try {
      if (box.checked) localStorage.setItem(progressKey+id,'done');
      else localStorage.removeItem(progressKey+id);
      $('#progress-hint').textContent=box.checked?'已在当前浏览器标记完成':'已取消完成标记';
    } catch {
      box.checked=completed(id);
      unavailable();
    }
  };
}

function showProgress(lessons) {
  for (const link of document.querySelectorAll('#syllabus a')) {
    const done=completed(link.dataset.lesson);
    link.querySelector('span').textContent=done?'✓':'↗';
    link.querySelector('span').setAttribute('aria-label',done?'已完成':'打开指南');
    link.classList.toggle('done',done);
  }
  if (direction!=='workflow') return;
  const progress=lessonGuide.progress(lessons);
  if (!progress) return;
  $('#progress').textContent='·　已完成 '+progress.count+' / '+lessons.length;
  if (progress.started) {
    $('#begin').href=progress.href;
    $('#begin').textContent=progress.resume?'继续看第 '+format(progress.resume)+' 篇　→':'从头看　→';
  }
}

function resourceLink([text,url]) {
  const link = document.createElement('a');
  link.textContent = text+' ↗';
  link.href = url;
  if (url==='/example-skill.md') link.download = 'SKILL.md';
  return link;
}

function overview(course, lessons) {
  $('#intro').hidden = direction!=='workflow';
  if (direction==='workflow') $('.course-actions').append($('#course-files'));
  if (direction!=='workflow') designGuide.feature(direction,course);
  $('#overview').hidden = false;
  $('#path-title').textContent = path.title;
  $('#related').replaceWith(resourceLink(showcaseMode && direction==='tools'?['查看设计工具','/resources#tools']:path.related));
  const sections = new Map();
  for (const item of lessons) {
    const section = direction==='workflow' ? item.stage : designGuide.titles[item.id-1];
    if (!sections.has(section)) sections.set(section,[]);
    sections.get(section).push(item);
  }
  for (const [name,items] of sections) {
    const block = document.createElement('section');
    const index = $('#syllabus').childElementCount+1;
    block.innerHTML = `<h3><span>${format(index)}</span>${html(direction==='workflow'?designGuide.stages[index-1]:name)}</h3>` +
      items.map(item=>`<a data-lesson="${item.id}" href="${lessonURL(item.id)}">${html(direction==='workflow'?designGuide.titles[item.id-1]:'看完整示例')}<span>↗</span></a>`).join('');
    if (direction!=='workflow') {
      const detail = document.createElement('p');
      detail.textContent = direction==='tools' ? items[0].tools : designGuide.intros[items[0].id-1];
      block.append(detail);
    }
    $('#syllabus').append(block);
  }
  showProgress(lessons);
  for (const event of ['pageshow','storage']) window.addEventListener(event,()=>showProgress(lessons));
}

const comparisons={
  1:['收到的需求','做个风险看板，最好有一张趋势图。','问清后要做的事','主管早上打开列表，找到有投诉的客户，指派给小林，再确认谁负责。'],
  2:['容易得到一句“会”','你会用自动排序吗？','这样问能听到具体做法','上次你先联系了哪位客户？当时你看了什么，才决定先找他？'],
  3:['只给一句需求','帮我做一个分配客户的页面。','再补两条规则','主管一次只能分配一位客户。普通成员可以看负责人，但不能改。'],
  4:['容易误判','用户说“我又点了一次”，所以要加确认弹窗。','先核实原因','第二次点击时，页面有反应吗？先看操作录像，确认按钮有没有变成“提交中”。'],
  6:['想知道用户看懂没有','画出“提交中”和“结果待确认”两个画面，问同事下一步会点哪里。','想知道有没有重复提交','做一个可以连点的测试页，记录每次点击实际发出了几次请求。'],
  7:['负责人放在详情里','看 3 位客户分别归谁跟进，要依次打开 3 次详情。','负责人放在列表里','同一屏直接看到 3 位负责人。需要了解投诉经过时再打开详情。'],
  10:['另外画一个按钮','提交时新画一枚灰色按钮，用户分不清是没权限，还是正在处理。','沿用现有按钮','点击后用现成的加载样式，文字改成“正在分配…”，暂时禁止再次点击。'],
  13:['只看弹出的消息','“操作成功”一闪而过，客户 A 旁边仍写着“待分配”。','再核对客户记录','列表显示“负责人 小林 · 待跟进”。重新打开客户 A，负责人仍是小林。'],
  14:['范围模糊','侧栏太乱，重新设计一下。','说清只动哪里','把风险原因和负责人移到客户名称下。保留筛选、列表顺序和按钮样式。'],
  15:['检查得太早','点击后出现“成功”，就记为通过。','多做一步','刷新后再看客户 A。如果负责人变回“待分配”，记录实际结果并附上操作步骤。'],
  16:['焦点丢了','按 Esc 关掉详情后，按 Tab 又从页面顶端开始。','焦点回到原处','关闭详情后回到客户 A 的“查看详情”。按 Tab 可以继续看下一位客户。'],
  17:['同事没法复现','指派偶尔有问题，麻烦查一下。','可以照着重现','用主管账号把客户 A 指派给小林。模拟提交超时，核对前不应出现“重新提交”。'],
  18:['结论说得太满','“所有主管都想批量分配，新版效率翻倍。”','按手头的材料写','目前只在模拟页面试过单人指派。是否需要批量分配、能节省多少时间，还要找主管验证。'],
  19:['每次从头交代','检查一下客户 A 分配给小林以后，超时了该怎么办。','下次也能用的检查步骤','遇到提交按钮，检查能否重复点击、失败后是否保留输入、超时后能否查结果。'],
  20:['客户指派','查负责人有没有变成小林，再决定能不能重新指派。','工作坊报名','查报名记录里有没有我的名字。即使没报上，也要再看一眼还有没有名额。'],
};

function showComparison(item) {
  const area=$('#walkthrough');
  const pair=comparisons[item.id];
  if (pair) {
    area.innerHTML='<div class="example-pair">'+[0,2].map(index=>
      '<div><strong>'+html(pair[index])+'</strong><p>'+html(pair[index+1])+'</p></div>').join('')+'</div>';
    return;
  }
  if (item.id===8 || item.id===12) return showCustomerList(area,item.id===12);
  if (item.id===11) return showCover(area);
  if (item.id===5 || item.id===9) return showActionStates(area,item.id===5);
  area.textContent=item.example;
}

function showActionStates(area,enrollment) {
  const states=enrollment ? [
    ['还有名额','上午场 · 剩 1 位','确认报名','学员选好场次后，才提交报名。','已报名 · 上午场'],
    ['已经满员','下午场 · 已满','申请候补','满员后让学员自己决定要不要排队。','已加入候补，暂未获得名额'],
    ['提交超时','报名结果还没收到','查看报名结果','查到结果前，避免让学员再报一次。','已查到上午场报名记录，无需再报'],
  ] : [
    ['明确失败','分配失败，已保留小林','重新提交','这次操作没有生效，可以重新提交。','已分配给小林 · 待跟进'],
    ['提交超时','还没收到分配结果','查询负责人','先查客户记录，直接重试可能会重复指派。','查到负责人是小林，无需再提交'],
    ['查到已生效','负责人已更新为小林','返回客户列表','客户 A 已经有人跟进，不需要再提交。','客户 A · 小林 · 待跟进'],
    ['查到未生效','客户 A 仍待分配','重新提交','确认上次没有生效，再让主管重试。','已分配给小林 · 待跟进'],
  ];
  area.innerHTML='<div class="state-example"><div><strong>'+
    (enrollment?'“帮我做个报名页”还漏了什么？':'客户 A 指派给小林，下一步点什么？')+
    '</strong><div class="example-options" role="group" aria-label="切换情况">'+
    states.map(([name])=>'<button>'+name+'</button>').join('')+'</div></div>'+
    '<div class="state-preview" aria-live="polite"><small>模拟操作</small><b></b><button></button></div></div>'+
    '<p class="example-note" aria-live="polite"></p>';
  const buttons=[...area.querySelectorAll('.example-options button')];
  const preview=area.querySelector('.state-preview button');
  function change(index) {
    const [,message,action,reason,result]=states[index];
    buttons.forEach((button,position)=>button.setAttribute('aria-pressed',position===index));
    area.querySelector('.state-preview b').textContent=message;
    preview.textContent=action;
    preview.onclick=()=>{
      area.querySelector('.state-preview b').textContent=result;
      preview.textContent='再试一次';
      preview.onclick=()=>change(index);
    };
    area.querySelector('.example-note').textContent=reason;
  }
  buttons.forEach((button,index)=>button.onclick=()=>change(index));
  change(enrollment?2:1);
}

function showCustomerList(area,interactive) {
  const customers=[
    ['客户 A','高风险','有未处理投诉','待分配'],
    ['客户 B','高风险','14 天未跟进','待分配'],
    ['客户 C','普通','暂无异常','小周'],
  ];
  area.innerHTML='<div class="list-demo"><div class="line"><strong>客户跟进 <small>模拟数据</small></strong>'+
    '<div class="example-options" role="group" aria-label="'+(interactive?'筛选风险':'切换列表布局')+'">'+
    (interactive?'<button>全部</button><button>只看高风险</button>':'<button>原来的列表</button><button>调整后</button>')+
    '</div></div><table aria-label="客户跟进列表"><thead></thead><tbody></tbody></table>'+
    '<div class="customer-detail" hidden><div class="line"><strong tabindex="-1"></strong><button>关闭详情</button></div><p></p></div></div>'+
    '<p class="example-note" aria-live="polite"></p>';
  const options=[...area.querySelectorAll('.example-options button')];
  const detail=area.querySelector('.customer-detail');
  const rows=area.querySelector('tbody');
  const note=area.querySelector('.example-note');
  let previous;
  const close=()=>{
    detail.hidden=true;
    previous?.focus();
    note.textContent='再看一眼列表，刚才选的筛选条件还在。';
  };
  detail.querySelector('button').onclick=close;
  detail.onkeydown=event=>{if (event.key==='Escape') close();};
  function change(index) {
    options.forEach((button,position)=>button.setAttribute('aria-pressed',position===index));
    const headings=interactive?['客户','风险等级','操作']:index?['客户','风险原因','负责人']:['客户','风险等级','最近更新'];
    area.querySelector('thead').innerHTML='<tr>'+headings.map(name=>'<th scope="col">'+name+'</th>').join('')+'</tr>';
    detail.hidden=true;
    const visible=customers.filter(customer=>!interactive || !index || customer[1]==='高风险');
    rows.innerHTML=visible.map(([name,risk,reason,owner])=>
      '<tr><th scope="row">'+name+'</th><td>'+(interactive || !index?risk:reason)+'</td><td>'+
      (interactive?'<button aria-label="查看'+name+'详情">查看详情</button>':index?owner:'今天')+'</td></tr>').join('');
    rows.querySelectorAll('button').forEach((button,position)=>{
      button.onclick=()=>{
        const [name,risk,reason,owner]=visible[position];
        previous=button;
        detail.hidden=false;
        const heading=detail.querySelector('strong');
        heading.textContent=name+' · '+risk;
        detail.querySelector('p').textContent=reason+'　／　负责人：'+owner;
        heading.focus();
        note.textContent='关闭详情或按 Esc，看看列表有没有回到刚才的位置。';
      };
    });
    note.textContent=interactive?(index?'只剩两位高风险客户。点开客户 A，找找风险原因。':'试着只看高风险客户，再打开一条详情。'):
      (index?'现在可以直接看出 A 有投诉、B 已经 14 天没跟进，两位都需要分配负责人。':'A 和 B 都是高风险。你能看出谁有投诉、谁还没人跟进吗？');
  }
  options.forEach((button,index)=>button.onclick=()=>change(index));
  change(0);
}

function showCover(area) {
  area.innerHTML='<div class="line"><strong>课程封面 · 构图草图</strong><div class="example-options">'+
    '<button aria-pressed="true">加上标题</button><button aria-pressed="false">缩成小图</button></div></div>'+
    '<div class="cover-stage">'+designGuide.coverDraft+'</div>'+
    '<p class="example-note">左边留给后期排字，右边用一条线把有风险的客户和负责人连起来。</p>';
  const [heading,shrink]=area.querySelectorAll('button');
  const draft=area.querySelector('.draft-frame');
  heading.onclick=()=>{
    const visible=draft.classList.toggle('with-title');
    heading.setAttribute('aria-pressed',visible);
  };
  shrink.onclick=()=>{
    const small=draft.classList.toggle('is-small');
    shrink.setAttribute('aria-pressed',small);
    area.querySelector('.example-note').textContent=small?'缩小后还能一眼看出哪张卡片指向负责人吗？看不清时，先减少装饰。':
      '左边留给后期排字，右边用一条线把有风险的客户和负责人连起来。';
  };
}

function composePrompt() {
  const fields=[...document.querySelectorAll('#composer :is(input,textarea)')];
  const defaults=fields.map(field=>field.defaultValue);
  const render=()=>{
    const [who,goal,deliverable,limit]=fields.map(field=>field.value.trim());
    const missing=['谁来用','要做什么','想让 AI 给你什么'].filter((label,index)=>!fields[index].value.trim());
    $('#copy').disabled=missing.length>0;
    $('#prompt').textContent=missing.length?'还需要填写「'+missing.join('」「')+'」。':
      ['使用者：'+who,'想做的事：'+goal,'请给我：'+deliverable,limit && '需要注意：'+limit].filter(Boolean).join('\n')+
      '\n\n请按操作顺序说明用户会看到什么、能做什么，以及操作后会发生什么。遇到没说清的规则，先问我。';
    $('#copy').textContent='复制提示词';
    $('#manual').hidden=true;
    const changed=fields.some((field,index)=>field.value!==defaults[index]);
    $('#clear-example').hidden=changed && fields.some(field=>field.value);
    $('#clear-example').textContent=changed?'填入示例':'清空示例';
    $('#answer').hidden=changed;
    $('#check').textContent=changed?'把结果和上面的四个回答对照一下。用户能完成目标吗？你特别提醒的限制，有没有遗漏？':
      '假如报名超时，页面应该先让学员查报名结果。要是 AI 只画了一个“再报一次”的按钮，就让它补上查询结果这一步。';
  };
  $('#composer').hidden=false;
  $('#case').hidden=true;
  $('#lesson-tools').textContent='任意能对话的 AI 助手';
  $('#output').textContent='一条可以复制给 AI 的设计需求';
  $('#method').textContent='把“好用”换成一个看得见的结果。比如提交超时后，学员可以查到自己有没有报上名。';
  $('#clear-example').onclick=()=>{
    const clear=fields.some(field=>field.value);
    for (const field of fields) field.value=clear?'':field.defaultValue;
    render();
    fields[0].focus();
  };
  for (const field of fields) {
    field.placeholder=field.defaultValue;
    field.addEventListener('input',render);
  }
  $('#example').textContent='工作坊报名页先列出场次和剩余名额。选中上午场，底部出现“确认报名”。下午场已满，按钮改成“申请候补”。如果提交超时，按钮改成“查看报名结果”。';
  render();
}

function lesson(lessons, position, course) {
  const item = lessons[position];
  const {skill,project}=course;
  const title=designGuide.titles[item.id-1];
  document.title = title+' · RainDesign';
  $('#lesson').hidden = false;
  $('#lesson-title').textContent = title;
  $('#back').href = route;
  $('#back').textContent = '← '+path.label+'目录';
  $('#number').textContent = path.label+'　/　'+(position+1)+' / '+lessons.length;
  $('#scenario').textContent = item.context;
  $('#brief').textContent = designGuide.intros[item.id-1];
  $('#method').textContent=item.method;
  $('#lesson-tools').textContent = item.tools;
  for (const key of ['output','prompt','example','check']) $('#'+key).textContent = item[key];
  showComparison(item);
  if (item.id===5) composePrompt();
  else $('#copy').textContent=item.id>=19?'复制示例和 Skill':'复制背景和提示词';
  $('#copy').onclick = async ()=>{
    const text = item.id===5?$('#prompt').textContent:item.context+'\n\n'+item.prompt+(item.id>=19?'\n\n'+skill:'');
    try {
      await navigator.clipboard.writeText(text);
      $('#copy').textContent = '已复制';
    } catch {
      $('#manual').hidden = false;
      $('#manual').value = text;
      $('#manual').select();
      $('#copy').textContent = '请手动复制';
    }
  };
  const guide=lessonGuide.current();
  const actions=$('.practice-actions');
  $('#focus').textContent=item.id===5?'用默认示例试一次，看看提示词里提到的超时情况，在手机页面上怎么处理。':guide.focus;
  const privateReference=showcaseMode && /^\/(?:studies|\?collection)/.test(guide.link[1]);
  const reference=resourceLink(privateReference?['查看任务手册','/resources']:guide.link);
  if (!reference.download) {
    reference.target='_blank';
    reference.rel='noopener';
  }
  actions.append(reference);
  const assignment=[3,9,13,15,16,17,19].includes(item.id);
  const step=project?.steps.findIndex(entry=>entry.cards.includes(item.id));
  if (item.id===20 || item.id===5) actions.append(resourceLink(['试试工作坊报名','/practice?case=enroll&'+guide.suffix]));
  else if (item.id===11) actions.append(resourceLink(['对照两稿 · 从海报到报名页','/practice?case=visual&'+guide.suffix]));
  else if (assignment) actions.append(resourceLink(['模拟客户指派','/practice?'+guide.suffix]));
  else if (step>=0) actions.append(resourceLink(['换题练习 · 收藏搜索「'+project.steps[step].output+'」','/practice?case=search&step='+(step+1)+'&'+guide.suffix]));
  actions.append(resourceLink(showcaseMode?['浏览设计灵感','/discover?issue=all']:['找相关参考','/tasks?'+guide.suffix]));
  trackLesson(item.id);
  $('#previous').hidden = !position;
  if (position) $('#previous').href = lessonURL(lessons[position-1].id);
  const next = lessons[position+1];
  $('#next').textContent = next ? '下一篇 →' : '返回目录';
  $('#next').href = next ? lessonURL(next.id) : route;
}

async function loadCourse() {
  try {
    const course = await request('/api/lessons');
    if (page==='guide') designGuide.home(course);
    else if (page==='examples') designGuide.examples(course);
    else {
      const lessons = path.ids ? path.ids.map(number=>course.cards.find(item=>item.id===number)) : course.cards;
      const position = lessons.findIndex(item=>item.id===Number(params.get('lesson')));
      if (position<0) overview(course,lessons);
      else lesson(lessons,position,course);
    }
    const heading=[...document.querySelectorAll('#course h1')].find(node=>!node.closest('[hidden]'));
    document.title=(page==='guide'?'AI 设计指南':heading?.textContent || path.label)+' · RainDesign';
    $('#loading').hidden = true;
    $('#course-files').hidden = false;
    if (course.toolkit && typeof createToolkit==='function') {
      const library=createToolkit(course);
      const key={tools:'tools',skill:'skills',prompt:'prompts',examples:'cases'}[page] || 'tools';
      if (!$('#lesson').hidden) {
        const number=Number(params.get('lesson'));
        library.entry($('.practice-actions'),'L'+format(number));
        if (number===5) $('.practice-actions .kit-entry').textContent='换个例子看提示词 · 客户指派';
      } else if (page==='guide') library.entry($('.guide-top'));
      else if (page==='examples') library.entry($('#example-actions'),null,key);
      else library.entry($('#overview .line'),null,key);
      if (['prompts','tools','skills','cases'].includes(params.get('kit'))) library.open(params.get('kit'),params.get('item'));
    }
  } catch {
    $('#loading').textContent = '暂时无法读取设计指南，请刷新重试。';
  }
}
loadCourse();
