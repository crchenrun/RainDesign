const lessonGuide = (()=>{
  const paths = {
    workflow: {label:'设计工作流', title:'按步骤找方法', related:['看实战案例','/learn?path=examples']},
    tools: {label:'AI 工具', title:'工具怎么搭配使用？', ids:[6,7,10,12,15], related:['查看设计工具收藏','/?collection=library&category=设计工具与动效']},
    prompt: {label:'写提示词', title:'不同任务怎么写？', ids:[3,5,11,14], related:['看效果与提示词','/prompts']},
    skill: {label:'Skills', title:'自己写一个 Skill', ids:[19,20], related:['下载示例 SKILL.md','/example-skill.md']},
  };
  const dashboard='/studies?id=dashboard&step=';
  const assistant='/studies?id=assistant&step=';
  const membership='/studies?id=membership&step=';
  const references=[
    ['后台 指标 列表','从一个指标追到一条需要处理的记录。','看后台总览',dashboard+1],
    ['用户研究 访谈','分清谁发现问题、谁能决定下一步。','查用户研究资料','/?collection=library&category=体验与研究'],
    ['AI 提示词','检查示例有没有写清使用者和权限。','看需求输入示例',assistant+1],
    ['用户研究 反馈','找出每条判断的原始依据，把推测单列。','看如何核对依据',assistant+3],
    ['报名 表单 确认','试试提交超时后怎么查结果。','看提示词与效果图','/prompts'],
    ['设计工具 原型','挑一个工具，先确认它能交付什么。',...paths.tools.related],
    ['后台 表格 筛选','比较两种列表，记录能借用的操作和适用条件。','看订单列表',dashboard+3],
    ['后台 列表 详情','列出定位一名客户和决定是否指派必需的字段。','拆解表格与操作列',dashboard+3],
    ['表单 超时 重试','对比明确失败和结果未知时可用的操作。','看会员领取结果',membership+3],
    ['设计系统 组件库','对照组件的默认、禁用和等待状态。','查设计系统','/?collection=library&category=设计系统'],
    ['封面 提示词','对照构图描述和画面，检查第一眼能否看懂动作。','看提示词与效果图','/prompts'],
    ['后台 原型 筛选','先验证能否从概览进入明细，再做视觉细节。','试走后台流程',dashboard+1],
    ['表单 确认 状态','观察提交前的确认、返回和提交后的反馈。','看领取确认',membership+2],
    ['后台 筛选 详情','只改一处操作，检查原筛选与选中项是否保留。','对照列表操作',dashboard+3],
    ['提交 失败 重试','写下每次提交的次数和结果，核对是否重复。','看结果反馈',membership+3],
    ['无障碍 键盘','用键盘走完一次流程，记录焦点在哪里中断。','试走确认流程',membership+2],
    ['设计规范 交付','把复现失败所需的条件写给下一位设计师。','看流程编排',dashboard+3],
    ['AI 资料来源','逐条对照原文，把缺少证据的结论标出来。','看结果核对',assistant+3],
    ['Skill 工作流','找出稳定的检查步骤，写一个不应触发的请求。',...paths.skill.related],
    ['报名 表单 确认','把指派换成报名，验证哪些检查需要改写。',...paths.skill.related],
  ];
  const entries=references.map(([query,focus,label,url],index)=>({id:index+1,query,focus,link:[label,url]}));
  function current() {
    const params=new URLSearchParams(location.search);
    const entry=entries.find(item=>item.id===Number(params.get('lesson')));
    if (!entry) return null;
    const requested=params.get('path');
    const path=Object.hasOwn(paths,requested) && paths[requested].ids?.includes(entry.id) ? requested : 'workflow';
    const suffix='path='+path+'&lesson='+entry.id;
    return {...entry,path,suffix,href:'/learn?'+suffix};
  }
  const progressKey='raindesign.design-course.';
  function completed(id) {
    try {return localStorage.getItem(progressKey+id)==='done';}
    catch {return false;}
  }
  function progress(lessons) {
    const remaining=lessons.filter(item=>!completed(item.id));
    let last,previousPath;
    try {
      last=Number(localStorage.getItem(progressKey+'last'));
      previousPath=localStorage.getItem(progressKey+'path');
    } catch {return null;}
    const count=lessons.length-remaining.length;
    const ids=Object.hasOwn(paths,previousPath) ? paths[previousPath].ids : null;
    const onPath=ids?.includes(last) && ids.slice(ids.indexOf(last)).find(id=>!completed(id));
    const resume=onPath || remaining.find(item=>item.id>=last)?.id || remaining[0]?.id;
    const href='/learn?path='+(onPath?previousPath:'workflow')+'&lesson='+(resume || 1);
    return {count,started:Boolean(last || count),resume,href};
  }
  const kitPaths={tools:'tools',skills:'skill',prompts:'prompt',cases:'examples'};
  function section(params) {
    const path=params.get('path');
    if (path==='guide' || path==='examples' || Object.hasOwn(paths,path)) return path;
    const kit=params.get('kit');
    return !params.has('lesson') && Object.hasOwn(kitPaths,kit)?kitPaths[kit]:'workflow';
  }
  return {paths,entries,current,progressKey,completed,progress,kitPaths,section};
})();
