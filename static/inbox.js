async function refreshInbox() {
  try {
    inboxSummary = await api('/api/inbox');
    const total = inboxSummary.batches.reduce((count, batch) => count + batch.count - batch.imported - (batch.archived || 0), 0);
    const sources = new Set(inboxSummary.batches.map(batch => batch.source)).size;
    $('#inbox-count').textContent = total.toLocaleString();
    $('#browse-inbox').textContent = '浏览待审收藏 · ' + total.toLocaleString() + ' ↗';
    $('#browse-inbox').hidden = !total;
    $('#inbox-status').textContent = total ? `${sources} 个来源 · ${total.toLocaleString()} 条尚未导入` : '收件箱已整理完毕';
    $('#inbox-banner-detail').textContent = '方向由本机推测。点击卡片核对，确认后才入库。';
  } catch (error) {
    inboxSummary = {};
    $('#browse-inbox').hidden = true;
    $('#inbox-count').textContent = '!';
    showError($('#page-error'), error);
  }
}

const inboxShelves = {
  all:'全部网址', interface:'界面与灵感', systems:'设计系统', research:'体验与研究',
  assets:'视觉素材', tools:'设计工具与动效', business:'B 端与竞品', ai:'AI 工具与创作',
  code:'开发与技术', reading:'学习与阅读', office:'办公与效率', work:'工作与内部',
  personal:'个人与日常', review:'待辨认', markers:'目录分隔符'
};

const topicShelves = {
  'AI 创作':'ai', '设计系统':'systems', '体验研究':'research',
  '界面与网页':'interface', '灵感与作品':'interface',
  '设计工具':'tools', '动效交互':'tools', '三维与渲染':'tools',
  '模板与样机':'assets', '图标插画':'assets', '字体排版':'assets',
  '色彩搭配':'assets', '品牌平面':'assets', '摄影图库':'assets', '未分类':'review'
};

const extraShelfHints = [
  ['systems', /8pt grid|网格系统|设计令牌|designmd\.supply|gridcalculator\.dk|grid\.guide|zeroheight\.com|materializecss\.com/i],
  ['assets', /素材下载|字[母符]表|字[符体]百科|后台模板|PSD 模板|图片模板|模板库|模型网|stock graphics|pitch deck template|paper templates|seamless patterns|public domain images|userpics pack|PNG клипарт|email temp|dingbats\.com|beautifuldingbats\.com/i],
  ['tools', /屏幕录制|screen rec|image tools|video editor|moodboards?|aspect ratio calculator|word cloud generator|responsive screenshots|website builder|pixel map generator|绘图板|繪圖板|modyfi\.io|render\.otoy\.com|vibeshot\.club|wacom\.com|ojo\.art/i],
  ['research', /产品经理|产品沉思录|ux\s*tools|access guide|접근성|暗模式应用|product experience|ux\s*\/\s*ui|ui\s*\/\s*ux|设计方法|设计心理|ux研究|产品体验|体验分析|uxtools\.co|wgsn\.com/i],
  ['interface', /設計|靈感|網站設計|设计案例|APP案例|美术馆|美術館|博物馆|毕业展|暗模式|界面案例|风格图谱|登陆页面|网站英雄|网站画廊|website gallery|best websites|product design(?:er)?|web product studio|designs for|onboarding|designspiration|icunow\.co\.kr|디자인|デザイン|museum|metmuseum\.org|cosmos\.so|uisdc\.com|narrowdesign\.com|idesign\.qq\.com|deviantart\.net|bannerblog\.com/i],
  ['ai', /AIHOT|大模型|机器学习|AI图片|AI视频|生成式人工智能|aigc|sceneai\.art/i],
  ['business', /commerce platform|csv importer|伙伴云帮助中心|在线学习更高效|企业服务平台|online and in-person payments|增长工具|growthhackers\.com/i],
  ['code', /开发者中心|代码示例|開發者|vibe coding|container queries|build faster websites|software development|developer videos|open.source app|CSDN|infoq\.cn|stagewise\.io|on-chain consumer apps|代码托管/i],
  ['reading', /读书|讀書|电子书|图书馆|书籍|书单|书架|出版物|古诗文|国学|百科|周刊|日刊|新闻|研报|演讲精华|专访|智慧教育|播客|新闻资讯|e-?books?|z-?library|podcast|feedboard|rss 阅读器|newsletter|digest\b|academy\b|issuu\.com|pdfdrive\.com|newsnow\.|quaily\.com|dedao\.cn|gushiwen\.cn|bloomberg\.com|substack\.com|블로그/i],
  ['office', /网盘|云盘|盘搜|盘下载|邮箱|云端收藏|效率软件|工具导航|在线工具|软件应用|mac应用|mac软件|panDownload|pomodoro|menubar apps|macos apps|video converter|system activity monitor|tools you need|icloud\.com|toolfolio\.com|macapp\.supply|zamzar\.com|linktr\.ee|liinks\.co|onedrive\.|yunpanjingling\.com|xiaomapan\.com/i],
  ['personal', /电影|影视|漫画|韩漫|在线视频|纪录片|电视剧|蓝光|剧集|购物|微博|招聘|直聘|社交|领英|求职|便民|QQ空间|腾讯互动娱乐|youtube download|tech jobs|digital hd|linkedin\.com|sina\.com\.cn|zhipin\.com|battle\.net|shein\.com|ddys\.info/i]
];

function inferShelf(group, folders, title, host) {
  const manual = new Set(group.filter(card=>card.evidence==='manual').map(card=>topicShelves[card.topic]));
  if (manual.size) return manual.size===1 ? [...manual][0] || 'review' : 'review';
  if (group.every(card=>/^\s*[-—=]{4,}[^-—=]+[-—=]{4,}\s*$/.test(card.title))) return 'markers';
  if (/内部网址|小鹅通-|小鹅数据系统|内网/.test(folders) ||
      /^(?:localhost|\[.*\]|\d+\.\d+\.\d+\.\d+)$|\.internal$|\.local$|\.inside\./i.test(host)) return 'work';
  if (/B端竞品|企业信息化|B端资料|国外相关产品|国外企业服务/i.test(folders) || host==='saasbase.cn') return 'business';
  if (/B\.个人|网购|团购|便民|众筹|众测|时尚杂志/.test(folders)) return 'personal';
  if (/\bssh-agent\b|UEFI\s*\+\s*GPT/i.test(title)) return 'code';
  if (/\b(?:AI|AIGC|GPT|ChatGPT|Claude|Gemini|Midjourney|ComfyUI|LLM|prompts?|agents?)\b|智能体|大模型|人工智能|提示词|生图/i.test(title) ||
      /\.ai$|(^|\.)(promptsref\.com|chatgpt\.com|openai\.com|deepseek\.com|deepmind\.google|liblib\.tv|trae\.cn)$/.test(host)) return 'ai';
  if (/设计语言|设计规范/.test(folders) || /(^|\.)(material\.io|ant\.design|specifyapp\.com)$/.test(host) ||
      group.some(card=>card.topic==='设计系统' || card.folder_path.at(-1)==='规范')) return 'systems';
  if (/代码前端|开源库|代码动画/.test(folders)) return 'code';
  const direct = group.find(card=>card.evidence==='direct' && topicShelves[card.topic]);
  if (direct) return topicShelves[direct.topic];
  if (/设计团队|设计管理|产品经理|UX博客|用户研究/.test(folders) ||
      /(^|\.)(uxdesign\.cc|uxplanet\.org|prototypr\.io|woshipm\.com|uxknowledgebase\.com|uie\.com|designbetter\.co|goodux\.cn|goodux\.appcues\.com)$/.test(host)) return 'research';
  if (/图片|配色|素材|字体|插画|平面设计|模版|样机|品牌|摄影|图标|手绘|背景处理|logo创意/i.test(folders)) return 'assets';
  if (/原型|插件神器|H5制作|动效|AE视频|3D|Sketch/i.test(folders)) return 'tools';
  if (/灵感|设计导航|网站设计|UI\/UX|工业设计|作品集|设计公司|韩国设计|网页设计|优秀设计|设计师/.test(folders) ||
      /(^|\.)muz\.li$/.test(host)) return 'interface';
  const suggested = group.find(card=>topicShelves[card.topic]);
  if (suggested) return topicShelves[suggested.topic];
  if (/数据可视化|数据图表|科技/.test(folders) || /^(github\.com|developer\.apple\.com|developer\.mozilla\.org)$/.test(host) ||
      /\b(?:API|CSS|JavaScript|React|Vue|HTML5|Python|GitHub)\b|前端|开源/i.test(title)) return 'code';
  if (/效率|协作|微信工具|产品运营|Notion|SEO|软件下载|常用工具/.test(folders) ||
      /(^|\.)(feishu\.cn|notion\.so|yuque\.com|docs\.google\.com|shimo\.im)$/.test(host)) return 'office';
  if (/教程|阅读|课程|博客|学院/.test(folders) || /(^|\.)(medium\.com|jianshu\.com|brunch\.co\.kr|mp\.weixin\.qq\.com|zhihu\.com)$/.test(host) ||
      /教程|课程|博客|专栏|\b(?:blog|tutorial|course)\b/i.test(title)) return 'reading';
  if (/(^|\.)(bestblogs\.dev|follow\.is|substack\.com|wikipedia\.org|readwise\.io|qireader\.com|slideshare\.net|skillshare\.com|smashingmagazine\.com)$/.test(host)) return 'reading';
  if (/(^|\.)(modao\.cc|spline\.design|processon\.com|moonvy\.com|xiaopiu\.com|picwish\.com|iloveimg\.com|polypane\.app)$/.test(host)) return 'tools';
  if (/(^|\.)(subtlepatterns\.com|freebiesupply\.com|emojipedia\.org|magicpattern\.design|openfeed\.photo)$/.test(host)) return 'assets';
  if (/(^|\.)(wolai\.com|docs\.qq\.com|pitch\.com|milanote\.com|mail\.163\.com|translate\.google\.cn|fanyi\.baidu\.com|pan\.baidu\.com)$/.test(host)) return 'office';
  if (/(^|\.)(youtube\.com|weibo\.com|youku\.com|tripadvisor\.cn|dianping\.com|douban\.com|xiaohongshu\.com)$/.test(host)) return 'personal';
  if (/A\.工作/.test(folders)) return 'work';
  if (/设计|灵感|界面|\b(?:design|inspiration|portfolio)\b/i.test(title) ||
      /\.design$|(^|\.)(artstation\.com|framer\.website|deck\.gallery|thefwa\.com|designerdailyreport\.com|designmodo\.com)$/.test(host)) return 'interface';
  const context = [title,host,folders].join(' ');
  const hint = extraShelfHints.find(([,pattern])=>pattern.test(context));
  if (hint) return hint[0];
  if (/^((cn|www)\.)?(baidu\.com|sogou\.com|bing\.com|so\.com|google\.com\.hk)$/.test(host)) return 'office';
  if (/日常搜索|素材搜索|据意查句|video downloader|imgtp\.com|bananotate|kinhdown/i.test(context)) return 'office';
  if (/iPadOS.*Concept|showcase your work|daily art|노트폴리오|SaaS 가격 페이지|黄金分割线|gmunk\.com|odama\.io/i.test(context)) return 'interface';
  if (/专利申请服务|企业技术服务|营销分析|business signals/i.test(title)) return 'business';
  if (/Daily Paper|almanack|xlog\.app|读书笔记|专著|读物|月亮学习|moonlearning\.io/i.test(context)) return 'reading';
  if (/Gfycat|漫自由|影视作品|映画『|Now Playing|小密圈|小店 - |众筹平台/i.test(title)) return 'personal';
  if (/安装问题总汇|系统安装|代理工具|开发指南|技术文档/i.test(title)) return 'code';
  return 'review';
}

const shelfSections = {
  business:[
    ['education','在线教育与知识付费',/在线教育|知识付费|知识变现|在线学习/],
    ['crm','CRM 与销售',/\bCRM\b|客户关系/i],
    ['service','客服与呼叫',/客服与呼叫|呼叫中心|在线客服/],
    ['projects','项目管理',/项目管理/],
    ['collaboration','文档与会议',/项目协作|视频会议|协作文档/],
    ['office','协同办公',/协同办公|\bOA\b/i],
    ['analytics','BI 与数据可视化',/BI[｜|]|可视化|数据大屏|仪表盘|CSV importer/i],
    ['growth','增长与数据分析',/数据分析|应用分析|大数据|流量分析|微信app数据|数说故事|growthhackers/i],
    ['lowcode','低代码与表单',/低代码|无代码|表单|伙伴云/],
    ['erp','ERP 与供应链',/物流仓储|供应链|\bERP\b/i],
    ['hr','人力资源',/\bHRM?\b|人力资源/i],
    ['finance','财税与合同',/票财税合同|电子合同|支付|in-person payments/i],
    ['vertical','行业应用',/餐饮|医疗|工业|地产|专利申请/],
    ['retail','零售与营销',/零售电商|营销|电商|店铺|marketing|commerce|shopify|活动票务|微社区/i],
    ['reference','B 端设计资料',/B端资料|ToB资源|B端设计|B端体验/],
    ['market','选型与行业研究',/SaaS点评|software and services reviews|SaaS buying|众筹|众测|business signals/i]
  ],
  ai:[
    ['prompts','提示词与风格',/提示词|画风|风格库|prompts?|midjourney/i],
    ['agents','智能体与技能',/智能体|技能市场|\b(?:agents?|agentic|skills?|MCP|Claude Code|Codex)\b/i],
    ['video','视频与动效',/视频|动效|video|motion|liblib\.tv/i],
    ['image','图像生成',/生图|图像|图片|绘画|人像|写真|image|nano banana|photo|mockup/i],
    ['design','产品与界面设计',/设计|界面|design|\bUI\b|figma/i],
    ['models','模型与开发',/大模型|API|AI Studio|deepseek|gemma|trae|chatgpt|coding|\bLLM\b/i],
    ['news','资讯与学习',/资讯|测评|学习|weekly|新闻|news|周刊|社区|AIHOT/i]
  ],
  interface:[
    ['web','网站与落地页',/优秀网站设计|网页设计|landing page|website|web design|SaaS/i],
    ['mobile','移动端',/移动端|手机界面|小程序|\b(?:ios|android|mobile|app|ipados)\b/i],
    ['portfolio','作品与团队',/作品集|工作室|设计公司|设计师|毕业展|portfolio|designer|studio|behance/i],
    ['navigation','灵感导航',/设计导航|灵感|inspo|inspiration|awwwards|dribbble/i],
    ['brand','品牌与艺术',/淘宝店铺|品牌|美术馆|美術館|museum|工业设计|艺术/i],
    ['ui','界面案例',/界面|UI\/UX|dashboard|\bUI\b|mobbin|app案例/i]
  ],
  research:[
    ['teams','团队与管理',/设计团队|设计管理|领导力|design team|leadership/i],
    ['methods','研究与测试',/调研|用户研究|用研|访谈|research|interview|usability|testing/i],
    ['access','无障碍',/无障碍|accessib|access guide|접근성/i],
    ['product','产品方法',/产品经理|产品运营|产品沉思录|product management/i],
    ['writing','体验写作',/UX writing|microcopy|交互文案|体验写作/i],
    ['articles','体验文章',/博客|medium\.com|uxdesign\.cc|uxplanet\.org|blog/i]
  ],
  systems:[
    ['components','组件与模式',/组件|components?|patterns?|ant\.design|tailwind|material\.io/i],
    ['tokens','变量与规范',/tokens?|变量|排版|颜色|grid|网格|style guide/i],
    ['language','设计语言',/设计语言|design language/i],
    ['docs','规范文档',/规范|guidelines?|documentation|zeroheight/i]
  ],
  assets:[
    ['icons','图标与插画',/图标|插画|表情|icons?|illustration|svg/i],
    ['type','字体与排版',/字体|排版|字形|字库|字符|typography|fonts?/i],
    ['color','配色',/配色|颜色|渐变|色彩|colors?|gradient/i],
    ['templates','模板与样机',/模板|模版|样机|mockup|template/i],
    ['branding','品牌与平面',/品牌|平面|包装|海报|logo|brand/i],
    ['photos','图片与摄影',/图库|图片|照片|摄影|photo|images?|wallpaper/i]
  ],
  tools:[
    ['motion','动效与视频',/动效|动画|视频|视频剪辑|motion|animation|lottie|video/i],
    ['render','三维与渲染',/三维|渲染|建模|3D|blender|spline/i],
    ['prototype','原型与协作',/原型|协作|交付|prototype|axure|蓝湖/i],
    ['plugins','设计软件与插件',/插件|figma|sketch|adobe|photoshop|plugin/i],
    ['image','图像处理',/图片|图像|抠图|压缩|修图|image/i]
  ],
  reading:[
    ['books','书籍与图书馆',/读书|电子书|图书馆|书籍|古诗文|国学|e-?books?|z-?library|pdfdrive/i],
    ['courses','课程与教程',/课程|教程|学院|教育|academy|course|tutorial|skillshare/i],
    ['feeds','资讯与订阅',/周刊|日刊|新闻|简报|订阅|研报|rss|news|digest|feed|follow\.is|podcast|substack/i],
    ['blogs','博客与专栏',/博客|专栏|blog|medium\.com|jianshu\.com|zhihu\.com/i]
  ],
  code:[
    ['charts','图表与可视化',/可视化|图表|charts?|dataviz/i],
    ['opensource','开源项目',/开源|github\.com|open.source/i],
    ['frontend','前端开发',/代码前端|前端|CSS|JavaScript|React|Vue|HTML5/i],
    ['docs','开发文档',/开发者|API|文档|developer\./i]
  ],
  office:[
    ['storage','文件与云盘',/网盘|云盘|盘搜|文件传输|网盘搜索|icloud|onedrive|pan\.baidu/i],
    ['collaboration','文档与协作',/协作|文档|写作|笔记|notion|feishu|yuque|docs\.|wolai|shimo/i],
    ['marketing','运营与推广',/微信|产品运营|SEO|推广|营销/i],
    ['desktop','桌面软件',/软件下载|macos|mac软件|windows|mac应用|menubar/i],
    ['search','搜索与翻译',/搜索|翻译|translate|fanyi|bing\.com|baidu\.com|sogou\.com|so\.com|google\.com/i]
  ],
  work:[
    ['internal','内部系统',/内部网址|内网|\.inside\.|localhost|\.internal\b|\.local\b/i],
    ['classroom','课堂案例',/PC课堂|课堂案例/],
    ['data','数据系统',/数据系统|数据平台|统计分析/],
    ['product','产品与服务',/小鹅通|企业信息化|企业服务/]
  ],
  personal:[
    ['media','影视与漫画',/影视|电影|剧集|电视剧|在线视频|漫画|韩漫|youtube|youku|ddys/i],
    ['shopping','购物与生活',/购物|网购|团购|便民|众筹|众测|时尚杂志|dianping/i],
    ['reading','博客与阅读',/博客|读书|阅读|blog/i],
    ['social','社交与社区',/微博|小红书|领英|QQ空间|社区|weibo|douban|linkedin|xiaohongshu/i]
  ],
  review:[
    ['account','账号与个人入口',/登录|注册|用户中心|个人数据|订单|orderId=|sign[ -]?(up|in)|\b(SSO|OIDC)\b/i],
    ['missing','标题缺失或异常',/^(?:无法打开页面|未命名|https?:\/\/|about:blank|1 new message|404\b|sign up$)/i],
    ['temporary','临时收藏',/临时文件|新建文件夹/]
  ]
};

function inboxGroupInfo(group) {
  const folders = [...new Set(group.flatMap(card=>card.folder_path))].join(' ');
  const title = [...new Set(group.flatMap(card=>[card.title,...card.tags]))].join(' ');
  const host = hostName(group[0].url);
  const shelf = inferShelf(group,folders,title,host);
  const sections = shelfSections[shelf];
  if (!sections) return {shelf,section:''};
  const topics = [...new Set(group.map(card=>card.topic).filter(Boolean))].join(' ');
  const specificFolders = folders.replace(/竞品-知识付费SaaS（类竞品）/g,'');
  const clues = [title,specificFolders,host,topics].join(' ');
  const folderMatch = shelf==='business' && sections.find(([, , pattern])=>pattern.test(specificFolders));
  const match = folderMatch || sections.find(([, , pattern])=>pattern.test(clues));
  return {shelf,section:match ? match[0] : 'other'};
}

function inboxTopicLabel(card) {
  if (card.evidence==='manual') return '已指定 · '+card.topic;
  if (card.evidence==='mixed') return card.design_hint;
  const section = shelfSections[card.shelf]?.find(([key])=>key===card.section);
  return section?.[1] || card.topic || inboxShelves[card.shelf] || '待辨认';
}

function organizeInbox() {
  const groups = new Map();
  for (const card of state.gallery) {
    const key = card.comparison_group ?? card.id;
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(card);
  }
  const counts = {all:groups.size};
  for (const group of groups.values()) {
    const {shelf,section} = inboxGroupInfo(group);
    counts[shelf] = (counts[shelf] || 0) + 1;
    for (const card of group) {
      Object.assign(card,{shelf,section});
      indexInboxCard(card);
    }
  }
  const directory = $('#shelf-directory');
  if (directory.hidden) directory.open = !state.direction && !state.previewFilter;
  directory.hidden = !groups.size;
  $('#shelves').innerHTML = Object.entries(inboxShelves).filter(([key])=>counts[key]).map(([key,label])=>
    '<button data-shelf="'+key+'">'+label+' <small>'+counts[key].toLocaleString()+'</small></button>').join('');
  const exact = new Set(state.gallery.map(card=>card.url)).size;
  $('#inbox-banner-detail').textContent = groups.size
    ? exact.toLocaleString()+' 个不同网址，忽略末尾斜线、锚点等差异后共 '+groups.size.toLocaleString()+' 组。'
    : '原始快照保留在本机，可按批次核对。';
  $('#inbox-count').title = $('#inbox-banner-detail').textContent;
  if (!counts[state.shelf]) state.shelf = '';
  updateShelf();
}

function updateShelf() {
  const active = state.shelf || 'all';
  const cards = active==='all' ? null : state.gallery.filter(card=>card.shelf===active);
  const counts = new Map();
  const seen = new Set();
  for (const card of cards || []) {
    const key = card.comparison_group ?? card.id;
    if (seen.has(key) || !card.section) continue;
    seen.add(key);
    counts.set(card.section,(counts.get(card.section) || 0)+1);
  }
  if (!counts.has(state.section)) state.section = '';
  const options = [...(shelfSections[active] || []),['other','其他'+inboxShelves[active]]];
  const available = options.filter(([key])=>counts.has(key));
  const picker = $('#shelf-section');
  picker.parentElement.hidden = !available.length;
  picker.replaceChildren(new Option('全部主题 · '+seen.size.toLocaleString()+' 组',''));
  for (const [key,label] of available) picker.add(new Option(label+' · '+counts.get(key).toLocaleString()+' 组',key));
  picker.value = state.section;
  state.shelfCards = state.section ? cards.filter(card=>card.section===state.section) : cards;
  for (const button of $('#shelves').children) {
    button.setAttribute('aria-pressed',String(button.dataset.shelf===active));
  }
  const current = available.find(([key])=>key===state.section);
  $('#shelf-summary').textContent = '按用途浏览 · '+inboxShelves[active]+(current ? ' / '+current[1] : '')+'（按组计数）';
}

function indexInboxCard(card) {
  card.category = card.topic !== '未分类' && (card.design_hint || card.topic) ? '设计相关' : '待判断';
  card.searchText = [card.title, card.url, card.source, card.topic, inboxShelves[card.shelf], inboxTopicLabel(card),
    ...card.folder_path, ...card.tags].join(' ').toLocaleLowerCase();
  return card;
}

async function loadGallery() {
  const {cards,directions={}} = await api('/api/inbox/gallery', {method:'POST', body:{}});
  state.directions = directions;
  $('#candidate-directions').innerHTML = Object.entries({'':'全部方向',...directions}).map(([key,name])=>
    `<button data-direction="${escapeHTML(key)}">${escapeHTML(name)} <small></small></button>`).join('');
  state.gallery = cards.map((card, index) => ({...card,id:String(index)}));
  organizeInbox();
}

function missingShot(item) {
  const cover = coverFor(item);
  return !cover || cover.label==='站点首页' && ![`https://${cover.id}`,`https://${cover.id}/`].includes(item.url);
}

function filterDirections(items) {
  $('#inbox-directions').hidden = !state.gallery || !Object.keys(state.directions).length;
  if ($('#inbox-directions').hidden) return items;
  $('#missing-shot').checked = state.missing;
  $('#folder-hints').checked = state.folderHints;
  $('#direction-gallery').href = '/gallery'+(state.direction?'?direction='+state.direction:'');
  const candidates = state.missing ? items.filter(missingShot) : items;
  const selected = key=>key ? candidates.filter(item=>item.directions?.[key] &&
    (state.folderHints || !item.directions[key].startsWith('目录 · '))) : candidates;
  for (const button of $('#candidate-directions').children) {
    const key = button.dataset.direction;
    button.setAttribute('aria-pressed',String(state.direction===key));
    button.querySelector('small').textContent=selected(key).length.toLocaleString();
  }
  return selected(state.direction);
}

document.addEventListener('DOMContentLoaded',()=>{
  $('#shelf-section').onchange=event=>{
    state.grouped = true;
    resetFilters(state.shelf,event.target.value);
  };
  $('#shelves').onclick=event=>{
    const button = event.target.closest('[data-shelf]');
    if (!button) return;
    state.grouped = true;
    resetFilters(button.dataset.shelf);
  };
  $('#candidate-directions').onclick=event=>{
    const button=event.target.closest('[data-direction]');
    if (!button) return;
    state.direction=button.dataset.direction;
    state.limit=30;
    render();
  };
  for (const [selector,key] of [['#missing-shot','missing'],['#folder-hints','folderHints']]) $(selector).onchange=event=>{
    state[key]=event.target.checked;
    state.limit=30;
    render();
  };
});

async function showGallery(previewFilter = '', direction = '', missing = false, folderHints = false, shelf = '', section = '') {
  closeNavigation();
  if (!inboxSummary?.batches?.length) return openInbox();
  $('#nav-inbox').disabled = true;
  $('#browse-inbox').disabled = true;
  $('#resources').setAttribute('aria-busy', 'true');
  $('#result-count').textContent = '正在读取本机快照…';
  try {
    state.shelf = Object.hasOwn(inboxShelves,shelf) ? shelf : '';
    state.section = section;
    await loadGallery();
    state.group = '';
    if (!Object.hasOwn(state.directions,direction)) direction='';
    Object.assign(state, {query:'', topic:'', direction, missing, folderHints, withCover:false, category:!state.shelf && !direction && !missing && state.gallery.some(card => card.category === '设计相关') ? '设计相关' : '',
      previewFilter, evidence:'', source:'', tag:'', folder:'', folderScope:'current', favorite:false, sort:'newest', limit:30});
    showFilters(Boolean(previewFilter));
    render();
  } catch (error) {
    notify(error.message);
    render();
    await openInbox();
  } finally {
    $('#nav-inbox').disabled = false;
    $('#browse-inbox').disabled = false;
    $('#resources').setAttribute('aria-busy', 'false');
  }
}

function groupCards(matches) {
  const groups = new Map();
  for (const item of matches) {
    const key = item.comparison_group ?? item.id;
    if (groups.has(key)) {
      const first = groups.get(key);
      if (hasPageCover(item) && !hasPageCover(first)) groups.set(key,{...item,matchCount:first.matchCount+1});
      else first.matchCount++;
    }
    else groups.set(key, {...item, matchCount:1});
  }
  return [...groups.values()];
}

function openGroup(item) {
  const matches = filterDirections(filteredResources()).filter(card => card.comparison_group === item.comparison_group &&
    (!state.topic || (card.topic || '未细分') === state.topic) && (!state.withCover || coverFor(card)));
  const dialog = $('#group-dialog');
  dialog.innerHTML = dialogHeader('同网址候选 · ' + matches.length + ' 条',
    '仅展示当前筛选内的条目。选择一条核对来源和地址，所有原记录都会保留。', 'group-title')
    + '<div class="dialog-content"><div id="group-items"></div><button class="text-button" id="more-group">再看 30 条</button></div>';
  let offset = 0;
  function append() {
    for (const match of matches.slice(offset, offset + 30)) {
      const button = document.createElement('button');
      button.className = 'group-item';
      button.innerHTML = `<strong>${escapeHTML(match.title)}</strong>
        <span>${escapeHTML(match.source)} · 第 ${match.part} 批</span>
        <span>${escapeHTML(match.folder_path.join(' › ') || '根目录')}</span>
        <span>${escapeHTML(match.url)}</span>
        <small>${match === item ? '当前卡片' : match.url === item.url ? '原网址相同' : '规范化后相同，请核对域名、默认端口、末尾斜线及 # 片段'} · 核对这一条 ↗</small>`;
      button.onclick = () => { dialog.close(); previewInboxBatch(match.snapshot_id, match.snapshot_index); };
      $('#group-items').append(button);
    }
    offset += 30;
    $('#more-group').hidden = offset >= matches.length;
  }
  $('#more-group').onclick = append;
  append();
  dialog.showModal();
  dialog.scrollTop = 0;
}

function inboxGroup(batches) {
  const total = batches.reduce((count, batch) => count + batch.count, 0);
  const first = batches[0];
  return `<section class="inbox-source">
    <div class="inbox-source-heading"><h3>${escapeHTML(first.source)}</h3>
    <small>${total.toLocaleString()} 条 · ${escapeHTML(new Date(first.captured_at).toLocaleString('zh-CN'))}</small></div>
    <div class="inbox-batch-grid">${batches.map(batch => `<button class="inbox-batch" data-inbox-preview="${escapeHTML(batch.id)}">
      <strong>第 ${batch.part} / ${batch.parts} 批 ↗</strong>
      <span>${batch.count} 条 · 已导入 ${batch.imported} 条</span><small>待审 ${batch.count - batch.imported - (batch.archived || 0)} 条${batch.archived ? ' · 分隔符 '+batch.archived+' 条' : ''}</small></button>`).join('')}</div>
  </section>`;
}

async function openInbox() {
  closeNavigation();
  const dialog = $('#inbox-dialog');
  dialog.innerHTML = dialogHeader('按批次整理', '快照只保存在本机。已导入项仍可核对，重复项需要逐条确认。', 'inbox-title')
    + '<div class="dialog-content"><div id="inbox-batches">正在读取待审批次…</div><div id="inbox-error" class="error-panel" role="alert" hidden></div></div><div class="dialog-footer"><button class="button secondary" data-close>关闭</button></div>';
  dialog.showModal();
  try {
    const result = await api('/api/inbox');
    const reports = result.captures.flatMap(capture => capture.results).map(item => {
      const note = item.error || Object.entries(item.skipped || {}).map(([reason,count]) => count + ' 条 ' + reason).join(' · ');
      return note ? `<p>${escapeHTML(item.browser)} · ${escapeHTML(item.profile)}　${escapeHTML(note)}</p>` : '';
    }).join('');
    const groups = new Map();
    result.batches.forEach(batch => {
      const key = batch.capture_id + batch.source;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(batch);
    });
    $('#inbox-batches').innerHTML = (groups.size ? [...groups.values()].map(inboxGroup).join('') : '<div class="empty-state"><h3>暂时没有待审书签</h3><p>可用“导入书签”选择导出文件。网页不会扫描浏览器。</p></div>')
      + (reports ? '<details class="notice"><summary>未读取的来源与跳过的条目</summary>' + reports + '</details>' : '')
      + '<p class="review-help">每批最多 1,000 条。待审快照独立存放，不进入正式资源库备份或 AI 导出。</p>';
    $$('[data-inbox-preview]').forEach(button => {button.onclick = () => previewInboxBatch(button.dataset.inboxPreview);});
  } catch (error) { showError($('#inbox-error'), error); }
}

let openingBatch = false;
async function previewInboxBatch(identity, index = null) {
  if (openingBatch) return;
  openingBatch = true;
  const fromInbox = $('#inbox-dialog').open;
  const origin = fromInbox ? $('#inbox-dialog') : $('#resources');
  origin.setAttribute('aria-busy', 'true');
  const progress = document.createElement('p');
  progress.className = 'toast';
  progress.setAttribute('role', 'status');
  progress.textContent = '正在比对各浏览器的书签…';
  origin.append(progress);
  try {
    const result = await api('/api/inbox/preview', {method:'POST', body:{id:identity}});
    if (fromInbox && !$('#inbox-dialog').open || !fromInbox && (!state.gallery || $('dialog[open]'))) return;
    $('#inbox-dialog').close();
    openImport();
    const dialog = $('#import-dialog');
    const content = $('.dialog-content', dialog);
    $('#import-title').textContent = result.source;
    $('.dialog-header p', dialog).textContent = '本机快照 · 原目录按层级保留 · 未勾选的内容不会导入';
    Array.from(content.children).forEach(child => {child.hidden = true;});
    const back = $('.dialog-footer [data-close]', dialog);
    back.textContent = fromInbox ? '返回批次' : '返回画廊';
    back.onclick = () => { dialog.close(); if (fromInbox) openInbox(); };
    preview = result;
    review.target = index;
    renderPreview();
    dialog.scrollTop = 0;
    $(index == null ? '#review-search' : '[data-candidate]', dialog).focus({preventScroll:true});
  } catch (error) {
    if ($('#import-dialog').open) showError($('#import-error'), error);
    else if ($('#inbox-dialog').open) showError($('#inbox-error'), error);
    else notify(error.message);
  } finally {
    progress.remove();
    origin.setAttribute('aria-busy', 'false');
    openingBatch = false;
  }
}
