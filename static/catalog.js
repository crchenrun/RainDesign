'use strict';

const skillsMode=location.pathname==='/skills';
const catalog=document.querySelector('#catalog');
const search=document.querySelector('#query');
const notice=document.querySelector('#notice');
const methodTitle=document.querySelector('#method-title');
const dialog=document.querySelector('#skill-detail');
const empty=document.querySelector('#no-results');
const skillGroups=document.querySelector('#skill-groups');
const authorFilter=document.querySelector('#skill-source');
const categories={
  all:'全部',taste:'审美',review:'评审',typography:'字体',color:'配色',layout:'布局',
  motion:'动效',interaction:'交互',components:'组件',effects:'视觉效果',accessibility:'无障碍',lessons:'站内练习'
};
const category=new URLSearchParams(location.search).get('category');
const selectedGroup=Object.hasOwn(categories,category)?category:'all';
const exercises={
  '审美':['纸艺课报名页','/#garden','从海报改成报名页时，保留哪两个视觉特征，才能让人认出这是同一门课？'],
  '评审':['展览海报对比','/ai#judgment','先说出观众最需要知道的信息，再选一版。换成手机预览，你的选择会变吗？'],
  '字体':['展览海报对比','/ai#judgment','只看三秒，记下最先读到的两行。字号和字重把你的视线引向了哪里？'],
  '配色':['经营看板','/ai#dashboard','换一种主色，再找出超过预警线的课程。遮住颜色后，还有哪些线索？'],
  '布局':['定价页拆解','/#example-pricing','逐行对比两个套餐。价格、单位和权益分别放在哪里，才能少来回看几次？'],
  '动效':['订阅价格滚动切换','/#number-flow','从月付切到年付，价格从 49 变成 39。哪个数字动了？货币符号和单位有没有移位？'],
  '交互':['最后一席报名','/#enroll','模拟名额被抢走，检查页面是否清楚区分报名失败、可以候补和已加入候补。'],
  '组件':['定价页试做','/ai#example-pricing-practice','切换月付和年付，检查席位数是否保留，以及总价和计费单位是否一起更新。'],
  '视觉效果':['语音输入光环','/#motion-0','观察光环的明暗和扩散范围。去掉文字后，你能判断系统正在听吗？'],
  '无障碍':['报名页试做','/ai#garden-practice','只用 Tab 和回车完成一次候补，记录焦点看不清或下一步无法到达的位置。']
};
const sections=[
  ['templates','设计模板',[
    ['课程经营看板','调整退款预警线，导出看板网页和数据。','/ai#dashboard-resources','board','用模板'],
    ['课程海报与报名页','填一次课程信息，生成海报和手机报名页。','/ai#garden-resources','garden','用模板'],
    ['团队订阅定价页','改变席位数，比较月付和年付的总价。','/ai#example-pricing-practice','pricing','试算价格']
  ]],
  ['prompts','提示词',[
    ['配图提示词','对照效果图，替换提示词里的主体和风格。','/prompts','landing','看图选词'],
    ['任务提示词','挑一个设计任务，把示例改成自己的项目。','/learn?path=prompt&kit=prompts','prompt','选任务'],
    ['写一份设计需求','填好用户、目标、交付物和限制，生成提示词。','/learn?path=prompt&lesson=5','brief','动手写']
  ]],
  ['tools','设计工具',designGuide.tools.map(([task,name,description,domain])=>[
    name,description,'/learn?path=tools#'+domain,'tool',task
  ])],
  ['files','学习资料',[
    ...(showcaseMode?[]:[['离线学员包','解压后即可离线看课、做练习、读 Skill。','/student.zip','file','ZIP','AI设计实训-学员包.zip']]),
    ['给 AI 的课程数据','把课程和练习交给 AI，按你的任务查找方法。','/api/lessons','file','JSON','RainDesign-lessons.json'],
    ['案例练习集','对比改稿前后的设计，按步骤检查效果。','/learn?path=examples&kit=cases','mobile','看案例']
  ]]
];
let toolkit;
let fileUrl;

function node(tag,text,style) {
  const element=document.createElement(tag);
  if (text) element.textContent=text;
  if (style) element.className=style;
  return element;
}

function link(label,href,style) {
  const anchor=node('a',label,style);
  anchor.href=href;
  return anchor;
}

function matches(...terms) {
  const content=terms.join(' ').toLowerCase();
  return search.value.toLowerCase().trim().split(/\s+/).every(term=>content.includes(term));
}

function preview(type,label) {
  const cover=node('div',null,'art');
  cover.setAttribute('aria-hidden','true');
  cover.dataset.preview=type;
  if (type==='board') {
    cover.classList.add('board-cover');
    cover.inert=true;
    drawBoard(cover,boardExamples[0],true);
  } else if (type==='garden') {
    cover.classList.add('garden');
    cover.innerHTML=gardenArt(0,true)+gardenArt(5,true);
  } else if (['pricing','landing','mobile'].includes(type)) {
    const image=node('img');
    image.alt='';
    image.src='/prompt-examples/'+type+'.svg';
    cover.append(image);
  } else if (type==='file') {
    cover.append(node('code',label));
  } else {
    const sheet=node('div');
    sheet.append(node('small',type==='prompt'?'Prompt  /  01':'Design brief'),node('strong',type==='prompt'?'请为「目标用户」设计…':'用户  /  目标  /  限制'),node('i'),node('i'));
    cover.append(sheet);
  }
  return cover;
}

const tasks=[
  ['从海报做出报名页','哪些视觉元素要保留？报名信息怎么排？','garden',
    ['纸艺课海报','/#garden'],['移动端布局','/skills#kubai-mobile-web'],['制作报名页','/ai#garden-practice']],
  ['让看板突出异常数据','先找出退款率过高的课程，再追到明细。','board',
    ['经营看板','/#dashboard-design'],['信息分组','/skills#kubai-crowded-layouts'],['设置预警线','/ai#dashboard']],
  ['给列表设计筛选条件','筛选结果为空时，怎么帮用户重新找到内容？','landing',
    ['徒步路线','/#example-landing'],['空状态设计','/skills#kubai-empty-states'],['试做筛选器','/ai#example-landing-practice']],
  ['理清定价页的计费规则','切换月付和年付，核对席位数、单价和总价。','pricing',
    ['订阅定价页','/#example-pricing'],['控件选择','/skills#kubai-choice-controls'],['试算套餐价格','/ai#example-pricing-practice']],
  ['把需求写成提示词','说清楚用户、目标和限制，让 AI 知道要交付什么。','brief',
    ['客户跟进页','/learn?path=workflow&lesson=1'],['任务提示词','/learn?path=prompt&kit=prompts'],['写一份需求','/learn?path=prompt&lesson=5']],
  ['检查表单提交结果','区分提交失败和结果未知，避免让用户重复提交。','prompt',
    ['最后一席','/#enroll'],['失败与超时','/learn?path=workflow&lesson=9'],['模拟一次报名','/practice?case=enroll']]
].map(([title,note,art,example,method,exercise])=>({title,note,art,example,method,exercise}));

function handbookLink(label,url) {
  const destination=new URL(url,location.origin);
  if (destination.pathname==='/') destination.pathname='/discover';
  destination.searchParams.set('from','handbook');
  return link(label,destination.href);
}

function showHandbook() {
  const table=node('div',null,'handbook');
  const labels=['看案例','查方法','动手做'];
  const header=node('div',null,'handbook-head');
  for (const heading of ['设计任务',...labels]) header.append(node('span',heading));
  table.append(header);
  for (const {title,note,art,example,method,exercise} of tasks) {
    const steps=[example,method,exercise];
    if (!matches(title,note,...steps.map(([label])=>label))) continue;
    const row=node('article');
    const summary=node('div',null,'task-summary');
    const info=node('div');
    info.append(node('h2',title),node('p',note));
    summary.append(preview(art),info);
    row.append(summary);
    steps.forEach(([label,url],index)=>{
      const action=handbookLink(label,url);
      action.prepend(node('small',labels[index]));
      row.append(action);
    });
    table.append(row);
  }
  if (table.childElementCount>1) catalog.append(table);
}

function showResources() {
  const section=sections.find(([key])=>'#'+key===location.hash);
  const selected=section?.[0];
  const browsing=!search.value.trim();
  methodTitle.textContent=section?.[1] || '任务手册';
  if (!section && location.hash!=='#all') {
    showHandbook();
    if (browsing) return;
    const results=designGuide.skills.filter(skill=>matches('Skill',skill.title,skill.name,skill.author,skill.category,skill.note));
    if (results.length) {
      const group=node('section');
      const heading=link('设计 Skills · '+results.length+' →','/skills');
      const grid=node('div',null,'resource-grid tool-grid');
      for (const skill of results) {
        const item=link('',skill.href,'resource-card');
        item.append(node('strong',skill.title),node('p',skill.note));
        grid.append(item);
      }
      group.append(node('h2'),grid);
      group.firstChild.append(heading);
      catalog.append(group);
    }
  }
  for (const [key,heading,items] of sections) {
    if (selected && selected!==key) continue;
    const grid=node('div',null,'resource-grid');
    if (key==='tools') grid.classList.add('tool-grid');
    items.forEach(item=>{
      const [title,note,href,art,label,filename]=item;
      if (!matches(title,note,heading,label,href,key==='templates'?title+'模板':'')) return;
      const card=link('',href,'resource-card');
      if (filename) card.download=filename;
      const line=node('div');
      line.append(node('strong',title),node('small',label+(filename?' ↓':' →')));
      if (key!=='tools') card.append(preview(art,label));
      card.append(line,node('p',note));
      grid.append(card);
    });
    if (!grid.childElementCount) continue;
    const section=node('section');
    const title=node('h2',heading);
    title.append(node('small',String(grid.childElementCount)));
    if (!selected) section.append(title);
    section.append(grid);
    catalog.append(section);
  }
}

function showSkills() {
  const lessons=selectedGroup==='lessons';
  const includeLessons=lessons || (selectedGroup==='all' && !authorFilter.value && search.value.trim());
  const items=lessons?[]:designGuide.skills.filter(skill=>
    (selectedGroup==='all' || skill.category===categories[selectedGroup]) &&
    (!authorFilter.value || skill.author===authorFilter.value));
  if (includeLessons && toolkit) items.push(...toolkit.skills);
  for (const skill of items) {
    if (!matches(skill.title,skill.id,skill.name,skill.trigger,skill.expected,skill.author,skill.type,skill.keywords,skill.note,skill.category)) continue;
    const card=link('','#'+(skill.id||skill.name),'skill-card');
    card.setAttribute('aria-haspopup','dialog');
    const kind=node('small',skill.repo?skill.category:'站内练习 · '+skill.id);
    if (!skill.repo || skill.demo) kind.append(node('span',skill.demo?'有作者示例':'可下载'));
    const credit=node('div',null,'skill-credit');
    credit.append(node('span',skill.author||'RainDesign'),node('code',skill.name));
    card.append(kind,node('h2',skill.title),node('p',skill.note||skill.trigger),credit);
    card.onclick=event=>{
      if (event.ctrlKey||event.metaKey||event.shiftKey||event.altKey) return;
      event.preventDefault();
      history.pushState({skill:true},'',card.hash);
      openSkill();
    };
    catalog.append(card);
  }
  const count=catalog.childElementCount;
  document.querySelector('#skill-count').textContent=lessons?count+' 份练习':includeLessons?'找到 '+count+' 项':count+' 个 Skill';
}

function openSkill() {
  const remote=designGuide.skills.find(item=>'#'+item.name===location.hash);
  const skill=remote||toolkit?.skills.find(item=>'#'+item.id===location.hash);
  if (!skill) return dialog.close();
  dialog.querySelector('code').textContent=skill.name;
  dialog.querySelector('h2').textContent=skill.title;
  dialog.querySelector('#github-skill').hidden=!remote;
  dialog.querySelector('#lesson-skill').hidden=Boolean(remote);
  if (remote) {
    const repository=dialog.querySelector('#repository');
    repository.href='https://github.com/'+skill.repo;
    repository.textContent=skill.repo+' ↗';
    dialog.querySelector('#skill-note').textContent=skill.note;
    const task=tasks.find(item=>item.method[1]===skill.href);
    const [label,href,question]=task?[...task.exercise,task.note]:exercises[skill.category];
    const action=task && handbookOrigin?handbookLink:link;
    dialog.querySelector('#category-exercise').replaceChildren(
      node('strong',task?.title||skill.category+'练习'),node('p',question),action(task?label+' →':'打开'+label+' →',href)
    );
    const demo=dialog.querySelector('#demo-link');
    demo.hidden=!skill.demo;
    if (skill.demo) demo.href=skill.demo;
    else demo.removeAttribute('href');
    dialog.querySelector('#source-link').href=skill.source;
    const status=dialog.querySelector('#source-status');
    status.textContent='这是外部 Skill。请先阅读作者说明和许可，本站不会自动安装。';
    dialog.querySelector('#copy-source').onclick=async()=>{
      try {
        await navigator.clipboard.writeText(skill.source);
        status.textContent='已复制 GitHub 上的 SKILL.md 链接。';
      } catch {
        status.textContent=skill.source;
      }
    };
  } else showLesson(skill);
  dialog.showModal();
  dialog.scrollTop=0;
}

function showLesson(skill) {
  const notes=dialog.querySelector('dl');
  notes.replaceChildren();
  for (const [label,value] of [['怎么提问',skill.trigger],['如何检查结果',skill.expected],['何时不适用',skill.skip]]) {
    notes.append(node('dt',label),node('dd',value));
  }
  dialog.querySelector('details').open=false;
  const text=dialog.querySelector('pre');
  text.textContent=skill.text;
  const status=dialog.querySelector('#copy-status');
  status.textContent='复制说明后粘贴到 AI 对话里，或下载文件后自行导入。';
  dialog.querySelector('#copy-skill').onclick=async()=>{
    try {
      await navigator.clipboard.writeText(skill.text);
      status.textContent='已复制完整 Skill 说明。';
    } catch {
      dialog.querySelector('details').open=true;
      window.getSelection().selectAllChildren(text);
      status.textContent='已选中说明，请手动复制。';
    }
  };
  if (fileUrl) URL.revokeObjectURL(fileUrl);
  fileUrl=URL.createObjectURL(new Blob([skill.text],{type:'text/markdown;charset=utf-8'}));
  dialog.querySelector('#get-skill').href=fileUrl;
  const related=dialog.querySelector('#related');
  related.replaceChildren(node('strong','配套练习'));
  for (const prompt of toolkit.prompts.filter(item=>item.skill===skill.id).slice(0,3)) {
    related.append(link(prompt.title+' →','/learn?path=prompt&kit=prompts&item='+prompt.id));
  }
  related.append(link('查看全部关联提示词 →','/learn?path=skill&kit=skills&item='+skill.id));
}

function render() {
  catalog.replaceChildren();
  if (skillsMode) showSkills();
  else showResources();
  empty.hidden=Boolean(catalog.childElementCount);
}

function closeSkill() {
  dialog.close();
  if (history.state?.skill) history.back();
  else if (handbookOrigin) returnToHandbook();
  else history.replaceState(null,'',location.pathname+location.search);
}

function searchInput() {
  return document.querySelector('#board-search input') || search;
}

async function start() {
  if (skillsMode) document.title='设计 Skills · RainDesign';
  methodTitle.hidden=skillsMode;
  search.placeholder=skillsMode?'搜索 Skill、作者或任务':'搜索任务、Skill、模板和工具';
  search.setAttribute('aria-label',search.placeholder);
  search.oninput=render;
  empty.querySelector('button').onclick=()=>{
    search.value='';
    authorFilter.value='';
    authorFilter.dispatchEvent(new Event('rd:sync'));
    search.dispatchEvent(new Event('input'));
    searchInput().focus();
  };
  document.addEventListener('keydown',event=>{
    if (event.key==='/' && !dialog.open && !event.target.closest('input,select,[role="listbox"]') && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      searchInput().focus();
    }
  });
  if (skillsMode) {
    document.body.classList.add('skills');
    document.querySelector('#skill-intro').hidden=false;
    skillGroups.hidden=false;
    for (const [key,title] of Object.entries(categories)) {
      const tab=link(title,key==='all'?'/skills':'/skills?category='+key);
      if (key===selectedGroup) tab.setAttribute('aria-current','page');
      skillGroups.append(tab);
    }
    const lessons=selectedGroup==='lessons';
    authorFilter.hidden=lessons;
    const download=document.querySelector('#export-skills');
    download.hidden=lessons;
    if (!lessons) {
      const entries=designGuide.skills.map(({name,category,title,note,author,source,demo})=>
        ({name,category,title,note,author,source,demo}));
      download.href=URL.createObjectURL(new Blob([JSON.stringify(entries,null,2)],{type:'application/json'}));
      download.title='供 AI 读取，包含全部 '+entries.length+' 个 GitHub Skill 的中文导读和原文链接';
    }
    const authors=new Set(designGuide.skills.filter(skill=>selectedGroup==='all' || skill.category===categories[selectedGroup]).map(skill=>skill.author));
    for (const author of [...authors].sort((left,right)=>left.localeCompare(right,'en'))) {
      authorFilter.add(new Option(author,author));
    }
    authorFilter.onchange=render;
    dialog.querySelector('#close').onclick=closeSkill;
    dialog.oncancel=event=>{event.preventDefault();closeSkill();};
    dialog.addEventListener('close',()=>{URL.revokeObjectURL(fileUrl);fileUrl=null;});
    window.addEventListener('hashchange',openSkill);
    notice.hidden=true;
    render();
    openSkill();
    try {
      const response=await fetch('/api/lessons');
      if (!response.ok) throw Error();
      toolkit=(await response.json()).toolkit;
    } catch {
      notice.hidden=false;
      notice.textContent='站内练习暂时无法加载。';
      empty.hidden=true;
      return;
    }
    if (lessons || search.value) render();
    if (!dialog.open) openSkill();
    return;
  } else {
    window.addEventListener('hashchange',()=>{
      search.value='';
      search.dispatchEvent(new Event('rd:sync'));
      render();
      window.scrollTo(0,0);
    });
  }
  render();
  notice.hidden=true;
}
start().catch(()=>{notice.textContent='栏目暂时无法加载，请刷新重试。';});
