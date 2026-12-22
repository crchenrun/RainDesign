'use strict';

const select = selector => document.querySelector(selector);
const feed = select('#feed');
const search = select('#query');
const story = select('#story');
const promptMode = location.pathname === '/prompts';
const aiMode = location.pathname === '/ai';
const homeMode=!promptMode&&!aiMode;
const editions=homeMode?JSON.parse(select('#daily-editions').textContent):[];
let issueKey,edition;
let issueError='';
const localScope=select('#local-scope');
const tag = new URLSearchParams(location.search).get('tag');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const records = [];
const guides = [];
const materials = [];
const skillByExample=new Map([
  ['dashboard','S01'],['garden','S05'],['enroll','S03'],['judgment','S05'],
  ['example-landing','S03'],['example-mobile','S02'],['example-pricing','S04']
]);
const githubByExample=new Map([
  ...dailyTracks().map(track=>[track.id,track.skill]),
  ['enroll','kubai-loading-states'],['motion-0','kubai-agent-loaders'],['motion-5','kubai-drag-ripple'],
  ['motion-6','kubai-streaming-text'],['motion-4','kubai-loading-states'],['motion-3','choreograph']
]);
const practiceTemplates = [
  {title:'课程海报与报名页模板',type:'提示词 · JSON',keywords:'纸艺拼贴课 海报转报名页 候补 课程海报模板 纸上花园 SVG',href:'/ai#garden-resources'},
  {title:'课程经营看板模板',type:'提示词 · JSON',keywords:'退款率 预警 数据后台 仪表盘',href:'/ai#dashboard-resources'}
];
const demonstrations = new Map([
  ['dashboard',['制作退款预警看板','调整预警线，导出网页原型']],
  ['enroll',['模拟最后一席报名','名额被抢走后，试着加入候补']],
  ['garden',['从海报制作报名页','修改课程信息，导出海报和网页']],
  ['judgment',['比较两版展览海报','调整阅读顺序，解释你的选择']]
]);
const animations = new Map();
let paused = reduced.matches;
let topic = '全部';
let maximum = 18;
let pending;
let searchTimer;
let copyTimer;
let current;
let available = true;

function element(tagName, text, className) {
  const node = document.createElement(tagName);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function link(title, href) {
  const node = element('a',title);
  node.href = href;
  return node;
}

function issueUrl(date) {
  return '/discover?issue='+encodeURIComponent(date);
}

function dateLabel(date) {
  const [,month,day]=date.split('-');
  return Number(month)+'月'+Number(day)+'日';
}

function readingEdition(entry,sample=false) {
  const key=sample?'sample':'local-'+entry.date;
  const tracks=new Map(dailyTracks().map(track=>[track.id,track]));
  const items=entry.items.map((article,index)=>{
    const track=tracks.get(article.track);
    if ((article.purpose==='收藏参考' ? article.track!=='' : !track) ||
        (!sample && new URL(article.url).protocol!=='https:')) throw Error();
    return [key+'-'+index,article.note,article.title,{...article,track}];
  });
  return {key,items,date:entry.date,headline:entry.headline,summary:entry.summary,local:!sample,sample};
}

async function setupEditions() {
  const requested=new URLSearchParams(location.search).get('issue');
  const flag=select('meta[name="local-editions"]');
  if (requested==='sample' && !showcaseMode) {
    const sample=sampleIssue();
    const items=sample.entries.map(({id,track})=>({...sample.items[id],track}));
    editions.splice(0,editions.length,readingEdition({...sample,items},true));
    const back=select('#issue-archive');
    back.href='/editorial#sample';
    back.textContent='返回样刊编排';
  } else if (flag && !showcaseMode) {
    try {
      if (flag.content!=='available') throw Error();
      const session=await read('/api/session');
      const daily=await read('/api/daily',session.token);
      editions.unshift(...daily.editions.map(entry=>readingEdition(entry)));
    } catch {
      issueError='本机精选暂时无法读取，仍可浏览样刊。请刷新重试。';
    }
  }
  const latest=editions[0];
  const mixed=Boolean(latest?.local);
  for (const entry of editions) entry.key??=entry.date;
  issueKey=requested??latest?.key;
  edition=editions.find(entry=>entry.key===issueKey);
  editions.sort((left,right)=>right.date.localeCompare(left.date));
  const label=entry=>entry.sample?'样刊预览 · ':mixed?(entry.local?'本机 · ':'样刊 · '):'';
  const dates=select('#issue-dates');
  const choices=[...new Set([latest,...editions])].slice(0,3);
  if (edition&&!choices.includes(edition)) choices[2]=edition;
  for (const entry of choices) {
    const anchor=link(label(entry)+dateLabel(entry.date),issueUrl(entry.key));
    if (entry===edition) anchor.setAttribute('aria-current','date');
    dates.append(anchor);
  }
  if (issueKey==='archive') select('#issue-archive').setAttribute('aria-current','page');
  if (issueKey!=='all') {
    const title=edition?label(edition)+edition.date+' · 每日精选':issueKey==='archive'?'往期目录':'未找到这期精选';
    document.title=title+' · RainDesign';
    select('h1').textContent=title;
  }
  window.addEventListener('pageshow',event=>{if (event.persisted) location.reload();});
}

const readingGuides = {
  ...copyStudies,
  ...visualStudies,
  garden: {
    test:'点「立即报名」模拟名额被抢走。先确认页面没有替你排队，再点「加入候补」，检查提示有没有承诺座位。',
    source:'Eventbrite',url:'https://www.eventbrite.com/features/waitlist/',
    insight:'候补名单和实际领票分开处理。收到名额通知后，候补者还要在规定时间内领取。'
  },
  'example-landing': {
    test:'在「探索路线」里同时选「5 公里内」和「进阶」。只取消距离限制，应该能看到「山脊穿越」。',
    source:'IBM Carbon',url:'https://www.carbondesignsystem.com/building-blocks/core/patterns/empty-states',
    insight:'筛选结果为空时，要说明原因，给出调整搜索词或筛选条件的途径。'
  },
  dashboard: {
    test:'开启「只看预警」，总览应保持 7.53%。展开「品牌视觉实战」，核对 40 笔退款除以 320 笔订单是否为 12.5%。',
    source:'Linear',url:'https://linear.app/docs/dashboards',
    insight:'看板既有全局筛选，也能单独过滤一张图。先决定筛选影响哪些指标，再安排控件位置。'
  },
  'example-pricing': {
    test:'保持年付，把团队版从 3 席加到 4 席。总额应从 1,404 元变成 1,872 元，每人月均价仍是 39 元。',
    source:'Stripe',url:'https://docs.stripe.com/billing/subscriptions/quantities',
    insight:'按席位线性计费时，数量乘以单价就是对应周期的金额。这里的人民币价格取自站内练习。'
  },
  enroll: {
    test:'点开演示，连续做两次选择。第一次只会看到名额已满，第二次才会出现「候补中」。',
    source:'GOV.UK',url:'https://design-system.service.gov.uk/components/button/',
    insight:'按钮文字应描述它实际执行的动作。确认报名和加入候补会产生不同结果。'
  },
  'example-mobile': {
    test:'在「首次使用」和「再次打开」间切换。第二个入口从冰美式变为最近制作的榛果卡布奇诺，第一张推荐卡留在原位。'
  },
  'motion-5': {
    test:'慢放到拖动项越过目标行中线的那一帧。再想一想，手指无法精确拖动时，怎样用点按把这行上移？',
    source:'W3C',url:'https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html',
    insight:'网页中的拖动操作通常还应提供无需拖动的单指针替代方式，例如上移和下移按钮。'
  },
  'motion-1': {
    test:'逐帧跟踪紫色卡片，记录它在网格和列表中的顺序。再检查切换控件何时显示选中状态。',
    source:'Linear',url:'https://linear.app/docs/board-layout',
    insight:'Linear 可以在看板和列表之间切换。下方练习关注切换时如何保留视觉线索。'
  },
  judgment: {
    test:'分别找出 A、B 两版的展览类型和入口位置。设想自己已经到了场馆，哪版能让你更快找到东门 2 号厅？',
    source:'W3C',url:'https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html',
    insight:'放大关键信息后，还要检查文字与底色的亮度对比。字号和对比度是两项不同的检查。'
  },
  'number-flow': {test:'切换月付和年付，看看 49 变成 39 时哪个数字没动。再快速来回切换，核对最终价格与选中周期。'},
  'radix-colors': {test:'在原文中找出第 2、7、12 级对应的常见用途。把它们分别放到卡片底色、边框和标题上，再检查可读性。'},
  'motion-0': {test:'暂停后看「正在聆听」这行字。即使没有波形动画，用户能否判断当前状态？这里不使用麦克风。'},
  'motion-6': {test:'慢放时盯住第一行的第一个字，观察下一段出现时它有没有移动。'},
  easings: {test:'在原站对照 easeInQuad 和 easeOutQuad。只比较前半程，看看哪个移动得更远。'},
  'motion-3': {test:'把画面停在翻页中途，观察前一张图何时让出中心位置，下一张图何时开始放大。'},
  'motion-4': {test:'比较下载开始与完成两帧，检查文字变短后，按钮两侧边缘是否仍然对齐。'},
  'motion-2': {test:'停在收起状态，只看露出的边缘，试着推断堆叠里还有几张卡片。'},
  lucide: {test:'在原站比较默认和固定线宽的图标。把尺寸从 24 放大到 48，观察图标内部的空隙。'},
  'motion-7': {test:'暂停在两端，遮住太阳和月亮，检查滑块的位置是否足以区分开关状态。'},
  realtime: {test:'保持同一套文字和布局，只更换主色。先看标题，再看主按钮，检查两者是否争抢注意力。'},
  'motion-8': {test:'逐帧找到一处低谷，检查播放进度越过时波形轮廓是否保持不变。这是无声演示。'},
  'switch-pattern': {test:'打开原站的开关示例，用 Tab 聚焦开关，再按空格。核对状态是否变化、名称是否保持一致。'}
};

function dailyReferences() {
  return [
    ['number-flow','NumberFlow','数字变化时，怎样让人看清差价？','交互动效','https://number-flow.barvian.me/',
      'kubai-easing-curves','试算团队订阅费','/ai#example-pricing-practice',
      '为[产品名称]的价格做数字过渡。固定货币符号与计费单位，只滚动变化的数字。连续切换三次计费周期，检查最后的价格。减少动态效果时直接显示新值。'],
    ['radix-colors','Radix Colors','一套色阶怎样分给背景、按钮和文字？','界面设计','https://www.radix-ui.com/colors/docs/palette-composition/understanding-the-scale',
      'theme-factory','试换看板配色','/ai#dashboard',
      '用一个主色为[产品名称]做两套配色。分别标出页面背景、分隔线、按钮、正文用色。核对文字对比度，预警同时显示文字和颜色。'],
    ['easings','Easings','同一段位移，为什么手感不同？','交互动效','https://easings.net/',
      'kubai-easing-curves','逐帧看相册翻页','/motion#3',
      '让[组件名称]滑出时先快后慢，收起时先慢后快。保持距离和时长相同，比较两种曲线。提供减少动态效果的替代方案。'],
    ['lucide','Lucide','图标放大，线条也要跟着变粗吗？','界面设计','https://lucide.dev/guide/react/basics/stroke-width',
      'kubai-icons','试做手机首页','/ai#example-mobile-practice',
      '为[产品名称]并排展示 16、24、32 像素的同一枚图标。对照按比例放大和保持 2 像素线宽，检查小尺寸下的空隙。'],
    ['realtime','Realtime Colors','把色板放进页面再选主色','品牌视觉','https://www.realtimecolors.com/',
      'theme-factory','试换报名页配色','/ai#garden-practice',
      '给[课程名称]做两版配色，保持插图大小、文案和布局不变。对比标题可读性、主按钮辨识度和满员状态的区分度。'],
    ['switch-pattern','W3C APG','开关切换时，标签要不要变？','界面设计','https://www.w3.org/WAI/ARIA/apg/patterns/switch/',
      'kubai-choice-controls','对照昼夜切换','/motion#7',
      '给[设置名称]做一个可键盘操作的开关，保持可访问名称不变。按空格键切换时同步更新状态和滑块位置，并保留焦点。']
  ].map(([id,source,title,topic,url,skill,task,href,prompt])=>({
    id,source,title,topic,url,skill,prompt,type:'外部参考',links:[[task,href]],
    keywords:[source,url,skill].join(' ')
  }));
}

function referenceArt(id) {
  const ink='#142639';
  const centered=(text,top,size,color=ink)=>`<text x="200" y="${top}" text-anchor="middle" font-size="${size}" font-weight="600" fill="${color}">${text}</text>`;
  switch (id) {
    case 'number-flow':
      return background('#202a31')+repeat(22,index=>line('M'+index*20+' 0v244','#ffffff08',1))+
        centered('月付    /    年付',54,12,'#bfd0cd')+
        label(115,153,'¥',30,'#e1efee')+box(148,69,53,111,10,'#caff76')+
        '<g class="price-tens">'+label(153,154,'3',76,ink,550)+'</g>'+label(207,154,'9',76,'white',550)+label(264,153,'/ 月',18,'#d2e6df')+
        centered('NumberFlow',214,15,'#d2e6df');
    case 'radix-colors':
      return background('#f1eee8')+label(25,48,'Radix Colors',23,ink,600)+
        ['#f26935','#eb3c71','#a047ea','#4768f7','#128e70','#457315'].map((color,row)=>
          repeat(12,index=>box(24+index*29.5,68+row*25,27,22,4,'white')+
            `<g opacity="${(index+1)/12}">${box(24+index*29.5,68+row*25,27,22,4,color)}</g>`)).join('');
    case 'easings':
      return background('#f3d751')+repeat(2,index=>{
        const start=42+index*170;
        return line('M'+start+' 44v135h135',ink,1)+line('M'+start+' 179'+(index?'c90 0 112 -56 135 -135':'c28 -98 54 -135 135 -135'),ink,4)+
          circle(start+135,44,6,ink)+label(start,205,index?'Ease in':'Ease out',16,ink);
      });
    case 'lucide':
      return background('#ffe3de')+repeat(3,index=>
        `<g transform="translate(${83+117*index} 115) scale(3)" stroke="#972825" stroke-width="${1+index}" fill="none" stroke-linejoin="round"><path d="M0 -12 11 -5 8 9 -8 9 -11 -5Z M0 -12V0L8 9M0 0 -8 9"/><circle r="3" fill="#ffe3de"/></g>`+
        label(69+117*index,196,(index+1)+' px',14,'#972825'));
    case 'realtime':
      return background('#b5b7f7')+box(36,30,328,184,11,'#fff8e6')+label(55,97,'Fresh',42,ink,700)+label(55,137,'starts.',42,ink,700)+
        box(56,161,85,25,13,ink)+label(76,178,'Explore',12,'white')+
        repeat(12,index=>`<ellipse cx="278" cy="122" rx="32" ry="70" transform="rotate(${15*index} 278 122)" fill="none" stroke="#5845ce" stroke-width="2"/>`);
    case 'switch-pattern':
      return background('#dfebec')+repeat(2,index=>box(56,52+index*76,288,64,13,'white')+
        label(80,90+index*76,'接收通知',17,ink)+box(256,69+index*76,56,30,15,index?'#187658':'#adb4bc')+
        circle(271+index*26,84+index*76,12,'white'));
  }
}

function originalLink(item) {
  const anchor=link(item.source+' ↗',item.url);
  anchor.target='_blank';
  anchor.rel='noopener noreferrer';
  anchor.setAttribute('aria-label','在新标签页打开原站 · '+item.source);
  return anchor;
}

function furtherReading(guide) {
  return originalLink({source:'延伸阅读 · '+guide.source,url:guide.url});
}

function setupPriceDemo(preview,actions) {
  const digit=preview.querySelector('.price-tens text');
  const price=element('span');
  price.setAttribute('role','status');
  const controls=['月付','年付'].map(name=>element('button',name));
  function choose(period) {
    controls.forEach((control,index)=>control.setAttribute('aria-pressed',String(period===index)));
    const next=period===0?'4':'3';
    price.textContent='每人每月 ¥'+next+'9';
    if (digit.textContent===next) return;
    digit.textContent=next;
    for (const animation of digit.getAnimations()) animation.cancel();
    if (!reduced.matches && !paused) digit.animate([
      {transform:'translateY('+(period?25:-25)+'px)',opacity:0},
      {transform:'translateY(0)',opacity:1}
    ],{duration:280,easing:easeOut});
  }
  controls.forEach((control,index)=>control.onclick=()=>choose(index));
  actions.prepend(...controls,price);
  choose(1);
}

async function read(url, token, signal) {
  const response = await fetch(url,{signal,headers:token ? {'X-RainDesign-Token':token} : {}});
  if (!response.ok) throw Error('无法读取本机资料');
  return response.json();
}

const workshops = [
  {
    id:'enroll', title:'最后一个名额，怎么让用户放心报名？', type:'交互原型', topic:'移动端',
    keywords:'工作坊报名页 活动报名 表单 满员 提交 候补 按钮 交互 设计流程',
    note:'选中场次只表达意愿。提交时如果名额被抢走，要明确告诉用户还没排队，让他自己决定是否加入候补。',
    steps:['把场次、时间和余位放在同一行，选之前就能判断是否合适。','让 AI 分开写报名和候补两次操作，分别说明点击后获得什么。','用连续点击、提交超时、最后一席被抢走三种情况检查原型。'],
    prompt:'为[活动名称]做一个手机报名组件。展示周六上午 10:00 至 11:30 的场次和实时余位。选中不锁座，提交时禁用按钮。提交超时先查询结果，不要直接重报。',
    links:[['试完整报名流程','/practice?case=enroll'],['下载 SKILL.md','/example-skill.md']],
  },
  {
    id:'garden', title:'一张拼贴海报，怎么变成报名页？', type:'可编辑原型', topic:'品牌视觉',
    keywords:'纸上花园 纸艺拼贴课 海报转报名页 候补 转化 活动报名页 课程封面 插画 视觉设计 工作坊',
    note:'保留花朵、纸色和深绿标题，把海报里的大面积插画压缩到页顶，让场次和报名按钮在一屏内出现。',
    steps:['先用 Recraft 生成无字纸花素材，保留剪纸边缘和折痕。','在 Figma 里排标题和时间，把插画与按钮分开。','请 AI 将静态稿改成移动原型，再检查满员状态。'],
    prompt:'把[课程名称]的海报改成 360 像素宽的移动报名页。保留奶油纸底、深绿粗标题和橙色拼贴花朵，插画只占上方三分之一。下方依次放课程名称、时长、开课时间、余位和按钮。满员时将操作改为加入候补，并说明候补暂不占座。请输出可以点的 HTML 原型。',
    links:[['逐步对比两稿','/practice?case=visual'],['用 AI 画课程封面','/learn?lesson=11']],
  },
];

const states = [
  ['余 1 位','选中不占位，名额以提交结果为准。','确认报名','默认显示余 1 位。请模拟确认时最后一个名额刚被抢走，切换为已满。'],
  ['已满','刚刚满员，你还没有加入候补。','加入候补','显示刚刚满员，说明尚未加入候补。只有用户主动点击加入候补才排队。'],
  ['候补中','你已加入候补，暂时没有座位。','重新演示','突出候补中，明确尚无座位。提供查看候补记录的入口，不显示报名成功。'],
];

const breakdowns = {
  '花艺礼品卡首页':['大标题和花朵重叠时，怎样保持可读？','先让 AI 单独画透明背景的花材。','把文字放在中间层，只让两三枝花压住笔画边缘。','在手机宽度下检查标题和购买入口是否完整。'],
  '数据后台':['数据后台里，怎样从趋势找到异常订单？','先请 AI 列出运营最需要追查的指标。','在 Figma 中把日期筛选和趋势图排在一起。','用相同时间范围打开明细，核对筛选条件有没有丢失。'],
  '天空渐变计时器':['渐变背景上的倒计时，如何一眼读清？','先确定数字大小，再让 AI 调整背景明暗。','使用等宽数字，切换到 11:11 和 00:00 比较宽度。','在最亮背景上测试暂停和结束操作。'],
  '断桥插画 404 页':['让断桥插画讲清楚 404','先用断桥缺口表达路径中断。','让 AI 在天空留白处叠加可读的错误说明。','保留明确的返回入口，窄屏时保证按钮不会被裁掉。'],
  '个人作品集':['作品集首屏怎么选图？','让 AI 先归纳每个项目里你负责的部分。','挑两件能体现不同能力的作品，统一图片基线。','收窄到手机宽度，先读到名字和代表作。'],
  '浅色订单管理台':['怎样把待处理订单放在第一屏？','请 AI 先整理异常类型与可执行操作。','把异常状态做成筛选入口，行尾保留主要动作。','筛选后打开详情，再返回列表检查原位置。'],
};

function promptRecord(item) {
  const {title,resource,image,example,custom} = item;
  const terms = [title,...resource.tags].join(' ');
  const category = /动效|滚动|显影|拖动/.test(terms)?'交互动效':
    /手机|移动端|App|计时器|语音助手/.test(terms)?'移动端':
    /品牌|插画|海报|礼品|视觉设计|拼贴/.test(terms)?'品牌视觉':'界面设计';
  const note = resource.provenance.kind==='curated_prompt' && custom===resource.provenance.cover_id
    ? (resource.provenance.image_type==='frame'?'视频截图':'参考图')+' · 整理版提示词'
    : example && !custom?'RainDesign 首屏示例':'本地配图';
  const breakdown = Object.hasOwn(breakdowns,title) ? breakdowns[title] : null;
  const href = '/prompts?'+new URLSearchParams({id:resource.id,...(tag?{tag}:{})});
  return {id:resource.id,title:!promptMode && breakdown?breakdown[0]:title,original:title,topic:category,
    type:breakdown && !promptMode?'设计拆解':'提示词',image,keywords:terms,prompt:resource.description,
    note,steps:breakdown?.slice(1),href,links:[['查看效果大图与原文',href],['学写提示词','/learn?path=prompt']]};
}

function motionRecord(example,index) {
  return {id:'motion-'+index,title:example.title,type:'动效演示',topic:'交互动效',example,
    note:example.note,keywords:example.category+' 动画 motion',
    prompt:'为[产品名称]实现「'+example.title+'」的交互原型。'+example.note+'\n\n先写出触发条件和结束状态，再用 HTML、CSS 和 JavaScript 实现。提供重播和暂停，减少动态效果时直接展示稳定状态。示意数据留在本机。',
    links:[['逐帧查看动效','/motion#'+index],['做出能点的原型','/learn?lesson=12']]};
}

function referenceRecord(item) {
  const {title,labels,image_key:key} = item;
  const note = labels.note || '';
  return {...referencePrompts(item),id:'ref-'+item.id,title,type:'设计参考',image:'/covers/'+encodeURIComponent(item.id),
    keywords:[...Object.values(labels),...item.resources.map(row=>row.title)].join(' '),
    note:note?(item.status==='confirmed'?'设计观察 · ':'参考观察（待核对） · ')+note:'对照参考图，提取适合自己项目的设计方法。',
    links:[['打开参考与标注','/gallery?image='+encodeURIComponent(key)],['学看参考图','/learn?lesson=7']]};
}

function illustration(item,cover=false) {
  const art=element('div',null,'art');
  if (item.visual) {
    art.classList.add('reference-art','visual-study');
    art.innerHTML=studyPrint(item,0);
  } else if (item.copyStudy) {
    art.classList.add('reference-art','copy-art');
    art.innerHTML='<svg aria-hidden="true" viewBox="0 0 400 244">'+copyStudyArt(item.id)+'</svg>';
  } else if (item.source && item.url) {
    art.classList.add('reference-art');
    art.innerHTML='<svg aria-hidden="true" viewBox="0 0 400 244">'+referenceArt(item.id)+'</svg>';
  } else if (item.judgment) {
    art.classList.add('tide-cover');
    art.innerHTML=tidePrint(0,'A')+tidePrint(0,'B');
  } else if (item.id==='dashboard') {
    art.classList.add('board-cover');
    art.inert=true;
    drawBoard(art,boardExamples[0],true);
  } else if (item.image) {
    const image=new Image();
    image.alt=item.original || item.title;
    image.loading='lazy';
    image.src=item.image;
    image.onerror=()=>art.replaceChildren('图片暂时不可用');
    art.append(image);
  } else if (item.example) {
    art.classList.add('stage');
    art.innerHTML='<svg aria-hidden="true" viewBox="0 0 400 276">'+item.example.art+'</svg>';
  } else if (item.id==='garden') {
    art.classList.add('garden');
    if (cover) art.classList.add('sequence');
    art.innerHTML=(cover?[0,4,5]:[0,5]).map(step=>gardenArt(step,true)).join('');
  } else {
    art.classList.add('signup');
    art.innerHTML='<div class="ticket"><div class="ticket-top"><small>Design Studio　 /　 Workshop</small><b>界面动效工作坊</b></div><div class="slot">周六　10:00 – 11:30<strong>余 1 位</strong></div><p aria-live="polite"></p><span class="confirm">确认报名</span></div>';
  }
  return art;
}

function syncMotion() {
  for (const [node,tracks] of animations) {
    const visible=story.open?story.contains(node):node.matches('.visible');
    for (const track of tracks) {
      if (visible && !paused && !document.hidden) track.play();
      else track.pause();
    }
  }
  select('#motion').textContent=paused?'播放动效':'暂停动效';
  select('#motion').dataset.paused=String(paused);
  const control=select('#actions button[data-play]');
  if (control) control.textContent=paused?'播放动效':'暂停动效';
}

const inView=new IntersectionObserver(entries=>{
  for (const entry of entries) entry.target.classList.toggle('visible',entry.isIntersecting);
  syncMotion();
});

function openStep(event) {
  if (event.metaKey||event.ctrlKey||event.shiftKey||event.altKey) return;
  event.preventDefault();
  history.pushState({detail:true},'',event.currentTarget.href);
  route();
}

function isLead(item) {
  return edition && edition.key===item.issue && item.id===edition.items[0][0] &&
    !search.value.trim() && !localScope.checked && topic==='全部';
}

function readingButton(anchor,variant) {
  anchor.dataset.boardui='button';
  anchor.dataset.variant=variant;
  return anchor;
}

function addLocalCard(item) {
  const {article,study,track}=item;
  const lead=isLead(item);
  const card=element('article',null,'design-entry local-card');
  if (lead) card.classList.add('lead');
  const copy=element('div',null,'local-copy');
  const byline=element('div',null,'pick-byline');
  byline.append(element('span',[article.purpose,item.topic,...(article.url?article.sources:[])].filter(Boolean).join(' · ')));
  if (!edition || search.value.trim() || localScope.checked) {
    byline.append(link((article.url?'本机 ':'样刊 ')+item.date,issueUrl(item.issue)));
  }
  const title=element('h3');
  title.dir='auto';
  title.append(article.url?originalLink({source:article.title,url:article.url}):article.title);
  const note=element('p',article.note,'pick-note');
  note.dir='auto';
  copy.append(byline,title,note);
  if (!track) {
    card.classList.add('reference-only');
    card.append(copy);
    feed.append(card);
    return;
  }
  const tile=link('',track.detail.slice(1));
  tile.className='tile';
  tile.setAttribute('aria-label','查看站内拆解 · '+track.title);
  tile.setAttribute('aria-haspopup','dialog');
  tile.onclick=openStep;
  const art=illustration(study);
  tile.append(art);
  if (article.url) tile.append(element('span','站内练习示意','study-label'));
  const detail=link('拆解 · '+track.title,tile.getAttribute('href'));
  detail.setAttribute('aria-haspopup','dialog');
  detail.onclick=openStep;
  detail.className='study-detail';
  copy.append(detail);
  if (lead) copy.append(element('p',article.purpose==='设计拆解'?track.observation:track.task+' '+track.outcome,'pick-note'));
  const actions=element('div',null,'pick-links');
  const practice=link(study.example?'逐帧练习 →':'动手试做 →',track.practice);
  if (lead) readingButton(practice,'primary');
  actions.append(practice);
  if (track.resource) actions.append(link(study.example?'原型课':'复用模板',track.resource));
  const skill=designGuide.skills.find(entry=>entry.name===track.skill);
  if (skill) actions.append(link('Skill · '+skill.title,skill.href));
  if (track.result) actions.append(link('示例成果',track.result));
  if (!lead) {
    const guide=element('p',article.purpose==='设计拆解'?track.observation:track.task+' '+track.outcome,'pick-note');
    const more=element('div',null,'pick-details');
    more.id='pick-'+item.id;
    more.append(guide,actions);
    byline.append(readingToggle(more,article.title));
    copy.append(more);
  } else copy.append(actions);
  card.append(tile,copy);
  feed.append(card);
  if (study.example) {
    item.tile=tile;
    animations.set(art,animateExample(study.example,art));
    inView.observe(art);
  }
}

function readingToggle(notes,title,expanded=false) {
  const toggle=readingButton(element('button'),'ghost');
  toggle.type='button';
  toggle.id='toggle-'+notes.id.slice(5);
  toggle.setAttribute('aria-controls',notes.id);
  function show(open) {
    notes.hidden=!open;
    toggle.textContent=open?'收起':'练习要点';
    toggle.setAttribute('aria-label',toggle.textContent+' · '+title);
    toggle.setAttribute('aria-expanded',String(open));
  }
  show(expanded);
  toggle.onclick=()=>show(notes.hidden);
  return toggle;
}

function featureStory(item,entry,tile,byline,notes) {
  entry.classList.add('lead','cover-story');
  const copy=element('div',null,'local-copy');
  const heading=element('h3',item.question||item.cardTitle);
  const actions=element('div',null,'reading-actions');
  const detail=readingButton(link('看设计拆解',tile.getAttribute('href')),'primary');
  detail.setAttribute('aria-haspopup','dialog');
  detail.onclick=tile.onclick;
  const practice=byline.querySelector('a:not([target])');
  if (practice && item.id==='garden') {
    practice.textContent='试做报名页';
    practice.setAttribute('aria-label','试做报名页 · '+item.cardTitle);
  }
  actions.append(detail);
  if (practice) actions.append(readingButton(practice,'secondary'));
  const guide=readingGuides[item.id];
  if (guide?.url) actions.append(furtherReading(guide));
  byline.firstChild.textContent=item.copyStudy?'本期主推 · 站内模拟':'本期主推 · '+item.topic;
  tile.querySelector('.caption').classList.add('sr');
  tile.setAttribute('aria-label','看设计拆解 · '+item.cardTitle);
  copy.append(byline,heading,element('p',item.pick,'pick-observation'),actions,notes);
  entry.append(copy);
}

function addTiles(items) {
  for (const item of items) {
    if (item.article) {
      addLocalCard(item);
      continue;
    }
    const exercise=aiMode&&!search.value.trim()?demonstrations.get(item.id):null;
    const anchor=homeMode&&item===boardCase?'dashboard-design':item.id+(aiMode&&(item.points||item.id==='garden'||item.id==='review-copy')?'-practice':'');
    const tile=link('',promptMode?item.href:'#'+encodeURIComponent(anchor));
    tile.className='tile';
    const lead=isLead(item);
    const art=illustration(item,lead);
    const caption=element('div',null,'caption');
    caption.append(element('strong',exercise?.[0]||item.cardTitle||item.title));
    if (!item.issue) caption.append(element('small',exercise?.[1]||item.type));
    if (exercise && item.id==='garden') tile.id='try-garden';
    tile.append(art,caption);
    if (!promptMode) {
      tile.setAttribute('aria-haspopup','dialog');
      tile.onclick=event=>{
        if (event.metaKey||event.ctrlKey||event.shiftKey||event.altKey) return;
        event.preventDefault();
        history.pushState({detail:true},'',tile.href);
        openStory(item,tile);
      };
    }
    const canPractice=homeMode && (item===boardCase||item===workshops[1]||item.points||item.id==='review-copy');
    const entry=element('article',null,'design-entry');
    entry.append(tile);
    const byline=element('div',null,'pick-byline');
    if (item.issue || canPractice) {
      byline.append(element('span',item.topic));
      if (item.copyStudy && !lead) {
        byline.firstChild.textContent='站内示意';
        byline.append(originalLink(readingGuides[item.id]));
      } else if (item.source) {
        byline.firstChild.textContent=item.visual?item.type+' · 示意':item.id==='number-flow'?'交互演示':'示意图';
        byline.append(originalLink(item));
      }
      else if (item.example) byline.append(link('逐帧查看','/motion#'+item.id.slice(7)));
      else if (item.id==='enroll') byline.append(link('练习报名流程','/practice?case=enroll'));
      else if (item.id==='judgment') byline.append(link('练习改稿','/practice?case=revision&step=4'));
      entry.append(byline);
    }
    if (canPractice) {
      const practice=link(item.id==='review-copy'?'试审两处改动':'动手试做',item===boardCase?'#dashboard':'#'+item.id+'-practice');
      practice.setAttribute('aria-label',practice.textContent+' · '+item.title);
      practice.setAttribute('aria-haspopup','dialog');
      practice.className='quick-practice';
      practice.onclick=openStep;
      byline.append(practice);
    }
    if (item.issue) {
      const footer=element('div',null,'pick-links');
      const skill=designGuide.skills.find(skill=>skill.name===(item.skill||githubByExample.get(item.id)));
      if (skill) footer.append(link('Skill · '+skill.title,skill.href));
      if (item.id==='garden'||item.id==='dashboard') {
        const resources=link('复用模板','#'+item.id+'-resources');
        resources.setAttribute('aria-haspopup','dialog');
        resources.onclick=openStep;
        footer.append(resources);
      }
      if (!edition||search.value.trim()||localScope.checked) footer.append(link(dateLabel(item.issue),issueUrl(item.issue)));
      const guide=readingGuides[item.id];
      const notes=element('div',null,'pick-details');
      notes.id='pick-'+item.id;
      notes.append(element('p',guide?.test||item.pick,'pick-note'));
      if (guide?.url) {
        const context=element('p',null,'reading-context');
        context.append(lead||item.copyStudy||item.visual?guide.source:furtherReading(guide),document.createTextNode('　'+guide.insight));
        notes.append(context);
      }
      if (item.source||item.copyStudy) footer.prepend(link(...item.links[0]));
      if (footer.childElementCount) notes.append(footer);
      tile.id='tile-'+item.id;
      const query=normalized(search.value);
      const expand=query && query.split(/\s+/).some(term=>term.length>1 && guideText(item).includes(term));
      byline.append(readingToggle(notes,item.cardTitle,Boolean(expand)));
      if (lead) featureStory(item,entry,tile,byline,notes);
      else {
        byline.before(element('p',item.pick,'pick-observation'));
        entry.append(notes);
      }
    }
    feed.append(canPractice||item.issue?entry:tile);
    if (item.example) {
      animations.set(art,animateExample(item.example,art));
      inView.observe(art);
    }
    item.tile=tile;
  }
  if (homeMode) feed.dispatchEvent(new Event('rd:entries'));
}

function displayPrompt(value,retain=false) {
  const fields=select('#variables');
  const previous=retain?new Map([...fields.querySelectorAll('input')].map(input=>[input.name,input.value])):new Map();
  fields.replaceChildren();
  const tokens=[...new Set(value.match(/\[[^\]\n]{1,80}\]/g)||[])];
  const inputs=new Map();
  const render=()=>{
    const heading=select('#preview .ticket-top b');
    if (heading) heading.textContent=inputs.get('[活动名称]')?.value.trim()||'界面动效工作坊';
    const courseTitle=current.id==='garden' && select('#preview .garden text[data-course]');
    if (courseTitle) {
      const name=inputs.get('[课程名称]')?.value.trim()||'纸艺拼贴课';
      courseTitle.textContent=name;
      courseTitle.setAttribute('font-size',Math.min(Number(courseTitle.dataset.course),300/Array.from(name).length));
      courseTitle.closest('.garden').setAttribute('aria-label',name+' · '+courseTitle.dataset.phase);
    }
    select('#text').textContent=value.replace(/\[[^\]\n]{1,80}\]/g,token=>inputs.get(token)?.value.trim()||token);
    select('#copy').textContent='复制提示词';
  };
  for (const token of tokens) {
    const label=element('label',token.slice(1,-1));
    const input=element('input');
    input.name=token;
    if (current.id==='garden') input.maxLength=select('#garden-fields [name=title]').maxLength;
    input.value=previous.get(token)||'';
    input.placeholder='替换为你的内容';
    input.autocomplete='off';
    input.oninput=render;
    label.append(input);
    fields.append(label);
    inputs.set(token,input);
  }
  render();
}

function setupSignup() {
  const art=select('#preview .signup');
  const action=element('button');
  art.querySelector('.confirm').replaceWith(action);
  action.className='confirm';
  const caption=element('span','模拟报名，不会提交数据');
  select('#actions').append(caption);
  let index=0;
  function render() {
    const [label,message,button,instruction]=states[index];
    art.querySelector('.slot strong').textContent=label;
    art.querySelector('p').textContent=message;
    action.textContent=button;
    displayPrompt(current.prompt+'\n\n'+instruction,true);
  }
  action.onclick=()=>{index=(index+1)%states.length;render();};
  render();
}

function setupGardenReference() {
  const art=select('#preview .garden');
  const actions=select('#actions');
  const phases=[
    ['课程海报',0,'先让人看懂这是一堂什么课。放大课程名，品牌缩成一行，时间放到画面底部。',
      '为[课程名称]做一张 3:4 的竖版海报。以奶油色纸张为背景，中央是一朵由橙红色纸片折成的花，叶片深绿。左上小字放品牌，大字放课程名。底部用细线隔出周六 14:00、90 分钟和查看场次入口。'],
    ['报名页',4,current.note,current.prompt.replace('满员时将操作改为加入候补，并说明候补暂不占座。','显示余 1 位和立即报名按钮，提醒用户确认后才保留座位。')],
    ['满员后',5,'页面结构保持不变。把「余 1 位」换成「本场已满」，同时改掉按钮和说明，避免让人误以为已经报名成功。',current.prompt],
  ];
  art.classList.add('single');
  function showPhase(index) {
    const [name,step,note,prompt]=phases[index];
    art.innerHTML=gardenArt(step,true);
    const title=Array.from(art.querySelectorAll('text')).find(node=>node.textContent==='纸艺拼贴课');
    if (title) {
      title.dataset.course=title.getAttribute('font-size');
      title.dataset.phase=name;
    }
    art.setAttribute('role','img');
    select('#garden-note').textContent=note;
    for (const button of actions.children) button.setAttribute('aria-pressed',String(button.textContent===name));
    displayPrompt(prompt,true);
  }
  for (const [index,[name]] of phases.entries()) {
    const button=element('button',name);
    button.onclick=()=>showPhase(index);
    actions.append(button);
  }
  showPhase(1);
}

function openStory(item,tile) {
  current=item;
  const preview=select('#preview');
  const actions=select('#actions');
  const method=select('#method');
  const links=select('#links');
  select('#story-title').textContent=item.title;
  select('#story-type').textContent=item.topic+'　/　'+item.type;
  const isBoard=item.id==='dashboard';
  const isGarden=item.id==='garden';
  select('#board-steps').hidden=!isBoard&&!isGarden;
  select('#board-steps').setAttribute('aria-label',isGarden?'报名页设计流程':'看板设计流程');
  const hasPractice=item.points||item.id==='review-copy';
  select('#study-views').hidden=!hasPractice;
  select('#story-type').hidden=isBoard||isGarden||Boolean(hasPractice);
  select('#garden-editor').hidden=!isGarden;
  actions.hidden=false;
  select('#links').hidden=false;
  select('#workbench').hidden=!isBoard;
  select('.prompt').hidden=isBoard;
  select('#method').hidden=isBoard||isGarden;
  method.replaceChildren(element('p',item.note));
  actions.replaceChildren();
  links.replaceChildren();
  if (item.steps) {
    const list=element('ol');
    for (const step of item.steps) list.append(element('li',step));
    method.append(list);
  }
  const skill=materials.find(entry=>entry.code===skillByExample.get(item.id) && entry.type==='Skill');
  const githubSkill=designGuide.skills.find(entry=>entry.name===(item.skill||githubByExample.get(item.id)));
  if (githubSkill) {
    const reference=link('GitHub Skill · '+githubSkill.category,githubSkill.href);
    reference.title=githubSkill.title;
    reference.setAttribute('aria-label',reference.textContent+' · '+githubSkill.title);
    links.append(reference);
  }
  if (skill) links.append(link('站内练习 · '+skill.title,skill.href));
  for (const entry of item.links) links.append(link(...entry));
  if (item.issue && !item.copyStudy && !item.visual && readingGuides[item.id]?.url) links.append(furtherReading(readingGuides[item.id]));
  if (item.id==='ref-shadcn-dashboard' || item.original==='数据后台') {
    const tryBoard=link('试做可交互看板 →','#dashboard');
    tryBoard.className='try-board';
    tryBoard.onclick=()=>{
      const fields=select('#variables').querySelectorAll('input');
      boardRequest={title:fields[0]?.value.trim(),task:fields[1]?.value.trim()};
    };
    links.prepend(tryBoard);
  }
  const intent=select('#intent');
  intent.replaceChildren();
  intent.hidden=!item.prototype;
  if (item.prototype) {
    for (const [label,value] of [['拆解参考图',item.prompt],['生成页面原型',item.prototype]]) {
      const option=element('button',label);
      option.setAttribute('aria-pressed',String(value===item.prompt));
      option.onclick=()=>{
        for (const choice of intent.children) choice.setAttribute('aria-pressed',String(choice===option));
        displayPrompt(value,true);
      };
      intent.append(option);
    }
  }
  if (!isBoard) displayPrompt(item.prompt);
  if (item.judgment) {
    const start=Number(new URLSearchParams(location.search).get('round'))-1;
    setupJudgment(item.judgment,preview,method,value=>{
      select('#text').textContent=value;
      select('#copy').textContent='复制提示词';
    },start);
  } else if (isBoard) {
    setupBoard(preview,actions,boardRequest);
    boardRequest=null;
  } else if (item.example) {
    const art=tile.querySelector('.stage');
    preview.replaceChildren(art);
    const play=element('button');
    play.dataset.play='true';
    play.onclick=togglePlay;
    actions.append(play);
  } else {
    preview.replaceChildren(illustration(item));
    if (item.visual) {
      actions.append(originalLink(item),element('span','RainDesign 原创练习图 · 模拟数据'));
      setupVisualStudy(item,preview);
    } else if (item.copyStudy) {
      actions.append(originalLink(readingGuides[item.id]),element('span','RainDesign 原创示意'));
      if (item.id==='review-copy') setupCopyStudy(preview);
    } else if (item.source && item.url) {
      actions.append(originalLink(item));
      if (item.id==='number-flow') setupPriceDemo(preview,actions);
      method.prepend(element('small',item.id==='number-flow'?'本地模拟定价，未调用 NumberFlow。':'RainDesign 绘制的示意图，实际效果见原站。'));
    }
    if (item.id==='enroll') setupSignup();
    if (isGarden) setupGarden(item);
    if (item.image) {
      const large=link('打开大图',item.image);
      large.target='_blank';
      large.rel='noopener';
      actions.append(large);
      const save=element('a','保存参考图');
      setupReferenceDownload(save,item.image,item.title);
      actions.append(save);
      if (item.points) setupPageStudy(item,preview,method,actions);
    }
  }
  story.showModal();
  story.scrollTop=0;
  syncMotion();
}

function dismiss() {
  if (current?.example) current.tile.prepend(select('#preview .stage'));
  current=null;
  story.close();
  syncMotion();
}

function exitStory() {
  dismiss();
  if (history.state?.detail) history.back();
  else if (handbookOrigin) returnToHandbook();
  else history.replaceState(null,'',location.pathname+location.search);
}

select('#close').onclick=exitStory;
story.oncancel=event=>{event.preventDefault();exitStory();};
story.onclick=event=>{
  if (event.target!==story) return;
  const bounds=story.getBoundingClientRect();
  if (event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom) exitStory();
};
select('#copy').onclick=async()=>{
  const source=select('#text');
  const value=source.textContent;
  try {
    await navigator.clipboard.writeText(value);
    if (source.textContent!==value) return;
    select('#copy').textContent='已复制';
  } catch {
    window.getSelection().selectAllChildren(source);
    select('#copy').textContent='已选中，请手动复制';
  }
  clearTimeout(copyTimer);
  copyTimer=setTimeout(()=>select('#copy').textContent='复制提示词',2000);
};

function togglePlay() {
  paused=!paused;
  syncMotion();
}
select('#motion').onclick=togglePlay;
reduced.onchange=()=>{paused=reduced.matches;syncMotion();};
document.addEventListener('visibilitychange',syncMotion);

const matches=select('#matches');
const feedback=select('#feedback');
const categories=['全部','界面设计','移动端','品牌视觉','交互动效','设计工程','体验研究'];
function normalized(text) {
  return text.toLowerCase().trim().replace(/^(请)?(帮我|我想|我要)?(设计|做|制作|生成)(一[个张份]|个)/,'').replace(/登录注册页?/g,'登录注册').replace(/报名页面?/g,'报名');
}

function guideText(item) {
  const guide=item.issue && readingGuides[item.id];
  return guide?normalized([guide.test,guide.source,guide.url,guide.insight].join(' ')):'';
}

function ranked(items,query) {
  const terms=normalized(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return items;
  const score=item=>{
    const title=normalized([item.title,item.original,item.cardTitle,item.question].join(' '));
    const content=normalized([item.topic,item.type,item.keywords,item.note,item.prompt,item.pick,item.issue,guideText(item)].join(' '));
    if (!terms.every(term=>title.includes(term)||content.includes(term))) return 0;
    return 1+terms.filter(term=>title.includes(term)).length*3+(item.id==='enroll' && terms.includes('报名')?5:0);
  };
  return items.map(item=>[item,score(item)]).filter(row=>row[1]).sort((left,right)=>right[1]-left[1]).map(row=>row[0]);
}

function resultsSection(title,entries) {
  if (!entries.length) return;
  const section=element('section');
  section.append(element('h2',title));
  let target=section;
  for (const {title,type,href} of entries) {
    if (aiMode && target===section && section.childElementCount===6) {
      target=element('details');
      target.append(element('summary','其余 '+(entries.length-5)+' 条'));
      section.append(target);
    }
    const row=link('',href);
    row.append(element('span',title),element('small',type));
    target.append(row);
  }
  matches.append(section);
}

function status(message) {
  feedback.textContent=message||issueError||(!available?'部分本机资料暂时不可用，请刷新后重试。':'');
  feedback.hidden=!feedback.textContent;
  select('#empty').hidden=Boolean(feed.children.length||matches.children.length||message||!available);
}

async function searchLibrary(query,signal) {
  try {
    const result=await read('/api/resources?'+new URLSearchParams({q:query,limit:24}),null,signal);
    if (signal.aborted) return;
    const shown=new Set(records.map(item=>item.id));
    const entries=result.resources.filter(row=>!shown.has(row.id)).slice(0,6).map(row=>({
      title:row.title,type:row.category,href:'/?collection=library&resource='+encodeURIComponent(row.id)
    }));
    if (result.total>entries.length && result.total) entries.push({
      title:'在我的收藏查看全部 '+result.total+' 条匹配',href:'/?collection=library&q='+encodeURIComponent(query),type:'我的空间'
    });
    resultsSection('本机收藏',entries);
    status();
  } catch {
    if (!signal.aborted) status('收藏检索暂时不可用，其他匹配仍可查看。');
  }
}

function issueDirectory() {
  const listing=select('#issue-list');
  const byId=new Map(records.map(item=>[item.id,item]));
  listing.replaceChildren();
  for (const entry of editions) {
    const item=byId.get(entry.items[0][0]);
    const study=item?.article?item.study:item;
    const row=link('',issueUrl(entry.key));
    const copy=element('div');
    const date=element('time',entry.date);
    date.dateTime=entry.date;
    copy.append(date,element('strong',entry.headline));
    if (entry.summary) copy.append(element('p',entry.summary));
    if (study) {
      const art=illustration(study,!item.article);
      art.setAttribute('aria-hidden','true');
      row.append(art);
    }
    row.append(copy,element('small',(entry.local?'本机精选':'样刊')+' · '+entry.items.length+' 条 →'));
    listing.append(row);
  }
}

function turnPage() {
  const turn=select('#issue-turn');
  turn.replaceChildren();
  turn.hidden=true;
  if (!edition || edition.sample || topic!=='全部' || search.value.trim() || localScope.checked) return;
  const index=editions.indexOf(edition);
  for (const [entry,label] of [[editions[index-1],'较新一期'],[editions[index+1],'较早一期']]) {
    if (!entry) continue;
    const anchor=link('',issueUrl(entry.key));
    anchor.append(element('small',[label,entry.local?'本机精选':'样刊',dateLabel(entry.date)].join(' · ')),
      element('strong',entry.headline+' →'));
    turn.append(anchor);
  }
  turn.hidden=!turn.childElementCount;
}

function issueItems(query) {
  turnPage();
  const all=issueKey==='all'||Boolean(query)||localScope.checked;
  const archive=!all&&!edition;
  select('#issue-picker').hidden=Boolean(query||localScope.checked);
  select('#scope').hidden=showcaseMode||!all;
  select('#topics').hidden=archive;
  select('#issue-meta').hidden=select('#issue-intro').hidden=all;
  select('#issue-list').hidden=!archive;
  if (all) return records;
  const heading=select('#issue-title');
  const meta=select('#issue-meta');
  const summary=select('#issue-summary');
  if (archive) {
    issueDirectory();
    meta.textContent=(editions.some(item=>item.local)?'全部精选':showcaseMode?'精选样刊':'本地样刊')+' · '+editions.length+' 期';
    heading.textContent=issueKey==='archive'?'往期目录':'这一天没有精选';
    summary.textContent=issueKey==='archive'?'':'可以从以下日期选择一期。';
    return [];
  }
  const byId=new Map(records.map(item=>[item.id,item]));
  const items=edition.items.map(([id])=>byId.get(id)).filter(Boolean);
  const count=topic==='全部'?items.length:items.filter(item=>item.topic===topic).length;
  meta.textContent=edition.local?'本机精选 · '+count+' 篇':edition.sample?'未加入首页 · '+count+' 个案例':'样刊 · '+count+' 个案例';
  heading.textContent=topic==='全部'?edition.headline:topic;
  summary.textContent=topic==='全部'?edition.summary:'';
  return items;
}

function render() {
  clearTimeout(searchTimer);
  pending?.abort();
  inView.disconnect();
  for (const tracks of animations.values()) for (const track of tracks) track.cancel();
  animations.clear();
  matches.replaceChildren();
  const picks=select('#insight-picks');
  if (feed.contains(picks)) feed.after(picks);
  feed.replaceChildren();
  const query=search.value.trim();
  const browsing=!query && topic==='全部';
  const pool=homeMode?issueItems(query):records;
  picks.hidden=!(homeMode && browsing && !localScope.checked &&
    edition && !edition.sample && !new URLSearchParams(location.search).has('issue'));
  if (homeMode) {
    for (const option of select('#topics').options) {
      option.hidden=option.value!=='全部'&&!pool.some(item=>item.topic===option.value&&item.type!=='提示词');
    }
  }
  const filtered=ranked(pool.filter(item=>{
    if (aiMode && browsing) return demonstrations.has(item.id);
    if (!aiMode && !promptMode && !query && item.type==='提示词') return false;
    return topic==='全部'||item.topic===topic;
  }),query);
  select('#topics').value=topic;
  select('#topics').dispatchEvent(new Event('rd:sync'));
  search.dispatchEvent(new Event('rd:sync'));
  select('#curriculum').hidden=!aiMode || !browsing;
  select('#demo-heading').textContent=query?'搜索结果':'单项练习';
  select('#guide-index').hidden=!aiMode || !browsing;
  select('#motion').hidden=!filtered.some(item=>item.example||item.study?.example);
  addTiles(filtered.slice(0,maximum));
  if (!picks.hidden && feed.childElementCount>4 && !feed.querySelector('.visual-study')) feed.querySelector('.lead')?.after(picks);
  const more=select('#more');
  more.hidden=filtered.length<=maximum;
  more.onclick=()=>{
    const first=maximum;
    maximum+=18;
    addTiles(filtered.slice(first,maximum));
    more.hidden=filtered.length<=maximum;
    if (more.hidden) feed.querySelectorAll('.tile')[first]?.focus({preventScroll:true});
  };
  syncMotion();
  if (homeMode && !select('#issue-list').hidden) {
    status();
    select('#empty').hidden=true;
    return;
  }
  if (homeMode && query) resultsSection('每日精选',ranked(editions.map(entry=>({
    title:entry.headline,type:(entry.local?'本机精选 · ':'样刊 · ')+entry.date,keywords:entry.date+' '+entry.summary,href:issueUrl(entry.key)
  })),query));
  if (homeMode && query && window.designInsights) resultsSection('AI 设计洞察',ranked(window.designInsights,query));
  if (query) resultsSection('实践模板',ranked(practiceTemplates,query));
  if (!promptMode && query) resultsSection('GitHub 设计 Skills',ranked(designGuide.skills,query).slice(0,6));
  if (aiMode && query) {
    resultsSection('课程与工具',ranked(guides,query));
    resultsSection('课堂资料',ranked(materials,query));
    return status();
  }
  if (!promptMode && query) {
    resultsSection('设计实践与资源',ranked([...guides,...materials],query).slice(0,10));
    if (!localScope.checked) return status();
    pending=new AbortController();
    const signal=pending.signal;
    searchTimer=setTimeout(()=>searchLibrary(query,signal),240);
    status('正在查找本机收藏…');
  } else status();
}

function reset() {
  maximum=18;
  search.value='';
  topic='全部';
  render();
  (select('#board-search input') || search).focus();
}

function route() {
  if (story.open) dismiss();
  if (location.hash==='#demos') return location.replace('/learn?path=guide#demos');
  if (!location.hash) return;
  if (boardRoutes.has(location.hash) && !promptMode) {
    openStory(boardCase);
    return;
  }
  if (gardenRoutes.has(location.hash) && !promptMode) {
    openStory(workshops[1]);
    return;
  }
  const study=pageStudies.find(item=>location.hash==='#'+item.id || location.hash==='#'+item.id+'-practice');
  if (study && !promptMode) {
    openStory(study);
    return;
  }
  const target=location.hash==='#review-copy-practice'?'#review-copy':location.hash;
  const item=records.find(row=>'#'+encodeURIComponent(row.id)===target);
  if (!item || item.article || promptMode) return;
  if (item.example) {
    const card=records.find(row=>row.study===item && row.tile?.isConnected);
    if (card) return openStory({...item,tile:card.tile},card.tile);
  }
  if (!item.tile?.isConnected) {
    search.value='';
    topic='全部';
    maximum=Math.max(maximum,records.indexOf(item)+1);
    render();
    if (!item.tile?.isConnected && item.example) {
      const art=illustration(item);
      item.tile=element('div');
      item.tile.append(art);
      animations.set(art,animateExample(item.example,art));
    }
  }
  openStory(item,item.tile);
}

function populate(prompts,images,judgment) {
  records.length=0;
  const cards=prompts.map(promptRecord);
  if (promptMode) {
    if (!cards.length && (!tag||showcaseMode)) {
      for (const item of pageStudies) records.push({...item,type:'内置示例',href:'/#'+item.id});
    } else records.push(...cards);
    return;
  }
  const motion=examples.map(motionRecord);
  const used=new Set(prompts.map(item=>item.custom));
  const references=images.filter(item=>!used.has(item.id) && (item.kind==='site'||item.kind==='demo') && item.labels.note)
    .map(referenceRecord);
  const find=name=>cards.find(row=>row.original===name);
  const ref=name=>references.find(row=>row.id==='ref-'+name);
  const study=judgment && typeof setupJudgment==='function' && {
    id:'judgment',title:judgment.title,type:'审美判断',topic:'品牌视觉',judgment,
    keywords:'潮汐声场 海报 设计评审 审美判断 信息层级 字号 选稿 展览 视觉取舍',
    note:judgment.brief,prompt:judgment.steps[0].prompt,
    links:[['试一次图文改稿','/practice?case=revision&step=4']],
  };
  const studies=pageStudies.filter(item=>!cards.some(card=>card.image===item.image));
  const featured=aiMode?
    [boardCase,workshops[0],workshops[1],study,...pageStudies]:
    [workshops[1],boardCase,studies[0],motion[0],study,studies[1],studies[2],find('花艺礼品卡首页'),find('断桥插画 404 页'),workshops[0],
      find('中英文阅读卡片'),find('天空渐变计时器'),motion[5],ref('shadcn-dashboard'),find('海底 AI 对话首页'),
      find('个人作品集'),motion[7],find('浅色订单管理台'),find('古典拼贴品牌首屏'),find('产品落地页'),motion[6],find('粒子转化漏斗')];
  records.push(...new Set([...featured,study,...motion,...cards.filter(item=>!aiMode||item.steps),...(!aiMode?references:[])].filter(Boolean)));
  for (const [id,guide] of Object.entries(copyStudies)) {
    if (aiMode && id!=='review-copy') continue;
    records.push({id,copyStudy:true,type:'产品设计拆解',title:guide.title,topic:guide.topic,skill:guide.skill,
      note:guide.insight,steps:guide.steps,prompt:guide.prompt,keywords:guide.source+' '+guide.url+' AI 改稿 候补 审稿',
      links:[id==='review-copy'?['试做原报名页','/ai#garden-practice']:['试审候补通知','/ai#review-copy-practice']]});
  }
  if (homeMode) {
    records.push(...dailyReferences());
    for (const [id,guide] of Object.entries(visualStudies)) {
      records.push({...guide,id,visual:true,keywords:[guide.source,guide.url,guide.skill,guide.type].join(' ')});
    }
    const byId=new Map(records.map(item=>[item.id,item]));
    const studiesById=new Map([boardCase,workshops[1],...pageStudies,motion[1]].map(item=>[item.id,item]));
    const ordered=new Set();
    for (const entry of editions) {
      for (const [id,pick,cardTitle,article] of entry.items) {
        if (article) {
          const track=article.track;
          const study=studiesById.get(track?.id);
          ordered.add({id,pick,article,study,track,title:cardTitle,topic:article.topic,type:entry.local?'本机精选':'样刊',
            issue:entry.key,date:entry.date,keywords:[article.url,...article.sources,article.purpose,track?.title,track?.skill,
              track?.task,track?.observation,track?.outcome,study?.title].join(' ')});
          continue;
        }
        const item=byId.get(id);
        if (!item||ordered.has(item)) continue;
        ordered.add(item);
        item.issue=entry.date;
        if (id===entry.items[0][0]) item.question=entry.question;
        item.cardTitle=cardTitle;
        item.pick=pick;
        if (item.source) item.note=item.visual?item.insight:pick;
      }
    }
    for (const item of records) ordered.add(item);
    records.splice(0,records.length,...ordered);
  }
}

function setupCurriculum({cards:lessons,toolkit}) {
  const groups={tools:'工具',skills:'Skill',prompts:'课堂提示词',cases:'案例'};
  for (const [key,type] of Object.entries(groups)) {
    for (const item of toolkit?.[key] || []) {
      const keywords=[item.id,item.group,item.task,item.trigger,item.question,item.name,key,key==='skills'?'技能':''].join(' ');
      const href=key==='skills'?'/skills#'+item.id:'/learn?'+new URLSearchParams({path:lessonGuide.kitPaths[key],kit:key,item:item.id});
      materials.push({code:item.id,title:item.title,type,keywords,href});
    }
  }
  if (!aiMode) return;
  feed.before(matches);
  const stages=new Map();
  for (const lesson of lessons) {
    if (!stages.has(lesson.stage)) stages.set(lesson.stage,[]);
    stages.get(lesson.stage).push(lesson);
  }
  const goals=['明确谁在用、要解决什么问题','写出提示词，选好工具和参考','安排列表字段与操作反馈','做出能点的原型，局部改稿','检查异常情况，整理交付说明','把检查步骤写成可复用的 Skill'];
  const tracks=select('.tracks');
  for (const [stage,items] of stages) {
    const start=items[0].id;
    const range=[start,items.at(-1).id].map(id=>String(id).padStart(2,'0')).join('–');
    const entry=link('','/learn?path=workflow&lesson='+start);
    entry.append(element('small',range),element('strong',stage),element('span',goals[tracks.childElementCount]||items[0].title));
    tracks.append(entry);
  }
  const update=()=>{
    const progress=lessonGuide.progress(lessons);
    const count=progress?.started?'已完成 '+progress.count+' / '+lessons.length+' 课':'共 '+lessons.length+' 课';
    select('#lesson-count').textContent='AI 设计工作流　/　'+count;
    const start=select('#start-lesson');
    start.href=progress?.href || '/learn?path=workflow&lesson=1';
    start.textContent=!progress?.started?'从第 01 课开始 →':progress.resume?'继续第 '+String(progress.resume).padStart(2,'0')+' 课 →':'从头复习 →';
  };
  update();
  window.addEventListener('pageshow',update);
  window.addEventListener('storage',update);
}

async function start() {
  if (location.hash==='#demos') return location.replace('/learn?path=guide#demos');
  document.title=(promptMode?'配图提示词':aiMode?'AI 设计实践':'全部灵感')+' · RainDesign';
  select('h1').textContent=document.title;
  if (homeMode) await setupEditions();
  document.body.classList.toggle('classroom',aiMode);
  select('#guide-index').hidden=select('#demo-heading').hidden=select('#lesson-files').hidden=!aiMode;
  select('#topics').hidden=aiMode;
  select('#prompt-guide').hidden=!promptMode;

  select('#scope').hidden=showcaseMode||!homeMode;
  if (promptMode || aiMode) {
    search.placeholder=promptMode?'搜索效果和提示词':'搜索课程、工具和案例';
    search.setAttribute('aria-label',search.placeholder);
  }
  const localLink=()=>!showcaseMode && /^#(?:ref-.+|[a-f0-9]{32})$/.test(location.hash);
  const lessons=promptMode?null:await read('/api/lessons').catch(()=>null);
  available=promptMode||Boolean(lessons);
  localScope.checked=homeMode&&localLink();
  async function loadLibrary() {
    const session=read('/api/session');
    const sources=await Promise.allSettled([
      session.then(info=>promptLibrary(read,info,tag)),
      homeMode?session.then(info=>read('/api/gallery',info.token)):null
    ]);
    available=(promptMode||Boolean(lessons))&&sources.every(source=>source.status==='fulfilled');
    populate(sources[0].value||[],sources[1].value?.images||[],lessons?.judgment);
  }
  if (!showcaseMode && (promptMode||localLink())) await loadLibrary();
  else populate([],[],lessons?.judgment);
  if (!showcaseMode) localScope.onchange=async()=>{
    localScope.disabled=true;
    if (localScope.checked) await loadLibrary();
    else {
      available=Boolean(lessons);
      populate([],[],lessons?.judgment);
    }
    localScope.disabled=false;
    maximum=18;
    render();
  };
  if (lessons?.cards?.length) setupCurriculum(lessons);
  for (const card of lessons?.cards||[]) {
    guides.push({title:designGuide.titles[card.id-1],type:card.stage,keywords:[card.title,card.tools,card.output,designGuide.intros[card.id-1]].join(' '),href:'/learn?path=workflow&lesson='+card.id});
  }
  for (const [job,name,description,domain] of designGuide.tools) {
    guides.push({title:name+' · '+job,type:'AI 工具',keywords:description+' '+domain,href:'/learn?path=tools#'+domain});
  }
  guides.push({title:'用 Skill 检查提交状态',type:'Skill',keywords:'工具 报名 超时 技能',href:'/learn?path=skill'});
  for (const name of categories) {
    if (name!=='全部'&&!records.some(row=>row.topic===name && (promptMode || row.type!=='提示词'))) continue;
    select('#topics').add(new Option(name==='全部'?'全部类型':name,name));
  }
  select('#topics').onchange=event=>{topic=event.target.value;maximum=18;render();};
  select('#reset').onclick=reset;
  search.oninput=()=>{maximum=18;topic='全部';render();};
  document.addEventListener('keydown',event=>{
    if (event.key==='/' && !story.open && !event.target.closest('input,textarea,select,[role="listbox"]') && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      (select('#board-search input') || search).focus();
    }
  });
  window.addEventListener('hashchange',async()=>{
    if (homeMode && localLink() && !localScope.checked) {
      localScope.checked=true;
      await localScope.onchange();
    }
    route();
  });
  render();
  route();
}
start().catch(()=>status('内容加载失败，请刷新重试。'));
