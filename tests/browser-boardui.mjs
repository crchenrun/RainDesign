import assert from 'node:assert/strict';

export async function testBoardUI({evaluate,until,send,resize,origin}) {
  const check=async expression=>assert.ok(await evaluate(expression),expression);
  const press=async (key,code)=>{
    for (const type of ['keyDown','keyUp']) {
      const text=key==='Enter' && type==='keyDown'?'\r':'';
      const windowsVirtualKeyCode={Enter:13,Tab:9}[key];
      await send('Input.dispatchKeyEvent',{type,key,code,text,windowsVirtualKeyCode});
    }
  };
  const pointer=async selector=>{
    const center=await evaluate(`(()=>{
      const box=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
      return {x:box.x+box.width/2,y:box.y+box.height/2};
    })()`);
    for (const type of ['mouseMoved','mousePressed','mouseReleased']) {
      await send('Input.dispatchMouseEvent',{type,...center,button:'left',clickCount:1});
    }
  };
  const visit=async path=>{
    await send('Page.navigate',{url:origin+path});
    await until(`performance.getEntriesByType('navigation')[0]?.name===${JSON.stringify(origin+path)} && document.readyState==='complete' && !!document.querySelector('.site-primary.rd-navigation')`);
    await check("document.querySelectorAll('.rd-navigation .button-press-motion').length===4 && document.querySelectorAll('.rd-navigation [data-section][aria-current]').length===1");
    await check("document.querySelectorAll('#sidebar').length===1 && document.querySelectorAll('.site-primary').length===1 && document.querySelector('#side-content .site-primary') && document.querySelectorAll('#side-content .section-links [aria-current=page]').length===1");
    await check("[...document.querySelectorAll('.rd-navigation [data-section]')].map(link=>link.textContent).join('|')==='找灵感|查方法|跟着做|我的空间'");
    await check("getComputedStyle(document.querySelector('.rd-navigation')).flexDirection==='column' && getComputedStyle(document.querySelector('.section-links:not([hidden])')).flexDirection==='column'");
    await check("innerWidth<=960 || [...document.querySelectorAll('main')].every(main=>!main.offsetWidth || main.getBoundingClientRect().left>=document.querySelector('#sidebar').getBoundingClientRect().right)");
    await check(`[...document.querySelectorAll('.nav-group')].every(group=>{
      const button=group.querySelector('[data-section]');
      const list=button.nextElementSibling;
      return button.matches('button') && list.id===button.getAttribute('aria-controls') &&
        list.getAttribute('aria-labelledby')===button.id && list.hidden===(button.ariaExpanded==='false');
    })`);
    await check(`(()=>{
      const active=document.querySelector('[data-section][aria-current]');
      const list=active.nextElementSibling;
      const top=list.getBoundingClientRect().top-active.getBoundingClientRect().bottom;
      return document.querySelectorAll('.section-links:not([hidden])').length===1 &&
        !!list.querySelector('[aria-current=page]') && top>=0 && top<10 &&
        list.getBoundingClientRect().left>active.getBoundingClientRect().left;
    })()`);
    await check("document.querySelectorAll('link[href=\"/boardui.css\"]').length===1 && document.documentElement.scrollWidth<=innerWidth");
  };
  for (const path of ['/tasks','/projects','/gallery','/motion','/cases','/studies','/boards','/knowledge','/practice','/prompts?id=0','/editorial']) {
    await visit(path);
    await check("!performance.getEntriesByType('resource').some(entry=>entry.name.endsWith('/boardui-controls.js'))");
  }
  for (const path of ['/','/discover?issue=all','/ai','/resources','/learn?path=guide','/?collection=library']) {
    await visit(path);
    await until("!!document.querySelector('.rd-search input') && !document.querySelector('.rd-search input').disabled");
    if (path==='/learn?path=guide') await until("!!document.querySelector('#guide-grid a')");
    if (path==='/?collection=library') await until("document.querySelector('#resources').ariaBusy==='false'");
    if (path==='/ai') await until("!!document.querySelector('#curriculum:not([hidden])')");
    if (path==='/') await until("!!document.querySelector('#feed .tile')");
    await resize(390);
    await pointer('.rd-search');
    await check("document.activeElement.matches('.rd-search input') && document.activeElement.clientWidth>150 && document.documentElement.scrollWidth<=innerWidth");
    await send('Input.insertText',{text:'测试/BoardUI'});
    await until("document.querySelector('[data-boardui=search]').value==='测试/BoardUI'");
    await pointer('.rd-search button[aria-label=清除搜索]');
    await until("!document.querySelector('[data-boardui=search]').value && !document.querySelector('.rd-search input').value");
    await resize(1440);
    if (path==='/discover?issue=all') {
      await pointer('#board-topics button');
      await until("document.querySelectorAll('[role=option]').length>1");
      await check("document.querySelectorAll('[role=option]').length===document.querySelectorAll('#topics option:not([hidden])').length");
      await press('ArrowDown','ArrowDown');
      await press('Enter','Enter');
      await until("document.querySelector('#topics').value!=='全部' && document.querySelector('#topics').value===document.querySelector('#board-topics button').textContent");
      await press('/','Slash');
      await send('Input.insertText',{text:'设计'});
      await until("document.querySelector('#board-topics button').textContent==='全部类型'");
    }
  }
  await visit('/skills');
  const allSkills="typeof designGuide!=='undefined' && document.querySelectorAll('.skill-card').length===designGuide.skills.length";
  const emilSkills="document.querySelectorAll('.skill-card').length===designGuide.skills.filter(item=>item.author==='Emil Kowalski').length";
  await until(allSkills);
  await until("!!document.querySelector('#board-search input') && !!document.querySelector('#board-author button')");
  await check("!document.querySelector('.search').offsetWidth && !document.querySelector('#skill-source').offsetWidth");
  for (const width of [320,390,768,960,961,1440]) {
    await resize(width);
    await check("document.documentElement.scrollWidth<=innerWidth && document.querySelector('#board-search [role=group]').offsetHeight===34");
    await pointer('#board-search');
    await check("document.activeElement.matches('#board-search input') && document.activeElement.clientWidth>150");
    await evaluate("document.activeElement.blur()");
  }
  await press('/','Slash');
  await check("document.activeElement.matches('#board-search input')");
  await send('Input.insertText',{text:'思考 等待'});
  await until("document.querySelectorAll('.skill-card').length===1 && document.querySelector('#query').value==='思考 等待'");
  await pointer('#board-search button[aria-label="清除搜索"]');
  await until(allSkills+" && !document.querySelector('#board-search input').value");
  await resize(390);
  await pointer('#board-author button');
  await until("document.querySelector('[role=option]') && getComputedStyle(document.querySelector('.rd-board-menu')).opacity==='1'");
  await check("getComputedStyle(document.querySelector('.rd-board-menu')).backgroundColor!=='rgba(0, 0, 0, 0)'");
  await evaluate("document.querySelector('[role=option][data-key=\\\"Emil Kowalski\\\"]').scrollIntoView({block:'center'})");
  await pointer('[role=option][data-key="Emil Kowalski"]');
  await until(emilSkills+" && !document.querySelector('[role=listbox]')");
  await check("document.querySelector('#board-author button').textContent==='Emil Kowalski' && document.documentElement.scrollWidth<=innerWidth");
  await press('/','Slash');
  await send('Input.insertText',{text:'no-such-skill'});
  await until("!document.querySelector('#no-results').hidden");
  await pointer('#no-results button');
  await until(allSkills+" && !document.querySelector('#board-search input').value && document.querySelector('#board-author button').textContent==='全部作者'");
  await evaluate("document.querySelector('#board-author button').focus()");
  await press('Enter','Enter');
  await until("!!document.querySelector('[role=listbox]')");
  await press('ArrowDown','ArrowDown');
  await press('Enter','Enter');
  await until("document.querySelector('#skill-source').selectedIndex===1 && !document.querySelector('[role=listbox]')");
  await check("document.querySelectorAll('.skill-card').length===designGuide.skills.filter(item=>item.author===document.querySelector('#skill-source').value).length");
  await evaluate("document.querySelector('#skill-source').value='';document.querySelector('#skill-source').dispatchEvent(new Event('change'))");
  await until(allSkills);
  await resize(1440);
  await send('Page.navigate',{url:origin+'/skills?category=lessons'});
  await until("location.search==='?category=lessons' && !!document.querySelector('#board-search input')");
  await check("!document.querySelector('#board-author') && document.querySelector('#skill-source').hidden");
  await send('Page.navigate',{url:origin+'/resources'});
  await until("location.pathname==='/resources' && document.readyState==='complete'");
  await until("!!document.querySelector('#board-search input')");
  await check("!document.querySelector('#board-author')");
  await pointer('#rail-toggle');
  await send('Page.navigate',{url:origin+'/gallery'});
  await until("location.pathname==='/gallery' && document.readyState==='complete' && document.querySelector('#rail-toggle')?.ariaExpanded==='false'");
  await resize(390);
  await pointer('#menu-toggle');
  await check("document.querySelector('#side-content .site-secondary [aria-current]').pathname==='/gallery' && document.querySelector('#side-content .site-primary').offsetWidth");
  await pointer('.site-primary [data-section=ai]');
  await check("location.pathname==='/gallery' && document.querySelector('#menu-toggle').ariaExpanded==='true' && document.querySelector('#section-ai').ariaExpanded==='true' && document.querySelector('#directory-inspiration').hidden");
  await press('Enter','Enter');
  await check("document.querySelector('#directory-ai').hidden && location.pathname==='/gallery'");
  await press('Enter','Enter');
  await press('Tab','Tab');
  await check("document.activeElement.matches('#directory-ai a[href=\"/ai\"]') && document.querySelectorAll('.section-links:not([hidden])').length===1");
  await pointer('.site-secondary a[href*="path=workflow"]');
  await until("location.pathname==='/learn' && document.querySelector('.site-secondary [aria-current]')?.search==='?path=workflow'");
  await resize(1440);
  await check("document.querySelector('#rail-toggle').ariaExpanded==='false' && !document.querySelector('#side-content').offsetHeight");
  await pointer('#rail-toggle');
  await evaluate('history.back()');
  await until("location.pathname==='/gallery' && document.querySelector('#directory-inspiration [aria-current]')?.offsetWidth");
  await evaluate('history.forward()');
  await until("location.pathname==='/learn' && document.querySelector('#side-content .site-primary')?.offsetWidth");
  await send('Network.enable');
  for (const extension of ['boardui.css','boardui.js','boardui-controls.js']) {
    await send('Network.setBlockedURLs',{urls:['*/'+extension]});
    await send('Page.navigate',{url:origin+'/skills?fallback='+extension});
    await until("document.readyState==='complete' && "+allSkills);
    await check("!document.querySelector('#board-search') && document.querySelector('.search').offsetWidth && document.querySelector('#skill-source').offsetWidth");
    await press('/','Slash');
    await check("document.activeElement.id==='query'");
    await send('Input.insertText',{text:'思考 等待'});
    await check("document.querySelectorAll('.skill-card').length===1");
  }
  console.log('BoardUI navigation across 17 routes, search, filters, keyboard, mobile layouts and asset fallback passed');
}
