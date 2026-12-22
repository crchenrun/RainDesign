'use strict';

const pageStudies=[
  {
    id:'landing',brand:'漫野',title:'徒步网站如何引导用户选路线？',topic:'界面设计',
    keywords:'官网 落地页 徒步 路线 首屏 筛选 无结果 空状态',
    note:'首屏只让用户做一个决定。先看看去哪儿，再考虑走多远。',
    points:[
      ['把文字放在山脊上方','左侧的浅色天空托住深绿标题，右侧的落日和小路保持完整。换背景时先检查这块留白。',75,140,514,241],
      ['让按钮说出下一步','「探索路线」紧接在介绍下方，沿用标题左边线。读完一句话就知道点开会看到什么。',83,389,226,86],
      ['把出发前的顾虑留到下一层','底部依次回应选路、导航和路况。它们解释服务范围，图中看不到具体筛选过程。',46,665,1108,117]
    ],
    exercise:'试做路线筛选',task:'点「探索路线」，同时选择「5 公里内」和「进阶」。没有匹配时，试着只取消一个条件。',
    prompt:'为[产品名称]设计户外活动首页。在山景留白处安排标题和「探索路线」。点击后按距离、难度组合筛选。无结果时保留条件，允许逐项取消或全部清除。窄屏下保留按钮，检查文字对比度。',
    initial:{explore:false,short:false,advanced:false}
  },
  {
    id:'mobile',brand:'日常咖啡',title:'咖啡食谱，先推荐还是先看历史？',topic:'移动端',
    keywords:'App 咖啡 食谱 推荐 首页 新用户 回访 最近制作 空状态',
    note:'第一次来要能选一杯，第二次来要能快速找到上次那杯。',
    points:[
      ['先帮人判断做不做得来','拿铁图下直接写出「5 分钟」和「新手友好」。用户不用进入配方页才知道难度。',264,227,273,263],
      ['给老用户留一条近路','「最近制作」保留饮品名和时间，用一行就能找回昨天那杯。原图没有展示首次访问。',264,493,273,128],
      ['把准备工作放在开始之前','详情列出原料和克数，再给出「开始制作」。缺材料的人能在动手前做判断。',660,521,276,176]
    ],
    exercise:'试做新老用户首页',task:'在「首次使用」和「再次打开」之间切换，看看第二个入口如何变化。点一杯咖啡，检查材料后返回。',
    prompt:'为[应用名称]设计手机食谱首页。推荐卡显示饮品、用时和难度。首次使用展示另一道入门食谱，再次打开时原位换成最近制作。点击任一饮品展示对应材料，返回后保持原场景。',
    initial:{returning:true,drink:''}
  },
  {
    id:'pricing',brand:'Flowbase',title:'定价页如何让人看清方案差别？',topic:'界面设计',
    keywords:'定价页 订阅 方案 对比 SaaS 年付 月付 总价 计费周期 席位',
    note:'选中年付后，三个方案显示的仍是每人每月价格。用户还要算一次才知道全年要付多少。',
    points:[
      ['让三个方案共用一个周期','切换放在卡片上方，月付与年付作用于整组。原图没有展示月付单价，无法核对折扣。',423,176,355,80],
      ['对齐同一行的价格和单位','¥0、¥39、¥99 都按人按月列出，方便横向扫读。团队版年付时还需要展示席位数和全年总额。',76,355,1048,84],
      ['用按钮说明选择后的动作','免费使用、试用和联系销售是三种不同的下一步。中间的深色按钮与推荐标记指向同一方案。',76,443,1048,79]
    ],
    exercise:'试算团队年付总价',task:'切换月付和年付，再调整席位数。年付沿用图中的月均价，月付单价为练习假设，不沿用图中的折扣。',
    prompt:'为[产品名称]制作可切换月付和年付的定价页。统一对齐价格、单位与权益。团队版和企业版按席位计费，个人版免费。年付同时展示月均单价、席位数和全年总额。不要推断折扣或发起付款。',
    initial:{annual:true,seats:3}
  }
].map(item=>({...item,id:'example-'+item.id,image:'/prompt-examples/'+item.id+'.svg',type:'拆解与实践',
  links:[['练习分析参考图','/learn?lesson=7'],['查看配图提示词','/prompts']]}));

function sampleIssue() {
  const items = [
    ['garden', '品牌视觉', '动手实践', '一张海报如何变成报名页？', '纸花缩小后，空出来的位置放场次和余位。满员时，按钮也要从「立即报名」换成「加入候补」。'],
    ['example-landing', '界面设计', '设计拆解', '怎样引导用户选路线？', '标题和「探索路线」沿左边线对齐，读完介绍就能看到下一步。右侧的山路和落日仍然完整。'],
    ['dashboard', '设计工程', '动手实践', '平均值会藏起哪些异常？', '筛选预警课程时，保留全部订单的退款率作对照，避免把局部异常看成整体变化。'],
    ['example-mobile', '移动端', '设计拆解', '第二次打开，还要重新找配方吗？', '在推荐卡下留一行「最近制作」，用饮品名和时间帮回访用户认出昨天那一杯。'],
    ['example-pricing', '界面设计', '动手实践', '年付到底要付多少？', '固定团队人数，把每人月均价和全年应付总额放在一起，检查两处数字能否对上。'],
    ['motion-1', '交互动效', '动手实践', '视图切换时，怎样跟住目标？', '从网格切到列表时，颜色和顺序是认出原卡片的两条线索。']
  ];
  return {
    date: '2026-12-20', headline: '让下一步看得见', revision: 0, omitted: 0,
    summary: '从一次报名到一次筛选，看六个界面怎样帮助用户做决定、核对结果。',
    entries: items.map(([track], id) => ({ id, revision: 0, track })),
    items: items.map(([, topic, purpose, title, note], id) => ({
      id, revision: 0, topic, title, note, purpose,
      sources: ['RainDesign 站内示例'], published: '', url: ''
    }))
  };
}

function dailyTracks() {
  const studyInfo = {
    'example-landing': ['徒步路线筛选', 'kubai-empty-states'],
    'example-mobile': ['咖啡食谱首页', 'prototype'],
    'example-pricing': ['团队订阅定价', 'kubai-choice-controls']
  };
  return [
    {
      id: 'garden', title: '纸艺课报名页', skill: 'kubai-mobile-web',
      observation: '保留纸花和标题，把插画缩到页顶，给场次、余位和报名按钮留出空间。',
      task: '改一次课程名，模拟最后一席被抢走，再确认候补状态。',
      detail: '/#garden', practice: '/ai#garden-practice', resource: '/ai#garden-resources',
      result: '/ai#garden-result', outcome: '可导出课程海报 SVG 和可点击的报名页 HTML。',
      prompt: '把课程海报改成 360 像素宽的报名页。首屏显示时间、余位和主按钮。模拟报名时刚刚满员，用户主动加入候补后才能显示候补成功。'
    },
    {
      id: 'dashboard', title: '课程退款看板', skill: 'kubai-crowded-layouts',
      observation: '整体退款率低于 8%，仍有两门课超过预警线。把总体指标和异常明细放在一起，方便核对。',
      task: '调低预警线，筛出异常课程，展开一行核对分子和分母。',
      detail: '/#dashboard-design', practice: '/ai#dashboard', resource: '/ai#dashboard-resources',
      result: '/ai#dashboard-result', outcome: '可导出带筛选和明细的看板 HTML。',
      prompt: '为课程运营人员设计退款预警看板。保留总订单和总退款数，用总退款数除以总订单数计算整体退款率。按预警线筛选课程时保持总览不变，展开可核对每门课的订单数。'
    },
    ...pageStudies.filter(study => Object.hasOwn(studyInfo, study.id)).map(study => ({
      id: study.id, title: studyInfo[study.id][0], skill: studyInfo[study.id][1],
      detail: '/#' + study.id, practice: '/ai#' + study.id + '-practice',
      outcome: '可下载当前状态的离线练习 HTML。',
      observation: study.note, task: study.task, prompt: study.prompt, image: study.image
    })),
    {
      id: 'motion-1', title: '网格与列表切换', skill: 'kubai-ui-continuity',
      observation: examples[1].note, task: '慢放转场，跟住紫色卡片，检查它在切换后的位置和顺序。',
      detail: '/#motion-1', practice: '/motion#1', resource: '/learn?lesson=12',
      outcome: '在播放器里逐帧核对位置和顺序。',
      prompt: '设计三张卡片在网格和列表之间的切换。保留内容、颜色、顺序与焦点，先切换选中状态，再移动卡片。提供减少动态效果时的替代方案。'
    }
  ];
}

const copyStudies={
  'review-copy':{
    source:'VS Code',url:'https://code.visualstudio.com/docs/agents/run/review-code-edits',
    insight:'VS Code 的 Copilot 编辑器允许逐处保留或撤销改动。即使 AI 一次改了多处，你也可以只留下其中一处。',
    title:'为什么要逐句确认 AI 改稿？',topic:'界面设计',skill:'kubai-choice-controls',
    test:'试着两处都采纳，再只恢复座位说明。确认精简的标题还在，通知也没有承诺座位。',
    steps:['把同样的选择用在候补通知上。把标题和座位说明分开，让人分别决定。','在 VS Code 中，待审改动已写入文件。这份通知练习从原文开始，选中建议后才更新预览。','读完整条通知，检查它是否承诺了一个还没拿到的座位。'],
    prompt:'为[业务场景]设计逐条审稿界面。把原文和改写按语义对齐，区分措辞变化和事实变化。允许逐条采纳、保留原句和恢复原文。展示最终全文。用「已加入候补，尚未获得座位」测试，确保改写不会承诺座位。'
  },
  'proofread-original':{
    source:'Apple',url:'https://support.apple.com/zh-cn/guide/iphone/iph6f08da1d2/18.0/ios/18.0',
    insight:'iOS 18 的写作工具在校对时可以切换原文、逐项查看解释、放弃一处修改，也可以复原全文。',
    title:'在手机上看一眼原文，会丢掉改稿吗？',topic:'移动端',skill:'kubai-mobile-web',
    test:'先改标题，再点「对照原文」。切回当前稿，标题应该还是改后的版本。最后试试「恢复原文」。',
    steps:['对照时只切换画面，保留已经选好的两处文案。','把局部取舍贴在句子旁。整篇恢复放到全文预览旁，写清操作范围。'],
    prompt:'为[编辑器名称]设计手机校对流程。用同一段通知展示对照原文、恢复一句、恢复全文三个动作。分别写明动作后屏幕显示的内容、哪些选择被保留，以及怎样返回。'
  },
  'suggest-preview':{
    source:'Google 文档',url:'https://support.google.com/docs/answer/6033474?hl=zh-Hans',
    insight:'Google 文档的建议模式用颜色与删除线标记改动。审核人可以逐条决定，也能预览全部接受或全部拒绝后的文档。',
    title:'两句单看都通顺，合起来还成立吗？',topic:'体验研究',skill:'accessibility-compliance',
    test:'两处都选建议，读出整条通知。圈出相互矛盾的状态，检查页面有没有用文字提示风险。',
    steps:['标明哪句是原文、哪句是建议。遮掉颜色，仍要看得出两者的关系。','把通知拼回完整句子，检查「已加入候补」和「已为你保留座位」是否能同时成立。'],
    prompt:'检查[通知原文]的修改建议。先按句列出原句、改写和事实变化，再展示全部接受后的全文。标记自相矛盾的承诺，给出只采纳安全修改的版本。'
  },
  'restore-block':{
    source:'Notion',url:'https://www.notion.com/help/duplicate-delete-and-restore-content',
    insight:'在 Notion 的版本历史里，可以从旧版本复制需要的内容块，也可以把整个页面恢复到先前版本。',
    title:'怎样只找回一句话，保留后来改过的时间？',topic:'设计工程',skill:'interaction-design',
    test:'在练习里分别改动两句。只把第二句换回原文，检查第一句是否保留。再对比恢复全文的结果。',
    steps:['先核对旧版和当前稿的开课时间。把需要恢复的内容缩小到座位说明这一句。','如果只复制这一句，其他字段应保持原样。恢复整页前，先预览会被覆盖的改动。'],
    prompt:'为[协作产品]设计版本恢复流程。用新版改了开课时间、旧版保留正确候补说明的例子，比较找回单句和恢复整页。给出两个操作的影响范围、预览和验收步骤。'
  }
};

function copyStudyArt(id) {
  const ink='#18294a';
  const cobalt='#294cc8';
  const coral='#fa583b';
  const cream='#fff9e8';
  const bloom=(left,top,size)=>'<g transform="translate('+left+' '+top+') scale('+size+')">'+
    repeat(10,index=>'<g transform="rotate('+index*36+')"><path d="M0 0L-10 -24L0 -36L10 -24Z" fill="'+coral+'"/><path d="M0 0V-36L10 -24Z" fill="#ff9270"/></g>')+
    circle(0,0,12,ink)+circle(0,0,7,'#ffce54')+'</g>';
  const text=(left,top,value,size)=>label(left,top,value,size,ink,650);
  if (id==='review-copy') {
    return background(cobalt)+repeat(14,index=>line('M-70 '+index*25+'l550 -185','#ffffff16',1))+
      '<g transform="rotate(-6 193 125)">'+box(59,31,274,193,6,'#142c85')+box(55,26,274,192,6,cream)+
      text(74,54,'纸艺拼贴课',13)+label(217,54,'候补通知',12,ink)+line('M74 65H310',ink,1)+
      label(74,87,'原文',11,ink)+text(73,115,'尚未获得座位',24)+
      '<path d="M55 134H329" stroke="#9e988c" stroke-dasharray="4 4"/>'+circle(55,134,6,cobalt)+circle(329,134,6,cobalt)+
      label(74,157,'改写建议',11,ink)+box(69,165,200,32,2,'#ffde9b')+text(73,190,'已为你保留座位',26)+
      line('M143 198Q187 190 232 197M156 201Q183 198 200 201',coral,3)+'</g>'+
      bloom(311,43,1.12)+'<g transform="rotate(10 320 171)">'+circle(320,171,31,'#ffcc48')+
      line('M308 161C308 148 333 149 331 163C330 171 319 169 319 178',ink,5)+circle(319,188,3.1,ink)+'</g>';
  }
  if (id==='proofread-original') {
    return background('#e5dffd')+circle(198,208,175,'#c4b8f4')+
      box(93,23,214,270,30,ink)+box(98,28,204,260,26,'white')+box(171,36,58,12,6,ink)+
      text(118,82,'纸艺拼贴课',17)+bloom(266,74,.44)+text(118,121,'已加入候补。',16)+text(118,147,'尚未获得座位。',16)+
      line('M118 153H230','#9558ed',3)+box(112,179,176,40,20,'#efeff6')+box(116,183,84,32,16,ink)+
      label(144,204,'原文',14,'white')+text(225,204,'改稿',14);
  }
  if (id==='suggest-preview') {
    return background('#f7dcab')+box(34,30,241,216,6,cream)+text(55,67,'候补通知',18)+
      label(55,105,'候补操作已完成',16,ink)+line('M54 99H168',coral,2)+
      box(53,116,90,26,3,'#c2edd8')+text(57,135,'已加入候补',16)+
      text(55,171,'尚未获得座位。',16)+line('M55 197H210M55 212H177','#e5dac0',4)+
      line('M148 129H187V103H211',ink,1.5)+circle(148,129,3,ink)+
      box(204,78,173,92,13,ink)+label(220,105,'修改建议',12,'#bdd0ff')+label(220,130,'保留候补状态',17,'white',600)+
      line('M327 98l5 5 10 -12','#77ebba',3)+line('M355 93l9 9m0 -9l-9 9','white',2);
  }
  return background('#bce2db')+line('M54 57V192',ink,2)+
    circle(54,61,9,ink)+circle(54,179,9,ink)+circle(54,179,4,'#bce2db')+
    box(82,25,266,86,9,cream)+text(101,51,'旧版',12)+label(252,52,'周六 14:00',14,ink)+
    box(98,62,132,30,3,'#ffe083')+text(102,83,'尚未获得座位',18)+
    box(82,133,266,86,9,'white')+text(101,160,'当前稿',12)+label(252,160,'周六 15:00',14,cobalt,650)+
    text(102,197,'尚未获得座位',18)+line('M235 77C385 77 385 185 236 185m13 -12l-13 12 13 12',cobalt,3);
}

function setupCopyStudy(preview) {
  const [design,practice]=select('#study-views').children;
  const artwork=preview.firstElementChild;
  const exercise=element('section',null,'copy-exercise');
  exercise.setAttribute('aria-label','候补通知审稿');
  const pairs=[
    ['标题','候补操作已完成','已加入候补'],
    ['座位说明','尚未获得座位','已为你保留座位']
  ];
  const choices=[null,null];
  const result=element('div',null,'copy-result');
  const caption=element('small');
  const headline=element('strong');
  const sentence=element('span');
  result.append(caption,headline,sentence);
  const feedback=element('p',null,'copy-feedback');
  feedback.setAttribute('role','status');
  const tools=element('div',null,'copy-tools');
  function button(title,variant='secondary') {
    const control=readingButton(element('button',title),variant);
    control.type='button';
    return control;
  }
  const compare=button('对照原文');
  const reset=button('恢复原文');
  const copy=button('复制通知','primary');
  let original=false;
  const rows=pairs.map(([field,before,after],index)=>{
    const row=element('div',null,'copy-options');
    row.setAttribute('role','group');
    row.setAttribute('aria-label',field);
    const buttons=[before,after].map((value,option)=>{
      const choice=button(value);
      choice.prepend(element('small',option?'建议':'原句'));
      choice.onclick=()=>{
        choices[index]=option;
        original=false;
        render();
      };
      return choice;
    });
    row.append(...buttons);
    exercise.append(row);
    return buttons;
  });
  function render() {
    rows.forEach((row,index)=>row.forEach((control,option)=>{
      control.setAttribute('aria-pressed',String(choices[index]===option));
    }));
    const pending=choices.filter(value=>value===null).length;
    const unsafe=choices[1]===1;
    caption.textContent=(original?'原文对照':'当前通知')+' · 纸艺拼贴课';
    headline.textContent=pairs[0][original?1:1+(choices[0]??0)];
    sentence.textContent=pairs[1][original?1:1+(choices[1]??0)]+'。';
    compare.textContent=original?'返回当前稿':'对照原文';
    compare.disabled=reset.disabled=pending===2;
    copy.disabled=original||unsafe||pending>0;
    feedback.dataset.risk=String(unsafe&&!original);
    feedback.textContent=original?'正在查看原文，已选内容保留。':
      unsafe?'这句话承诺了座位，但学员只加入了候补。请重新选择座位说明。':
      pending?'还有 '+pending+' 处待确认。每行选一句，未选时预览沿用原句。':
      choices[0]===1?'标题更短，座位状态也准确。可以复制通知。':'座位状态准确。标题还可以更简洁。';
  }
  compare.onclick=()=>{original=!original;render();};
  reset.onclick=()=>{
    original=false;
    choices.fill(null);
    render();
    rows[0][0].focus();
  };
  copy.onclick=async()=>{
    const text=headline.textContent+'。'+sentence.textContent;
    try {
      await navigator.clipboard.writeText(text);
      if (!copy.disabled && text===headline.textContent+'。'+sentence.textContent) feedback.textContent='已复制通知，未发送。';
    } catch {
      feedback.textContent='无法写入剪贴板，请手动复制预览中的两句话。';
    }
  };
  tools.append(compare,reset,copy);
  exercise.prepend(element('p','学员已加入候补，尚未获得座位。请逐句审核。'));
  exercise.append(result,tools,feedback,element('small','本机模拟 · 建议已预设，未接入模型，不发送通知'));
  const start=button('试审两处改动','primary');
  const advance=element('div',null,'copy-tools');
  advance.append(start);
  function show(active,initial=false) {
    design.setAttribute('aria-pressed',String(!active));
    practice.setAttribute('aria-pressed',String(active));
    preview.replaceChildren(...(active?[exercise]:[artwork,advance]));
    preview.dispatchEvent(new Event('rd:entries'));
    if (initial) return;
    history.replaceState(history.state,'',active?'#review-copy-practice':'#review-copy');
    story.scrollTop=0;
    (active?practice:design).focus({preventScroll:true});
  }
  render();
  design.onclick=()=>show(false);
  start.onclick=practice.onclick=()=>show(true);
  show(location.hash==='#review-copy-practice',true);
}

function setupPageStudy(item,preview,method,actions) {
  const views=select('#study-views');
  const [read,tryIt]=views.children;
  const reference=preview.firstElementChild;
  const title=select('#story-title');
  const model=element('div',null,'study-model');
  const data={title:item.brand,kind:item.id,...item.initial};
  const insights=element('div',null,'study-insights');
  const proceed=element('button',item.exercise+' →','study-next');
  const originalLinks=Array.from(actions.children);
  const caption=element('div',null,'study-caption');
  caption.setAttribute('role','status');
  const note=element('p',item.note);
  const feedback=element('p',null,'study-feedback');
  feedback.setAttribute('role','status');
  const save=element('button','下载离线练习 HTML ↓','study-next');
  const status=element('small');
  status.setAttribute('role','status');
  reference.classList.add('study-reference');
  reference.dataset.kind=item.id;
  const markers=[];
  const rows=[];
  let active=-1;
  function highlight(index) {
    active=active===index?-1:index;
    caption.hidden=active===-1;
    if (!caption.hidden) {
      const [heading,description]=item.points[active];
      caption.replaceChildren(element('strong',heading),element('span',description));
    }
    for (const group of [markers,rows]) {
      group.forEach((button,position)=>button.setAttribute('aria-pressed',String(position===active)));
    }
  }
  item.points.forEach(([heading,description,left,top,width,height],index)=>{
    const number=String(index+1);
    const marker=element('button',null,'study-marker');
    marker.setAttribute('aria-label','查看拆解 '+number+' · '+heading);
    marker.append(element('span',number));
    Object.assign(marker.style,{left:left/12+'%',top:top/8+'%',width:width/12+'%',height:height/8+'%'});
    const row=element('button');
    row.append(element('span',number),element('strong',heading),element('small',description));
    marker.onclick=()=>highlight(index);
    row.onclick=()=>{
      highlight(index);
      if (active!==-1 && reference.getBoundingClientRect().top<story.getBoundingClientRect().top) {
        reference.scrollIntoView({block:'start'});
      }
    };
    markers.push(marker);
    rows.push(row);
    reference.append(marker);
    insights.append(row);
  });
  highlight(0);

  function show(practice,initial=false) {
    read.setAttribute('aria-pressed',String(!practice));
    tryIt.setAttribute('aria-pressed',String(practice));
    title.textContent=practice?item.exercise:item.title;
    if (practice) preview.replaceChildren(model);
    else preview.replaceChildren(reference,caption);
    actions.replaceChildren(...(practice?[element('span','本机模拟 · 仅使用示例数据')]:originalLinks));
    if (practice) {
      method.replaceChildren(element('p',item.task),feedback,save,status,element('small','提示词可手动交给外部 AI。本站未连接模型。'));
      runPageStudy(model,data,(summary,rules)=>{
        feedback.textContent=summary;
        status.textContent='';
        displayPrompt(item.prompt+'\n\n请输出离线 HTML。'+rules+'\n验收时复现当前状态。'+summary,true);
        const input=select('#variables input');
        input.placeholder=item.brand;
        input.maxLength=32;
        if (!input.value) {
          input.value=item.brand;
          input.oninput();
        }
        const rename=()=>{
          data.title=input.value.trim()||item.brand;
          model.querySelector('.study-brand').textContent=data.title;
        };
        input.addEventListener('input',rename);
        rename();
      });
    } else {
      method.replaceChildren(note,insights,proceed);
      displayPrompt(item.prompt,true);
      select('#variables input').maxLength=32;
    }
    if (initial) return;
    history.replaceState(history.state,'','#'+item.id+(practice?'-practice':''));
    story.scrollTop=0;
    (practice?tryIt:read).focus({preventScroll:true});
  }
  save.onclick=async()=>{
    try {
      await exportPrototype({...data},'/page-studies.css','界面实践','study-model',runPageStudy);
      status.textContent='已请求下载，打开 HTML 可继续操作。';
    } catch {
      status.textContent='无法下载，请检查本机服务后重试。';
    }
  };
  read.onclick=()=>show(false);
  tryIt.onclick=proceed.onclick=()=>show(true);
  show(location.hash.endsWith('-practice'),true);
}

function runPageStudy(root,data,report=()=>{}) {
  const routes=[['溪畔步道',3,'入门'],['林间环线',7,'轻松'],['山脊穿越',12,'进阶']];
  const rates=[['个人版',0,0,'3 个个人项目'],['团队版',49,39,'团队实时协作'],['企业版',119,99,'企业单点登录']];
  const rules={
    'example-landing':'模拟路线为'+routes.map(([name,distance,level])=>name+' '+distance+' 公里 '+level).join('、')+'。提供「5 公里内」和「进阶」两个可叠加的筛选条件。',
    'example-mobile':'主推海盐燕麦拿铁，首次使用加推冰美式，再次打开显示上次制作的榛果卡布奇诺。仅使用模拟记录。',
    'example-pricing':'使用模拟价格，月付单价和年付月均价分别为'+rates.map(([name,monthly,annual])=>name+' ¥'+monthly+' / ¥'+annual).join('、')+'。席位范围为 1 到 99。'
  };
  function node(tag,text,style) {
    const part=document.createElement(tag);
    part.textContent=text;
    if (style) part.className=style;
    return part;
  }
  function button(label,key,change,pressed) {
    const control=node('button',label);
    control.dataset.action=key;
    if (pressed!==undefined) control.setAttribute('aria-pressed',String(pressed));
    control.onclick=()=>{
      change();
      draw();
      const next=root.querySelector('[data-action="'+key+'"]:not(:disabled)')||root.querySelector('button:not(:disabled)');
      next.focus({preventScroll:true});
    };
    return control;
  }
  function trail(page) {
    const scene=node('div','','trail-scene');
    scene.append(node('h2','下一座山，\n从这里出发。'));
    if (!data.explore) {
      scene.append(button('探索路线 →','explore',()=>{data.explore=true;}));
      page.append(scene);
      return '首页只突出「探索路线」。进入后可以按距离和难度选路。';
    }
    const controls=node('div','','study-controls');
    controls.append(button('5 公里内','short',()=>{data.short=!data.short;},data.short),
      button('进阶','advanced',()=>{data.advanced=!data.advanced;},data.advanced),
      button('清除条件','reset',()=>{data.short=data.advanced=false;}));
    const matches=routes.filter(([,distance,level])=>(!data.short||distance<=5)&&(!data.advanced||level==='进阶'));
    page.append(scene,controls);
    for (const [name,distance,level] of matches) {
      const row=node('div','','study-line');
      row.append(node('strong',name),node('span',distance+' 公里 · '+level));
      page.append(row);
    }
    if (!matches.length) page.append(node('p','没有符合条件的路线。取消「5 公里内」可查看较长的进阶路线。'));
    page.append(button('← 返回首页','home',()=>{data.explore=false;}));
    const filter=[data.short?'5 公里内':'不限距离',data.advanced?'进阶':'不限难度'].join(' · ');
    return filter+'，共 '+matches.length+' 条路线。'+(matches.length?'再次点击已选条件即可取消。':'保留两个已选条件，让用户自己决定放宽哪一个。');
  }
  function coffee(page) {
    const recipes={
      '海盐燕麦拿铁':['5 分钟','浓缩咖啡 36 g、燕麦奶 150 ml、海盐 1 g、蜂蜜 5 g'],
      '榛果卡布奇诺':['6 分钟','浓缩咖啡 30 g、牛奶 120 ml、榛果糖浆 8 ml'],
      '冰美式':['2 分钟','浓缩咖啡 30 g、冰水 120 ml、冰块 60 g']
    };
    const group=data.returning?'再次打开':'首次使用';
    const second=data.returning?'榛果卡布奇诺':'冰美式';
    const section=data.returning?'最近制作':'入门推荐';
    const cup=node('div','','study-cup');
    if (data.drink) {
      const [time,ingredients]=recipes[data.drink];
      page.append(button('← 返回食谱','back',()=>{data.drink='';}),cup,node('h2',data.drink),node('p',time+' · 简单'),node('strong','需要准备'),node('p',ingredients));
      return group+'，已打开「'+data.drink+'」。返回时应保留「'+section+'」和对应饮品。';
    }
    const controls=node('div','','study-controls');
    controls.append(button('首次使用','new',()=>{data.returning=false;},!data.returning),
      button('再次打开','return',()=>{data.returning=true;},data.returning));
    const main=button('','featured',()=>{data.drink='海盐燕麦拿铁';});
    main.append(cup,node('strong','海盐燕麦拿铁'),node('span','5 分钟　/　新手友好'));
    const other=button('','second',()=>{data.drink=second;});
    other.append(node('strong',second),node('span',data.returning?'昨天 08:25　›':'2 分钟　›'));
    page.append(controls,main,node('strong',section),other);
    return group+'，主推荐保持不变。下方显示「'+section+' · '+second+'」，'+(data.returning?'方便再做一杯。':'没有制作记录也有内容可选。');
  }
  function pricing(page) {
    const controls=node('div','','study-controls');
    const minus=button('−','minus',()=>data.seats--);
    const plus=button('+','plus',()=>data.seats++);
    minus.disabled=data.seats===1;
    plus.disabled=data.seats===99;
    minus.setAttribute('aria-label','减少席位');
    plus.setAttribute('aria-label','增加席位');
    controls.append(button('月付','monthly',()=>{data.annual=false;},!data.annual),
      button('年付','annual',()=>{data.annual=true;},data.annual));
    const counter=node('div','','seat-count');
    counter.append(minus,node('strong',data.seats+' 席'),plus);
    controls.append(counter);
    page.append(node('h2','为团队选择合适的方案'),controls);
    const plans=node('div','','study-plans');
    const months=data.annual?12:1;
    const period=data.annual?'年':'月';
    const price=rates[1][data.annual?2:1];
    for (const [name,monthly,annual,feature] of rates) {
      const rate=data.annual?annual:monthly;
      const plan=node('div','');
      plan.append(node('strong',name),node('b','¥'+rate),node('small','每人每月'),node('span',feature),
        node('strong',rate?'¥'+rate*months*data.seats+' / '+period:'个人免费'));
      plans.append(plan);
    }
    page.append(plans,node('p','示例报价，个人版限单人。仅做费用演示，不产生订单。'));
    return '团队版'+period+'付，¥'+price+' × '+data.seats+' 席 × '+months+' 个月 = ¥'+price*data.seats*months+'。切换计费周期时应保留席位数。';
  }
  function draw() {
    const page=node('section','','study-page');
    page.dataset.kind=data.kind;
    const header=node('div','','study-head');
    header.append(node('strong',data.title,'study-brand'),node('small','交互模拟'));
    page.append(header);
    const summary=data.kind==='example-landing'?trail(page):data.kind==='example-mobile'?coffee(page):pricing(page);
    root.replaceChildren(page);
    report(summary,rules[data.kind]);
  }
  draw();
}
