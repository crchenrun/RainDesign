'use strict';

const visualStudies={
  'press-shelf':{
    source:'Stripe Press',url:'https://stripe.press/',type:'网站设计',topic:'品牌视觉',
    title:'把下一步藏在封面后面，读者还找得到吗？',skill:'brand-visual-language',
    insight:'Stripe Press 把每本书作为浏览入口，翻书和查阅详情是不同的动作。把这个思路用在课程上，封面负责吸引，详情负责选课。',
    test:'切换到「看场次」，检查是否还认得原来的封面，以及周六满员后能否直接看到另一个选择。',
    steps:['三本课册共用书脊、标题线和编号，靠花形和纸色区分主题。','展开中间一本，封面缩到左侧，右侧留给场次。已满的场次仍然可见。'],
    prompt:'为[课程名称]设计一组课册封面和展开页。封面共用标题基线，改变主题图案。展开时保留所选封面，列出周六已满、周日余 2 位。给出两种窄屏布局，并说明怎样返回书架。',
    views:['看书架','看场次'],links:[['制作报名页','/ai#garden-practice'],['复用课程模板','/ai#garden-resources']],
    draw:shelfPrint
  },
  'linear-board':{
    source:'Linear',url:'https://linear.app/docs/board-layout',type:'产品界面',topic:'界面设计',
    title:'切换列表和看板，怎样跟住同一条记录？',skill:'kubai-crowded-layouts',
    insight:'Linear 支持在列表和看板间切换，看板默认按状态分组。练习把同一批报名记录排两次，看看哪些线索能让你找回目标。',
    test:'记住候补列里的 04 号。切换到列表，核对它的编号和状态，再切回看板数一数候补人数。',
    steps:['先看每列总数，确认还有两人在等。卡片保留编号和场次。','切到列表，04 号换了位置，选中边框、编号和候补文字仍然保留。'],
    prompt:'为[课程名称]做报名管理页。看板按状态分列，列表按编号排序。用同一份数据渲染两种视图，切换时保留选中记录及筛选条件。用编号、边框和文字标明选中状态，检查各组人数合计。',
    views:['按状态分列','按编号排列'],links:[['试做课程看板','/ai#dashboard'],['复用看板模板','/ai#dashboard-resources']],
    draw:rosterPrint
  },
  'dear-data':{
    source:'Dear Data',url:'https://www.dear-data.com/theproject',type:'设计师作品',topic:'品牌视觉',
    title:'没有坐标轴，读者能读懂这一周吗？',skill:'visual-design-foundations',
    insight:'Giorgia Lupi 和 Stefanie Posavec 用一年互寄手绘数据明信片。正面呈现观察，背面写读图方法。这里改用纸艺课一周的咨询记录。',
    test:'先找花瓣最多的一天，再翻到背面。周三咨询总量最多，但问候补最多的是周五。你能从形状看出来吗？',
    steps:['一朵花代表一天，一瓣代表一封来信。尖瓣表示问候补，圆瓣表示问材料。','翻面核对图例和每天的数量。把颜色遮住，检查两种形状还能不能分清。'],
    prompt:'把[课程名称]一周的咨询做成明信片。正面每天一朵花，尖瓣代表候补，圆瓣代表材料，每瓣一封。背面给出图例与每日数量。只使用我提供的记录，缺失天数标为未知，并逐日核算。',
    views:['看正面','翻看图例'],links:[['试做纸艺海报','/ai#garden-practice'],['练习视觉取舍','/ai#judgment']],
    draw:letterPrint
  }
};

function studyPrint(item,view) {
  const style=getComputedStyle(document.body);
  const color=(name,fallback)=>style.getPropertyValue('--color-'+name).trim()||fallback;
  const ink=color('text-primary',style.getPropertyValue('--ink').trim());
  const paper=color('background-primary-default','Canvas');
  const hues=[1,2,3,4,5].map(index=>color('chart-'+index,ink));
  const drawing=item.draw(view,{ink,paper,hues});
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 244" width="1200" height="732" role="img" aria-label="${item.title} · ${item.views[view]}" font-family="system-ui,sans-serif" fill="${ink}"><title>RainDesign · ${item.views[view]} · 纸艺课模拟数据</title><rect width="400" height="244" fill="${paper}"/>${drawing}</svg>`;
}

function petals(pointed,round,colors) {
  return Array.from({length:pointed+round},(_,index)=>{
    const shape=index<pointed?'M0 0Q-13 -17 0 -41Q13 -17 0 0':'M0 0C-39 -54 39 -54 0 0';
    return `<path transform="rotate(${index*360/(pointed+round)})" d="${shape}" fill="${colors[Number(index>=pointed)]}"/>`;
  }).join('');
}

function shelfPrint(view,{ink,paper,hues}) {
  const [teal,lime,pink,sky,violet]=hues;
  function cover(index,left,top,angle) {
    const background=[sky,lime,pink][index];
    return `<g transform="translate(${left} ${top}) rotate(${angle} 54 79)">
      <rect x="3" y="6" width="108" height="158" opacity=".16"/>
      <path d="M0 0H108V162H4L0 158Z"/><rect y="3" width="107" height="157" fill="${paper}"/>
      <rect width="108" height="157" fill="${background}"/><path d="M6 0V157M12 33H100" stroke="${ink}" opacity=".5"/>
      <text x="12" y="25" font-size="15" font-weight="700">${['折纸','纸上花园','剪影'][index]}</text>
      <g transform="translate(57 84) rotate(${index*17})">${petals([6,0,9][index],[0,9,0][index],[ink,violet])}<circle r="11" fill="${[teal,pink,paper][index]}"/></g>
      <text x="12" y="147" font-size="9">Paper Club</text><text x="86" y="147" font-size="10">0${index+1}</text></g>`;
  }
  const back=`<rect width="400" height="244" fill="${violet}" opacity=".24"/>`;
  if (!view) return back+cover(0,31,48,-10)+cover(2,260,46,10)+cover(1,146,27,0);
  return back+`<rect x="30" y="24" width="340" height="196" rx="3" fill="${paper}"/>`+cover(1,48,40,0)+
    `<text x="186" y="68" font-size="21" font-weight="700">纸上花园</text><text x="186" y="90" font-size="11">拼贴体验课　90 分钟</text>
    <path d="M186 112H349M186 154H349" stroke="${ink}" opacity=".3"/>
    <g font-size="13"><text x="186" y="137">周六　10:00</text><text x="300" y="137">已满</text>
    <text x="186" y="181">周日　14:00</text><rect x="292" y="164" width="56" height="24" rx="12" fill="${lime}"/><text x="300" y="181">余 2 位</text></g>`;
}

function rosterPrint(view,{ink,paper,hues}) {
  const groups=['待确认','已报名','候补'];
  const rows=[1,0,1,2,0,2];
  const counts=[0,0,0];
  const tags=[hues[3],hues[1],hues[2]];
  const headings=groups.map((label,index)=>`<g transform="translate(${20+index*124} 69)"><circle r="4" fill="${tags[index]}"/><text x="11" y="4" font-size="12">${label}　${rows.filter(group=>group===index).length}</text></g>`);
  const cards=rows.map((group,index)=>{
    const left=view?15:15+group*124;
    const top=view?48+index*31:86+counts[group]++*68;
    const selected=index===3;
    return `<g transform="translate(${left} ${top})">
      <rect width="${view?370:118}" height="${view?28:62}" rx="6" fill="${paper}" fill-opacity="${selected?0.2:0.08}" stroke="${selected?tags[group]:'none'}" stroke-width="2"/>
      <text x="11" y="19" font-size="13" font-weight="600">No. 0${index+1}</text>
      <text x="${view?122:11}" y="${view?19:46}" font-size="12">${index%2?'周日 14:00':'周六 10:00'}</text>
      ${view?`<text x="290" y="19" font-size="12" fill="${tags[group]}">${groups[group]}</text>`:''}</g>`;
  });
  return `<rect width="400" height="244" fill="${ink}"/><g fill="${paper}"><text x="16" y="31" font-size="16" font-weight="600">纸上花园　/　报名记录</text><text x="344" y="30" font-size="12">6 人</text>${view?'':headings.join('')}${cards.join('')}</g>`;
}

function letterPrint(view,{ink,paper,hues}) {
  const letters=[[1,3],[2,4],[3,7],[0,5],[6,2],[2,3],[1,2]];
  const colors=[ink,hues[2]];
  const stamp=`<rect width="400" height="244" fill="${hues[1]}" opacity=".25"/><rect x="14" y="14" width="372" height="216" fill="${paper}"/><text x="32" y="45" font-size="16" font-weight="600">一周来信</text>`;
  const key=view?`<g font-size="12"><g transform="translate(54 115) scale(.7)">${petals(1,0,colors)}</g><text x="76" y="107">问候补</text>
    <g transform="translate(54 165) scale(.7)">${petals(0,1,colors)}</g><text x="76" y="157">问材料</text>
    <text x="32" y="200">一瓣一封信</text><text x="206" y="45">星期　　 候补　　 材料</text></g>`:'';
  return stamp+key+letters.map(([waitlist,materials],index)=>{
    const day='一二三四五六日'[index];
    if (view) return `<g transform="translate(212 ${70+index*23})" font-size="13"><text>${day}</text><text x="60">${waitlist}</text><text x="122">${materials}</text></g>`;
    const left=index<4?68+index*87:112+(index-4)*87;
    return `<g transform="translate(${left} ${index<4?97:178})"><g transform="rotate(${index*34}) scale(.88)">${petals(waitlist,materials,colors)}</g>
      <circle r="11" fill="${hues[1]}"/><text font-size="11" y="4" text-anchor="middle">${day}</text></g>`;
  }).join('');
}

function setupVisualStudy(item,preview) {
  const art=preview.querySelector('.visual-study');
  const controls=element('div',null,'print-tools');
  controls.setAttribute('role','group');
  controls.setAttribute('aria-label','对照两种设计');
  const buttons=item.views.map((label,index)=>{
    const button=readingButton(element('button',label),'secondary');
    button.setAttribute('aria-pressed',String(index===0));
    button.onclick=()=>{
      art.innerHTML=studyPrint(item,index);
      for (const choice of buttons) choice.setAttribute('aria-pressed',String(choice===button));
    };
    return button;
  });
  const save=readingButton(element('button','下载当前 SVG'),'ghost');
  save.onclick=()=>{
    const svg=art.querySelector('svg');
    downloadDesign(svg.querySelector('title').textContent,'svg',new XMLSerializer().serializeToString(svg),'image/svg+xml');
  };
  controls.append(...buttons,save);
  preview.append(controls);
  preview.dispatchEvent(new Event('rd:entries'));
}
