const easeOut = 'cubic-bezier(.23,1,.32,1)';
const glide = 'cubic-bezier(.77,0,.175,1)';
const repeat = (count, draw) => Array.from({length:count}, (_, index) => draw(index)).join('');
const label = (left, top, value, size=15, color='#18181b', weight=500) =>
  `<text x="${left}" y="${top}" font-size="${size}" fill="${color}" font-weight="${weight}">${value}</text>`;
const box = (left, top, width, height, radius, fill) =>
  `<rect x="${left}" y="${top}" width="${width}" height="${height}" rx="${radius}" fill="${fill}"/>`;
const background = color => box(0,0,400,276,0,color);
const circle = (left, top, radius, fill) => `<circle cx="${left}" cy="${top}" r="${radius}" fill="${fill}"/>`;
const line = (path, color='#222', width=2) =>
  `<path d="${path}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
const gradient = (name, start, end) =>
  `<linearGradient id="${name}" x2="0" y2="1"><stop stop-color="${start}"/><stop offset="1" stop-color="${end}"/></linearGradient>`;
const cursor = '<g class="cursor paper"><path d="M0 0L9 27L14 16L26 12Z" stroke="white" stroke-width="2.5" stroke-linejoin="round" fill="#151519"/></g>';

const examples = [
  {
    title:'语音输入的呼吸光环', category:'AI 交互', duration:4800,
    note:'收音时光环跟随音量起伏，中心波形保持在原位。停顿时让波形收短，提示用户仍在聆听。这里用预设节奏模拟音量，不调用麦克风。',
    art:`<radialGradient id="halo"><stop stop-color="#13152b"/><stop offset=".44" stop-color="#1a2148"/>
      <stop offset=".62" stop-color="#514be3"/><stop offset=".74" stop-color="#8a91ff"/><stop offset="1" stop-color="#242095" stop-opacity="0"/></radialGradient>
      ${background('#0a0b15')}
      <g class="halo">${circle(200,128,106,'url(#halo)')}
      ${repeat(14,index=>`<ellipse cx="200" cy="128" rx="79" ry="67" fill="none" stroke="${index%2?'#c4cdff':'#76fffe'}" stroke-opacity=".45" transform="rotate(${index*9} 200 128)"/>`)}
      </g>
      ${[12,28,46,32,17].map((height,index)=>`<g class="sound">${box(169+index*14,128-height/2,6,height,3,'white')}</g>`).join('')}
      <text x="200" y="247" text-anchor="middle" font-size="14" fill="#e3e4fb" letter-spacing="2">正在聆听</text>`,
    animate(track) {
      track('.halo','transform',[0,.27,.53,.75,1],['scale(.91)','scale(1.07) rotate(40deg)','scale(.95) rotate(80deg)','scale(1.1) rotate(130deg)','scale(.91) rotate(180deg)'],'ease-in-out');
      track('.sound','transform',null,index=>Array.from({length:25},(_,step)=>
        'scaleY('+(step%24===0 ? .42 : .25+Math.abs(Math.sin(step*1.83+index*2.3)))+')'),'ease-in-out');
    },
  },
  {
    title:'从网格切到列表', category:'切换与排序', duration:4200,
    note:'先滑动选中底色，再把三块内容移动到对应行。颜色和顺序保持不变，方便用户找到切换前正在看的项目。',
    art:`${background('#f1f1f0')}
      <g class="paper">${box(84,40,232,196,22,'white')}</g>
      ${box(118,59,164,38,12,'#efeff0')}
      <g class="pill paper">${box(121,62,79,32,9,'white')}</g>
      ${repeat(4,index=>box(135+index%2*7,72+Math.floor(index/2)*7,5,5,1,'#161616'))}
      ${label(154,83,'网格',14)}
      ${line('M213 73h12m-12 5h12m-12 5h12')}${label(232,83,'列表',14)}
      ${['#ff8159','#b1a2fa','#92d5bf'].map((color,index)=>`<g class="tile">${box(104+index*66,115,60,99,6,color)}</g>`).join('')}
      <g transform="translate(182 90)">${cursor}</g>`,
    animate(track) {
      track('.cursor','transform',[0,.18,.22,.26,.56,.72,.76,.8,1],['none','translateX(70px)','translateX(70px) scale(.8)','translateX(70px)','translateX(70px)','none','scale(.8)','none','none'],glide);
      track('.pill','transform',[.22,.3,.76,.84],['none','translateX(79px)','translateX(79px)','none'],easeOut);
      track('.tile','transform',[.24,.36,.78,.90],index=>{
        const row = `translate(${66-index*66}px,${(index-1)*36}px) scale(3.2,.273)`;
        return ['none',row,row,'none'];
      },glide);
    },
  },
  {
    title:'消息叠放与展开', category:'状态反馈', duration:5200,
    note:'最新消息留在最上层，旧消息向下错开。展开时按时间顺序露出内容，收起后保留边缘，让人知道下面还有消息。',
    art:`${gradient('mist','#a39af6','#ffd4bc')}${background('url(#mist)')}
      <radialGradient id="pool"><stop stop-color="#edceff"/><stop offset="1" stop-color="#edceff" stop-opacity="0"/></radialGradient>
      ${circle(55,110,230,'url(#pool)')}
      ${['批注已同步','已加入灵感板','收到一条新评论'].map((title,index)=>`
        <g class="notice-card paper">${box(54,105,292,66,19,'#fffffff2')}
        ${circle(88,138,19,['#ffaf78','#9183ee','#151515'][index])}
        ${line(['M80 138l5 5 11-12','M80 138h16m-8-8v16','M80 132h16v10h-10l-5 4v-4h-1Z'][index],'white')}
        ${label(120,134,title,15,'#282431',600)}
        ${label(120,153,['动效标注 · 3 处','收藏夹 · 排版','这个过渡很自然'][index],13,'#65616d')}
        ${label(294,135,['5 分','2 分','刚刚'][index],12,'#787480')}</g>`).join('')}`,
    animate(track) {
      track('.notice-card','transform',[.14,.26,.66,.76],index=>{
        const closed = `translateY(${(1-index)*13}px) scale(${.84+.08*index})`;
        const open = `translateY(${(1-index)*76}px)`;
        return [closed,open,open,closed];
      },easeOut);
    },
  },
  {
    title:'相册翻页的前后景', category:'切换与排序', duration:5000,
    note:'前景照片向侧边移开，后面的照片同步放大。让两张照片的路径错开，可以在翻页时看清层级关系。',
    art:`${background('#edeae3')}${gradient('sky','#294770','#fabb98')}${gradient('lake','#89d0da','#fff3dc')}
      ${['sky','lake'].map((name,index)=>`
        <g class="photo paper">${box(116,32,168,212,7,'white')}
        ${box(124,40,152,171,2,'url(#'+name+')')}
        ${circle(index?226:168,index?99:122,index?26:18,index?'#fff6cf':'#ffcb95')}
        <path d="M124 158L166 116L191 141L217 123L276 172V211H124Z" fill="${index?'#679d99':'#696087'}"/>
        <path d="M124 187Q177 178 212 154T276 148V211H124Z" fill="${index?'#1b5758':'#363353'}"/>
        <path d="M124 167Q190 175 222 191T276 197V211H124Z" fill="${index?'#11373c':'#171831'}"/>
        ${label(127,232,index?'Coast':'Dusk',13)}${label(242,232,'0'+(2-index),12,'#888')}</g>`).join('')}`,
    animate(track) {
      track('.photo','transform',[.15,.32,.65,.82],index=>{
        const start = index?'rotate(6deg)':'rotate(-9deg) scale(.95)';
        const end = index?'translate(101px,20px) rotate(12deg) scale(.78)':'translateX(-68px) rotate(-5deg)';
        return [start,end,end,start];
      },glide);
    },
  },
  {
    title:'下载进度与完成确认', category:'状态反馈', duration:4400,
    note:'让进度条直接填充按钮，完成后再切换图标和文案。固定按钮的尺寸，避免旁边的操作跟着移动。',
    art:`${background('#191a1b')}
      <defs><clipPath id="button-mask">${box(97,105,206,66,33,'white')}</clipPath></defs>
      ${box(97,105,206,66,33,'#393b3b')}
      <clipPath id="downloaded"><rect class="fill" x="97" y="105" width="206" height="66"/></clipPath>
      <g clip-path="url(#button-mask)"><g clip-path="url(#downloaded)">${box(97,105,206,66,0,'#c1fa6b')}</g></g>
      <g class="download">${line('M151 127v18m-7-7 7 7 7-7m-17 11h20','white',2.5)}${label(176,145,'下载文件',19,'white',600)}</g>
      <g class="progress">${label(171,145,'下载中',19,'white',600)}</g>
      <g clip-path="url(#downloaded)"><g class="progress">${label(171,145,'下载中',19,'#152312',600)}</g></g>
      <g class="success">${line('M152 139l7 7 14-16','#152312',3)}${label(185,145,'已保存',19,'#152312',600)}</g>
      ${label(148,199,'Archive.zip  ·  8 MB',12,'#b5b7b7')}`,
    animate(track) {
      const offsets = [.2,.48,.64,.88,.96];
      track('.fill','transform',offsets,['translateX(-206px)','translateX(-70px)','none','none','translateX(-206px)'],'ease-in-out');
      track('.progress','opacity',[.22,.26,.58,.64],[0,1,1,0]);
      track('.download','opacity',[.18,.23,.93,.98],[1,0,0,1]);
      track('.success','opacity',[.64,.7,.86,.9],[0,1,1,0]);
      track('.success','transform',[.64,.72],['translateY(6px)','none'],easeOut);
    },
  },
  {
    title:'拖动排序时自动让位', category:'切换与排序', duration:4600,
    note:'拖动项先抬起，跨过目标行中线后，其余项目依次让位。落下时恢复原尺寸，提示排序结束。',
    art:`${background('#eef0fa')}
      ${['界面设计','交互原型','用户研究'].map((title,index)=>`
        <g transform="translate(0 ${[63,121,5][index]})"><g class="task paper">
        ${box(77,52,246,52,13,'white')}${box(91,64,28,28,8,['#9e90ef','#ef933b','#4d74ff'][index])}
        ${line(['M98 71h14v14H98Zm0 5h14m-9 0v9','M100 71l12 7-12 7Z','M103 81a5 5 0 1 1 .1 0m4-1 5 5'][index],'white',1.7)}
        ${label(133,84,title,16)}${repeat(6,dot=>circle(295+dot%2*6,72+Math.floor(dot/2)*6,1.6,'#b5b5b9'))}
        </g></g>`).join('')}
      <g transform="translate(299 84)">${cursor}</g>`,
    animate(track) {
      const times = [.1,.16,.39,.45,.62,.68,.9,.96];
      const drag = ['none','scale(1.04) rotate(-3deg)','translateY(116px) scale(1.04) rotate(2deg)','translateY(116px)'];
      track('.task','transform',times,index=>index===2 ? [...drag,...drag.slice().reverse()] :
        ['none','none','translateY(-58px)','translateY(-58px)','translateY(-58px)','translateY(-58px)','none','none'],glide);
      track('.cursor','transform',times,['none','scale(.8)','translateY(116px) scale(.8)','translateY(116px)','translateY(116px)','translateY(116px) scale(.8)','scale(.8)','none'],glide);
    },
  },
  {
    title:'流式回复分组呈现', category:'AI 交互', duration:5600,
    note:'让短语依次出现，已读内容保持静止。长回复可以在标点处暂停一拍，减少逐字跳动对阅读的干扰。',
    art:`${background('#f5f5f4')}
      ${box(146,47,211,41,20,'#e0e0df')}${label(167,73,'怎么让切换更容易理解？',15)}
      <path d="M60 111Q62 126 77 128Q62 130 60 145Q58 130 43 128Q58 126 60 111Z" fill="#7452fc"/>
      ${['保留','一个参照物。','比如让','选中的标签','滑到新位置，','其余内容','原地更新。'].map((word,index)=>
        `<g class="phrase">${label([87,121,87,139,224,87,155][index],[134,134,165,165,165,196,196][index],word,17)}</g>`).join('')}`,
    animate(track) {
      track('.phrase','opacity',index=>[.18+index*.085,.24+index*.085,.91,.98],[0,1,1,0]);
    },
  },
  {
    title:'昼夜模式平滑切换', category:'切换与排序', duration:4800,
    note:'用开关滑块的位置表示当前模式。滑块移动时，太阳和月亮交替出现，背景跟随切换，给用户两种状态线索。',
    art:`${background('#f7eadb')}
      <g class="night">${background('#17203b')}</g>
      <defs><clipPath id="switch-mask">${box(105,89,190,98,49,'white')}</clipPath></defs>
      <g class="paper" clip-path="url(#switch-mask)">
        ${box(105,89,190,98,49,'#7ac7ff')}
        ${circle(228,155,18,'white')}${circle(259,153,30,'white')}${circle(285,165,31,'white')}
        <g class="night">${box(105,89,190,98,49,'#465797')}
        ${repeat(10,index=>circle(124+index*9,112+(index*33)%52,1+index%3*.65,'white'))}</g>
        <g class="knob paper">${circle(154,138,41,'#ffdb64')}
          <g class="night">${circle(154,138,41,'#fafaff')}${circle(141,121,9,'#e0e6f4')}${circle(165,152,13,'#e0e6f4')}${circle(174,124,5,'#e0e6f4')}</g>
        </g>
      </g>`,
    animate(track) {
      track('.night','opacity',[.19,.31,.69,.81],[0,1,1,0]);
      track('.knob','transform',[.19,.31,.69,.81],['none','translateX(92px)','translateX(92px)','none'],glide);
    },
  },
  {
    title:'录音回放的进度波形', category:'状态反馈', duration:6000,
    note:'保持波形轮廓不动，沿播放方向逐步点亮。高低起伏可以帮助用户在拖动时定位一段声音。这里仅模拟播放进度，示例没有声音。',
    art:`${gradient('audio','#ffd8bd','#fc8e69')}${background('url(#audio)')}
      <g class="paper">${box(47,83,306,110,24,'#fff9f3')}</g>
      ${circle(92,136,25,'#232124')}${box(85,127,5,18,2,'white')}${box(95,127,5,18,2,'white')}
      ${label(134,115,'语音备忘',14,'#322b28',600)}${label(284,115,'0:06',13,'#77655f')}
      <defs><g id="waveform">${repeat(48,index=>{
        const height = 5 + Math.abs(Math.sin(index*.354)*Math.cos(index*1.23))*38;
        return box(134+index*4,150-height/2,2.6,height,1.3,'currentColor');
      })}</g><clipPath id="elapsed"><rect class="elapsed" x="134" y="122" width="192" height="54"/></clipPath></defs>
      <use href="#waveform" color="#dfd7d3"/><use href="#waveform" color="#f56435" clip-path="url(#elapsed)"/>`,
    animate(track) {
      track('.elapsed','transform',[0,1],['translateX(-100%)','none']);
    },
  },
];

function animateExample(example, article) {
  const animations = [];
  example.animate((selector,property,timing,values,easing='linear')=>{
    article.querySelectorAll(selector).forEach((element,index)=>{
      const sequence = typeof values==='function' ? values(index) : values;
      const offsets = typeof timing==='function' ? timing(index) : timing;
      const frames = sequence.map((value,step)=>({offset:offsets?.[step] ?? step/(sequence.length-1),[property]:value,easing}));
      if (offsets && offsets[0]>0) frames.unshift({...frames[0],offset:0});
      if (offsets && offsets.at(-1)<1) frames.push({...frames.at(-1),offset:1});
      const animation = element.animate(frames,{duration:example.duration,iterations:Infinity});
      animation.pause();
      animation.currentTime = example.duration*.39;
      animations.push(animation);
    });
  });
  return animations;
}
