const showcaseMode=document.documentElement.hasAttribute('data-showcase');
if (showcaseMode && location.pathname.endsWith('.html')) {
  const route=location.pathname==='/index.html'?'/':location.pathname.slice(0,-5);
  history.replaceState(history.state,'',route+location.search+location.hash);
}
const handbookOrigin=new URLSearchParams(location.search).get('from')==='handbook';

function returnToHandbook() {
  const navigation=window.navigation;
  const previous=navigation?.entries()[navigation.currentEntry.index-1];
  if (previous?.url===location.origin+'/resources') history.back();
  else location.replace('/resources');
}

(() => {
  const mount=document.querySelector('.site-navigation');
  const library=Boolean(document.getElementById('nav-all'));
  const page=location.pathname;
  const params=new URLSearchParams(location.search);
  const sections=[
    ['inspiration','找灵感',[
      ['/','每日精选'],['/discover?issue=all','全部灵感'],['/gallery','参考图库'],
      ['/motion','交互动效'],['/cases','设计案例'],['/tasks','按任务找'],
    ]],
    ['resources','查方法',[
      ['/insights','AI 设计洞察'],
      ['/resources','任务手册'],['/skills','设计 Skills'],['/resources#prompts','提示词'],
      ['/prompts','配图提示词'],['/resources#tools','设计工具'],['/resources#templates','设计模板'],
      ['/resources#files','学习资料'],['/resources#all','全部资源'],
    ]],
    ['ai','跟着做',[
      ['/ai','AI 设计课'],['/learn?path=workflow','设计工作流'],['/learn?path=examples','项目实战'],
      ['/learn?path=tools','选用 AI 工具'],['/learn?path=prompt','写提示词'],['/learn?path=skill','写 Skill'],
      ['/learn?path=guide','按主题选课'],
    ]],
  ];
  const collections=[
    ['/?collection=library','全部收藏'],['/?collection=library&favorite=true','特别关注'],['/?view=inbox','浏览器收件箱'],
  ];
  const projects=[['/projects','任务工作台'],['/boards','灵感板'],['/studies','设计专题'],['/knowledge','知识卡']];
  if (document.currentScript?.hasAttribute('data-editorial')) projects.push(['/editorial','日刊选稿']);
  if (showcaseMode) {
    sections[0][2]=sections[0][2].filter(([url])=>!['/gallery','/cases','/tasks'].includes(url));
  } else sections.push(['space','我的空间',[...collections,...projects]]);
  function destination() {
    if (library) return collections[0][0];
    if (page==='/practice') return '/learn?path=examples';
    if (page==='/learn') return '/learn?path='+lessonGuide.section(params);
    if (page==='/discover') return params.get('issue')==='all'?'/discover?issue=all':'/';
    return page==='/resources'?page+location.hash:page;
  }
  const initialTarget=destination();
  const current=sections.find(([,,entries])=>entries.some(([url])=>url===initialTarget))?.[0]
    || (page==='/resources'?'resources':'inspiration');
  function link([url,title]) {
    const anchor=document.createElement('a');
    anchor.href=url;
    anchor.textContent=title;
    return anchor;
  }

  const header=mount.parentElement;
  const standalone=header.matches('body > header');
  const title=document.createElement('div');
  title.className='section-title';
  if (standalone) {
    document.body.classList.add('standalone');
    header.querySelector('.brand').remove();
    header.classList.add('page-header');
  }
  header.prepend(title);
  const rail=document.getElementById('sidebar') || document.createElement('aside');
  if (!library) {
    rail.id='sidebar';
    rail.className='sidebar';
    const icon=path=>`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
    rail.innerHTML=`
      <div class="masthead">
        <a class="brand" href="/" aria-label="RainDesign 首页"><span class="brand-mark" aria-hidden="true"></span>RainDesign</a>
        <button id="menu-toggle" aria-controls="side-content">${icon('M4 7h16M4 12h16M4 17h16')}</button>
        <button id="rail-toggle" aria-controls="side-content">${icon('m12 5-7 7 7 7m7-14-7 7 7 7')}</button>
      </div>
      <div class="side-content" id="side-content"></div>`;
    if (standalone) header.before(rail);
    else document.getElementById('main').before(rail);
  }
  const content=rail.querySelector('#side-content');
  const primary=document.createElement('nav');
  primary.className='site-primary';
  primary.setAttribute('aria-label','主导航');
  const groups=new Map();
  const savedBoard=link(['/ai#dashboard-saved','上次保存的看板']);
  function refreshSavedBoard() {
    savedBoard.hidden=true;
    try {savedBoard.hidden=!localStorage.getItem('raindesign.dashboard.v1');} catch {}
  }
  function expand(key) {
    if (key==='space') refreshSavedBoard();
    for (const [name,{button,list}] of groups) {
      const open=name===key;
      button.setAttribute('aria-expanded',String(open));
      list.hidden=!open;
      list.classList.toggle('site-secondary',open);
    }
    if (library) content.querySelector('.side-tools').hidden=key!=='space';
  }
  for (const [key,name,entries] of sections) {
    const group=document.createElement('div');
    group.className='nav-group';
    const button=document.createElement('button');
    button.type='button';
    button.textContent=name;
    button.dataset.section=key;
    button.id='section-'+key;
    if (key===current) button.setAttribute('aria-current','location');
    const list=document.createElement('div');
    list.className='section-links';
    list.id=key==='space'?'site-directory':'directory-'+key;
    list.setAttribute('role','group');
    list.setAttribute('aria-labelledby',button.id);
    button.setAttribute('aria-controls',list.id);
    for (const [url,label] of entries) {
      const index=collections.findIndex(([target])=>target===url);
      const original=library && (index>=0
        ? document.getElementById(['nav-all','nav-favorites','nav-inbox'][index])
        : document.getElementById('nav-'+url.slice(1)));
      const item=original || link([url,label]);
      if (original && index<0) original.firstChild.nodeValue=label;
      item.setAttribute('aria-label',label);
      list.append(item);
    }
    if (key==='space') list.append(savedBoard);
    group.append(button,list);
    primary.append(group);
    groups.set(key,{button,list});
    button.onclick=()=>{
      expand(list.hidden?key:null);
      const bounds=content.getBoundingClientRect();
      const top=button.getBoundingClientRect().top-bounds.top;
      if (top<0 || top+group.offsetHeight>content.clientHeight) content.scrollTop+=top;
    };
    list.onkeydown=event=>{
      if (event.key==='Escape' && !rail.classList.contains('expanded')) {
        expand(null);
        button.focus();
      }
    };
  }
  if (library) content.querySelector('.primary-nav').remove();
  mount.replaceChildren(primary);
  content.prepend(mount);
  const secondary=groups.get(current).list;
  window.addEventListener('storage',refreshSavedBoard);
  expand(current);
  function selectPage() {
    const target=destination();
    const selected=secondary.querySelector('.active') ||
      Array.from(secondary.children).find(item=>item.getAttribute('href')===target) || secondary.firstElementChild;
    for (const item of secondary.children) {
      if (item===selected) item.setAttribute('aria-current','page');
      else item.removeAttribute('aria-current');
    }
    title.textContent=standalone && document.querySelector('main .heading > h1')
      ? groups.get(current).button.textContent : selected.getAttribute('aria-label') || selected.textContent;
    if (page==='/resources' || library) document.title=title.textContent+' · RainDesign';
  }
  if (page==='/resources') window.addEventListener('hashchange',()=>{
    expand(current);
    selectPage();
  });
  if (library) new MutationObserver(selectPage).observe(secondary,{subtree:true,attributes:true,attributeFilter:['class']});
  selectPage();

  const menu=rail.querySelector('#menu-toggle');
  const collapse=rail.querySelector('#rail-toggle');
  const mobile=matchMedia('(max-width:960px)');
  const storageKey='raindesign.sidebar.closed';
  function setExpanded(button,expanded,label) {
    button.setAttribute('aria-expanded',String(expanded));
    button.setAttribute('aria-label',(expanded?'收起':'展开')+label);
  }
  function showMenu(open) {
    if (open) expand(current);
    rail.classList.toggle('expanded',open);
    setExpanded(menu,open,'菜单');
    if (!open && content.contains(document.activeElement) && mobile.matches) menu.focus({preventScroll:true});
  }
  function showRail(open) {
    document.body.classList.toggle('rail-closed',!open && !mobile.matches);
    setExpanded(collapse,open,'侧栏');
  }
  function restore() {
    let open=true;
    try {open=sessionStorage.getItem(storageKey)!=='1';} catch {}
    showRail(open);
    showMenu(false);
    expand(current);
  }
  restore();
  window.addEventListener('pageshow',restore);
  if (library) window.addEventListener('popstate',restore);
  mobile.addEventListener('change',restore);
  menu.onclick=()=>showMenu(!rail.classList.contains('expanded'));
  collapse.onclick=()=>{
    const closed=document.body.classList.contains('rail-closed');
    showRail(closed);
    try {sessionStorage.setItem(storageKey,closed?'0':'1');} catch {}
  };
  document.addEventListener('click',event=>{
    if (rail.classList.contains('expanded') && (!rail.contains(event.target) || event.target.closest('.site-navigation a'))) showMenu(false);
  });
  document.addEventListener('focusin',event=>{
    if (rail.classList.contains('expanded') && !rail.contains(event.target)) showMenu(false);
  });
  document.addEventListener('keydown',event=>{
    if (event.key==='Escape' && rail.classList.contains('expanded')) {
      showMenu(false);
      menu.focus();
    }
  });
  if (handbookOrigin && standalone) {
    const back=link(['/resources','← 返回任务手册']);
    back.className='back-to-handbook';
    back.onclick=event=>{
      if (event.metaKey||event.ctrlKey||event.shiftKey||event.altKey) return;
      event.preventDefault();
      returnToHandbook();
    };
    header.append(back);
  }
  if (handbookOrigin) {
    const close=document.querySelector('dialog #close');
    if (close) close.title='关闭并返回任务手册';
  }
})();
