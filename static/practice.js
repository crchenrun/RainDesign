const get = id=>document.getElementById(id);
const put = (id,value)=>{get(id).textContent=value;};
const make = (tag,text)=>{
  const element=document.createElement(tag);
  element.textContent=text;
  return element;
};
const display = number=>String(number).padStart(2,'0');
let course;

async function copyText(id,text) {
  try {
    await navigator.clipboard.writeText(text);
    put(id,'已复制');
  } catch {
    const area=make('textarea',text);
    area.readOnly=true;
    area.setAttribute('aria-label','手动复制内容');
    get(id).after(area);
    area.select();
    area.onblur=()=>area.remove();
    put(id,'请手动复制选区');
  }
}

async function practice() {
  const requested=new URLSearchParams(location.search).get('case');
  if (showcaseMode) {
    const panels=Array.from(get('simulation').querySelectorAll('template[data-case]'));
    const panel=panels.find(item=>item.dataset.case===requested)||panels[0];
    get('simulation').replaceChildren(panel.content.cloneNode(true));
  }
  const search=Boolean(get('project'));
  const enroll=Boolean(get('enrollment'));
  const visual=Boolean(get('visual-lab'));
  const revision=Boolean(get('revision-lab'));
  if ((requested==='revision' && !revision) || (requested==='enroll' && !enroll) || (requested==='search' && !search) || (requested==='visual' && !visual)) {
    put('practice-status','当前服务尚未加载这个练习。请重新启动本机服务后刷新，或下载学员包离线练习。');
    return;
  }
  const tab=get(revision?'revision-tab':visual?'visual-tab':enroll?'enroll-tab':search?'search-tab':'assignment-tab');
  tab.setAttribute('aria-current','page');
  document.title=tab.textContent+' · RainDesign';
  const origin=lessonGuide.current();
  if (origin) {
    get('return-lesson').href=origin.href;
    put('return-lesson','← 回到练习 '+display(origin.id));
    for (const link of document.querySelectorAll('#exercise nav.tabs a')) {
      const url=new URL(link.href);
      url.searchParams.set('lesson',origin.id);
      url.searchParams.set('path',origin.path);
      link.href=url;
    }
  }
  course=await request('/api/lessons');
  const library=course.toolkit && typeof createToolkit==='function' ? createToolkit(course) : null;
  if (search||enroll||visual||revision) {
    const url=new URL(location.href);
    const position=Number(url.searchParams.get('step'))-1;
    const project=revision?course.revision:visual?course.visual:enroll?course.enrollment:course.project;
    const start=project.steps[position] ? position : 0;
    if(search)$('#project .line a').remove();
    const warn=event=>{event.preventDefault();event.returnValue=true;};
    const prefix=enroll?'E':'Q';
    const stepResources=(revision||visual)?null:library?.entry(get(enroll?'en-task':'task'),prefix+display(start+1));
    const options={
      initialStep:start,
      onStep(index) {
        stepResources?.(prefix+display(index+1));
        url.searchParams.set('step',index+1);
        history.replaceState(null,'',url);
      },
      onDirty(dirty) {
        if (dirty) window.addEventListener('beforeunload',warn);
        else window.removeEventListener('beforeunload',warn);
      },
    };
    if(revision)setupRevision(course,library,options);
    else if(visual)setupVisual(course,library,options);
    else {
      const setup=enroll?setupEnrollment:setupProject;
      setup(enroll?course:project,card=>window.open('/learn?lesson='+card.id,'_blank','noopener'),options);
    }
  } else {
    await import('/practice/assignment.js');
    const links=make('div','回顾课程');
    links.className='row';
    for (const [id,title] of [[9,'状态矩阵'],[13,'确认路径'],[15,'测试记录']]) {
      const link=make('a',display(id)+' '+title);
      link.href='/learn?lesson='+id;
      links.append(link);
    }
    $('#lab>div').append(links);
    library?.entry($('#lab>div'),'L09');
  }
  get('practice-status').hidden=true;
  get('simulation').hidden=false;
}
practice().catch(()=>put('practice-status','练习未能加载，请刷新重试。'+(showcaseMode?'':'也可以从课程目录下载离线学员包。')));
