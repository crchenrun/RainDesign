(() => {
  const list=document.querySelector('#insight-list');
  const picks=document.querySelector('#insight-picks');
  if (!list && (!picks || !['/','/discover'].includes(location.pathname))) return;

  const chapters=[
    {
      original:"探索卓越AI产品体验 —— RICH AI 设计范式（01 简介）", url:"https://mp.weixin.qq.com/s?__biz=MzI1MDgwODUwNg%3D%3D&mid=2247486909&idx=1&sn=f85377bce40711be745bc394c2ac163c",
      topic:'简介', question:'用户想报名，先给他对话框还是场次表？',
      exercise:'画出选场、提交、查结果三步。圈出其中能用一次点击完成的操作。'
    },
    {
      original:"探索卓越 AI 产品体验 —— RICH 设计范式（02 意图）", url:"https://mp.weixin.qq.com/s?__biz=MzI1MDgwODUwNg%3D%3D&mid=2247486934&idx=1&sn=288dbcfd1ccd95f666afd2a4aefd5a14",
      topic:'意图', question:'“下午还有位置吗？”',
      exercise:'先说明下午场已满。用户在问余位，尚未同意报名或加入候补。'
    },
    {
      original:"探索卓越 AI 产品体验 —— RICH 设计范式（03 角色）", url:"https://mp.weixin.qq.com/s?__biz=MzI1MDgwODUwNg%3D%3D&mid=2247487044&idx=1&sn=08302dd5384ae59c0fa8c65afdf78807",
      topic:'角色', question:'助手可以替用户决定加入候补吗？',
      exercise:'给出其他场次和候补两个选择，说明候补没有座位，等用户主动决定。'
    },
    {
      original:"探索卓越 AI 产品体验——RICH 设计范式（04 会话）", url:"https://mp.weixin.qq.com/s?__biz=MzI1MDgwODUwNg%3D%3D&mid=2247487080&idx=1&sn=e798eee1c5d11ec2e332bc359f2c9cb2",
      topic:'会话', question:'提交后迟迟没有结果，该怎么说？',
      exercise:'告诉用户结果还在核对中。提供查询入口，避免引导用户重复提交。'
    },
    {
      original:"探索卓越 AI 产品体验 —— RICH 设计范式（05 混合界面）", url:"https://mp.weixin.qq.com/s?__biz=MzI1MDgwODUwNg%3D%3D&mid=2247487092&idx=1&sn=790b9bd8f4498a8364a8c44ffac08100",
      topic:'混合界面', question:'哪些信息更适合直接放在卡片里？',
      exercise:'并列显示两场的时间、余位和操作。用一句话解释候补规则，让用户随时查回。'
    }
  ];
  const series={
    id:'rich', type:'交互范式', label:'RICH 设计范式 · 5 篇',
    title:'AI 产品一定要有聊天框吗？',
    note:'用工作坊报名做练习。什么时候该追问，什么时候让用户直接选？',
    action:'试做报名流程', practice:'/practice?case=enroll&step=3',
    task:'把“已选场次”“已报名”“候补中”分别写成一句反馈。让同伴读完后回答，自己是否已经拿到了座位。',
    reference:['Ant Design X 设计指南','https://x.ant.design/docs/spec/introduce-cn/']
  };
  const articles=[
    {
      original:"商家端PC Agent框架重构：从“对话问答”到“任务闭环”", url:"https://mp.weixin.qq.com/s?__biz=MzkxMDUxOTYyMA%3D%3D&mid=2247493897&idx=1&sn=d71b0537e8c68a4e1b720dac3f0b8ca8",
      id:'merchant', type:'产品设计', label:'商家端 PC Agent',
      guide:'把商家的“帮我改一下库存”拆开看。助手要先确认具体商品和数量，再说明改动范围。用户说“可以”以后，页面还需要提供一条能重新查到的记录。',
      example:'网络中断时，可以显示“已提交，正在核对库存”，保留商品和数量，提供“查询结果”。查到库存已经更新，就直接展示新值和操作时间。',
      title:'商家端 Agent 怎样把事办完？',
      note:'从一句“已处理”追到真实的业务记录，找出用户能确认结果的地方。',
      task:'在报名模拟里试一次提交超时。先核对报名记录，再判断能否重试。核对前后，提交次数应该相同。',
      action:'核对报名结果', practice:'/practice?case=enroll&step=6', skill:'kubai-loading-states'
    },
    {
      original:"一句话点外卖：AI时代的智能语音点餐实践", url:"https://mp.weixin.qq.com/s?__biz=MzkxMDUxOTYyMA%3D%3D&mid=2247493748&idx=1&sn=b89074aa4939b3e46126b8888640726d",
      id:'voice', type:'产品设计', label:'智能语音点餐',
      guide:'一句“再来一份”可能指刚点的菜，也可能指上次的整份订单。设计语音点餐时，先标出哪一步会改变数量、价格或收货地址。让用户在这些节点看见系统的理解，并有机会纠正。',
      example:'购物车里有面和饮料时，可以追问“想加一份面，还是一杯饮料？”选完后更新购物车数量和总价，付款仍由用户确认。',
      title:'一句话点外卖，什么时候需要再问一句？',
      note:'“再来一份”指的是哪道菜？把语音输入、意图确认和下单分开设计。',
      task:'看一次聆听动效，补写“正在听”“没听清”和“等你确认”三句反馈。关掉动画后，再检查每一句能否让用户知道下一步。',
      action:'观察语音反馈', practice:'/motion#0', skill:'kubai-agent-loaders'
    },
    {
      original:"从圆到数智流体：阿里妈妈AI时代下的品牌语言进化", url:"https://mp.weixin.qq.com/s?__biz=MzI5NDI3MDI0NQ%3D%3D&mid=2247537892&idx=1&sn=29ac59fb85b1e5b0ca10c8311789c3a3",
      id:'brand', type:'视觉设计', label:'阿里妈妈 · 品牌语言',
      guide:'研究动态品牌，可以截取开始、变化最大和结束三个时刻，分别观察轮廓、颜色和重心。再拿掉动态效果，看看静态画面还留下哪些能被认出来的特征。',
      example:'以剪纸课为例，花瓣可以从折叠到舒展，但纸白背景、墨绿标题和剪纸轮廓要保留。切到减少动态效果时，直接呈现舒展后的花形。',
      title:'品牌图形动起来，什么应该保持不变？',
      note:'从轮廓、配色和运动节奏中，找出让用户一眼认出品牌的线索。',
      task:'对照两张纸艺课海报，把给定的品牌约束和可自由变化的颜色分开。设想剪纸花展开的瞬间，哪一帧最能保留识别度？',
      action:'对比品牌配色', practice:'/practice?case=visual&step=2', skill:'brand-visual-language'
    },
    {
      original:"如何让AI搞定一场活动KV", url:"https://mp.weixin.qq.com/s?__biz=MzkyODY4MTMyMw%3D%3D&mid=2247484602&idx=1&sn=34ebda594187836a6d211546edd9a784",
      id:'key-visual', type:'视觉设计', label:'活动 KV',
      guide:'活动主视觉常要同时出现在群聊缩略图和报名页头图里。先画两种尺寸的裁切框，标出交集。把主体放在安全区，给活动名和时间保留足够的背景。',
      example:'为纸艺拼贴课画一朵剪纸花，让花心位于右侧，左侧留出纸白区域。生成无字底图后再排课程名与日期，检查缩小时最先读到的内容。',
      title:'做活动主视觉，先画主体还是先留位置？',
      note:'从海报缩略图倒推构图，给活动名称和时间留出清楚的阅读空间。',
      task:'为纸艺课写一份无字主视觉提示词，明确主体、留白位置和禁用元素。把标题放回草图，检查最重要的字是否压住主体。',
      action:'写主视觉提示词', practice:'/practice?case=visual&step=4'
    },
    {
      original:"当设计经验开始自我进化：TaoDesign 的探索与实践", url:"https://mp.weixin.qq.com/s?__biz=MzAxNDEwNjk5OQ%3D%3D&mid=2650547166&idx=1&sn=bde8139cdeb253d696b9aa289b06ac96",
      id:'taodesign', type:'设计工作流', label:'TaoDesign',
      guide:'把评审意见写成可复用的规则时，最容易遗漏的是适用范围。记录触发条件、可观察的证据和例外，再用一个不同场景测试它，看看会不会误判。',
      example:'“满员时检查报名按钮”适用于能直接提交报名的页面。如果海报只引导用户查看场次，就不能因为它没写“加入候补”而判断有错。',
      title:'怎样把设计经验留给下一次任务？',
      note:'一条反复出现的评审意见，怎样才能变成下一次也用得上的检查项？',
      task:'挑一条常见的提交问题，写清何时检查、要看什么证据、怎样判断通过。再给出一个不应触发这条检查的反例。',
      action:'学写 Skill', practice:'/learn?path=skill&lesson=19'
    },
    {
      original:"Vibe Designing Playbook: 面向 Agent 时代的设计指南", url:"https://mp.weixin.qq.com/s?__biz=MzUxODg1NDI1NA%3D%3D&mid=2247649223&idx=1&sn=21e1210c3f761a3740155ddacb37df33",
      id:'playbook', type:'设计工作流', label:'Vibe Designing Playbook',
      guide:'交给 Agent 的设计稿可以配上一段简短的行为说明。用一个具体的操作串起初始状态、用户动作、系统反馈和恢复方式。把下游可以改动的部分也写清楚。',
      example:'把“优化报名体验”改成“只调整提交区。请求超时后保留所选场次，提供查询入口。查到已报名就显示记录，不再允许重复提交。”',
      title:'怎么让 Agent 看懂设计要求？',
      note:'把一句“页面要清楚”改写成能逐项检查的交付条件。',
      task:'给报名页写一份交接说明，明确哪些状态允许提交、超时后如何恢复、什么情况下需要人工确认。用一个失败场景检验它。',
      action:'写一份交接说明', practice:'/learn?path=workflow&lesson=17',
      reference:['设计指南仓库','https://github.com/Alibaba-Cloud-Design/vibe-designing-playbook']
    },
    {
      original:"阿里云设计揭秘如何用AI开启体验度量新时代", url:"https://mp.weixin.qq.com/s?__biz=MzUxODg1NDI1NA%3D%3D&mid=2247648237&idx=1&sn=0bd629b611abbc2344cce9ca558477fd",
      id:'measure', type:'体验研究', label:'阿里云设计 · 体验度量',
      guide:'做体验度量前，先写清楚一次任务怎样才算完成。按钮点击、成功提示和数据真正更新分别回答不同的问题。选取可核对的结果，记录失败发生在哪一步。',
      example:'给客户重新分配负责人时，先记录原负责人，提交后重新打开详情。如果提示“分配成功”，名字却没有改变，就保留两处证据，进一步排查保存或刷新环节。',
      title:'AI 说体验好，证据在哪里？',
      note:'界面显示成功，重新打开后，数据真的变了吗？',
      task:'为一次负责人变更记录两份证据，先看提交反馈，再重新进入详情核对结果。两者不一致时，把复现步骤记下来。',
      action:'练习体验走查', practice:'/learn?path=workflow&lesson=15',
      reference:['体验评估工具仓库','https://github.com/Alibaba-Cloud-Design/ues-evaluation-suite']
    }
  ];

  const entries=[series,...articles];
  const categories=['全部','产品设计','交互范式','视觉设计','设计工作流','体验研究'];
  const chaptersText=chapters.map(part=>[part.original,part.topic,part.question,part.exercise].join(' ')).join(' ');
  for (const item of entries) {
    item.href='/insights?read='+item.id;
    item.keywords=[item.label,item.task,item.action,item===series?chaptersText:item.original].join(' ');
  }
  window.designInsights=entries;

  function illustration(id) {
    const shapes=[];
    for (let index=0;index<16;index++) {
      const angle=index*11.25;
      const amplitude=6+43*Math.abs(Math.sin(index*.48));
      const shape={
        merchant:`<rect x="${27+index*2}" y="${32+index*2}" width="112" height="46" rx="8"/>`,
        voice:`<rect x="${24+index*10}" y="${70-amplitude}" width="4" rx="2" height="${2*amplitude}" fill="currentColor"/>`,
        brand:`<ellipse cx="100" cy="44" rx="21" ry="36" transform="rotate(${angle*2} 100 70)"/>`,
        'key-visual':`<rect x="48" y="18" width="104" height="104" transform="rotate(${index*4} 100 70)"/>`,
        taodesign:`<path d="M${index*10} 120l26 -53 24 27 30 -70"/>`,
        playbook:`<ellipse cx="100" cy="70" rx="${33+index*2.9}" ry="31" transform="rotate(${angle} 100 70)"/>`,
        measure:`<path d="M0 ${70+index*3} Q55 ${15-index*2} 98 70 T200 ${index*5+30}"/>`
      };
      shapes.push(shape[id]);
    }
    return `<svg class="insight-art ${id}" viewBox="0 0 200 140" aria-hidden="true">
      <g stroke="currentColor" stroke-width="1.7" fill="none">${shapes.join('')}</g></svg>`;
  }

  function wave() {
    const curves=Array.from({length:47},(_,index)=>
      `<path d="M-15 ${45+index*4} C100 ${20+index*6} 134 ${375-index*8} 237 ${155-index*2} S377 ${-126+index*9} 556 ${225-index*4}"/>`);
    return `<svg class="insight-wave" viewBox="0 0 530 270" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <defs><linearGradient id="insight-ink"><stop offset="0"/><stop offset=".45"/><stop offset="1"/></linearGradient></defs>
      <g stroke="url(#insight-ink)" stroke-width="1.5" fill="none">${curves.join('')}</g></svg>`;
  }

  function external(url,label) {
    return `<a href="${url.replaceAll('&','&amp;')}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`;
  }
  function practice(item) {
    return `<a href="${item.practice.replaceAll('&','&amp;')}" data-boardui="button" data-variant="primary">${item.action} →</a>`;
  }
  if (picks) {
    const featured=[series,...articles.filter(item=>['playbook','measure'].includes(item.id))];
    picks.innerHTML=`<div class="insight-heading">
      <h2 class="text-title-3-semibold">AI 设计洞察</h2>
      <a href="/insights" class="text-body-2-medium">查看全部文章 →</a></div>
      <div class="insight-strip">${featured.map(item=>`<a href="${item.href}">
        ${item===series?wave():illustration(item.id)}
        <div><small class="text-caption-1-medium">${item.label}</small>
        <strong class="text-body-medium">${item.title}</strong></div></a>`).join('')}</div>`;
    return;
  }

  const search=document.getElementById('query');
  const detail=document.getElementById('insight-detail');
  const params=new URLSearchParams(location.search);
  const category=categories.includes(params.get('type'))?params.get('type'):'全部';
  const current=entries.find(item=>item.id===params.get('read'));
  search.value=(params.get('q')||'').slice(0,120);

  function destination(type,read) {
    const target=new URLSearchParams();
    if (read) target.set('read',read);
    if (type!=='全部') target.set('type',type);
    if (search.value.trim()) target.set('q',search.value.trim());
    return '/insights'+(target.size?'?'+target:'');
  }

  function showDetail(item) {
    search.closest('label').hidden=search.hidden=list.hidden=true;
    detail.hidden=false;
    document.title=item.title+' · AI 设计洞察 · RainDesign';
    const related=item.reference?external(item.reference[1],item.reference[0]):
      item.skill?`<a href="/skills#${item.skill}">查看相关 Skill →</a>`:'';
    const copyButton=label=>`<button type="button" data-boardui="button" data-variant="ghost" aria-label="复制${label}链接">复制链接</button>`;
    const reading=item===series?chapters.map((part,index)=>`<section class="insight-chapter">
      <small class="text-caption-1-semibold">0${index+1}　${part.topic}</small>
      <h2 class="text-title-3-semibold">${part.question}</h2>
      <p class="text-body-regular">${part.exercise}</p>
      <div class="insight-source">${external(part.url,'阅读第 '+(index+1)+' 篇原文')}${copyButton('第 '+(index+1)+' 篇原文')}</div>
    </section>`).join(''):
      `<section class="insight-chapter">
        <small class="text-caption-1-semibold">RainDesign · 阅读思路</small>
        <p class="text-body-regular">${item.guide}</p>
        <h2 class="text-title-3-semibold">举个例子</h2>
        <p class="text-body-regular">${item.example}</p>
        <div class="insight-source">${external(item.url,item.original)}${copyButton('微信原文')}</div>
      </section>`;
    detail.innerHTML=`<a class="insight-return text-body-2-medium">← 返回文章列表</a>
      <div class="insight-meta text-caption-1-medium">${item.type}　/　${item.label}</div>
      <h1 class="text-title-1-semibold">${item.title}</h1>
      <p class="text-body-regular">${item.note}</p>
      <div class="insight-split"><div>${reading}</div>
        <aside><small class="text-caption-1-semibold">RainDesign · 延伸练习</small>
          ${item===series?`<h2 class="text-title-3-semibold">下午还有位置吗？</h2>
            <p>下午场已满。可以加入候补，但还没有座位。</p>
            <dl><dt>上午　10:00 – 11:30</dt><dd>余 1 位</dd><dt>下午　14:00 – 15:30</dt><dd>已满</dd></dl>`:''}
          <p class="text-body-regular">${item.task}</p>
          <div class="insight-actions">${practice(item)}${related}</div>
        </aside></div>
      <p class="insight-footnote text-body-2-regular">导读与练习由 RainDesign 编写。微信原文在新窗口打开，若提示验证，请在微信内阅读。</p>`;
    detail.querySelector('.insight-return').href=destination(category);
    for (const source of detail.querySelectorAll('.insight-source')) {
      const button=source.querySelector('button');
      const url=source.querySelector('a').href;
      const status=document.createElement('span');
      status.setAttribute('role','status');
      source.append(status);
      button.onclick=async()=>{
        try {
          await navigator.clipboard.writeText(url);
          status.textContent='已复制';
        } catch {
          status.textContent=url;
          window.getSelection().selectAllChildren(status);
        }
      };
    }
  }

  if (current) return showDetail(current);

  const tabs=document.getElementById('insight-topics');
  const rows=document.getElementById('insight-rows');
  tabs.innerHTML=categories.map(type=>`<a ${category===type?'aria-current="page"':''}>${type}</a>`).join('');
  rows.innerHTML=`<section class="insight-lead">
    <div><small class="text-caption-1-semibold">专题阅读　/　${series.label}</small>
      <h2 class="text-title-1-semibold">${series.title}</h2>
      <p class="text-body-regular">${series.note}</p>
      <div class="insight-actions"><a data-read="rich" data-boardui="button" data-variant="primary">阅读专题 →</a>
        <a href="/practice?case=enroll&amp;step=3" data-boardui="button" data-variant="secondary">试做报名流程</a></div>
    </div>${wave()}</section>`+
    articles.map(item=>`<article class="insight-row">
      <a data-read="${item.id}">${illustration(item.id)}<div>
        <small class="text-caption-1-medium">${item.type}　/　微信文章</small>
        <h2 class="text-title-3-semibold">${item.original}</h2>
        <p class="text-body-2-regular">${item.title}</p>
      </div></a><div class="insight-original text-body-2-medium">${external(item.url,'阅读原文')}</div>
    </article>`).join('');

  function filter() {
    const words=search.value.trim().toLowerCase().split(/\s+/);
    for (const tab of tabs.children) tab.href=destination(tab.textContent);
    let count=0;
    for (const [index,item] of entries.entries()) {
      const row=rows.children[index];
      const content=[item.title,item.type,item.note,item.keywords].join(' ').toLowerCase();
      row.hidden=(category!=='全部' && category!==item.type) || !words.every(word=>content.includes(word));
      row.querySelector('[data-read]').href=destination(category,item.id);
      if (!row.hidden) count+=item===series?chapters.length:1;
    }
    document.getElementById('insight-count').textContent=count+' 篇文章'+(rows.firstElementChild.hidden?'':'，含 1 个系列专题');
    document.getElementById('insight-empty').hidden=count>0;
  }
  search.oninput=()=>{
    history.replaceState(null,'',destination(category));
    filter();
  };
  document.addEventListener('keydown',event=>{
    if (event.key==='/' && !event.ctrlKey && !event.metaKey && !event.target.closest('input,textarea,select')) {
      event.preventDefault();
      (document.querySelector('#board-search input')||search).focus();
    }
  });
  filter();
})();
