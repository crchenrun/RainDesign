import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';

export async function testNavigation({evaluate,until,send,resize,origin,directory}) {
  const check=async expression=>{
    if (!await evaluate(expression)) throw Error(expression);
  };
  const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
  const capture=async name=>{
    if (process.env.RD_CAPTURE!=='1') return;
    const {data}=await send('Page.captureScreenshot',{format:'png'});
    await writeFile('artifacts/structure-'+name+'.png',Buffer.from(data,'base64'),{mode:0o600});
  };
  const fit=async ()=>{
    await check("document.documentElement.scrollWidth<=innerWidth && document.querySelector('.site-primary').scrollWidth<=document.querySelector('.site-primary').clientWidth+1");
    await check("document.querySelectorAll('.site-primary [data-section][aria-current]').length===1");
  };
  await check("state.resources.length===8 && document.querySelectorAll('.site-primary [data-section]').length===4 && document.querySelector('.site-primary [aria-current]').dataset.section==='space'");
  await check("$('#side-content #site-directory #nav-projects').offsetWidth && !$('#nav-gallery').hidden && !$('#nav-gallery').offsetWidth && !$('#site-directory a[href=\"/gallery\"]')");
  await capture('directory');
  await click('#nav-favorites');
  await until("document.querySelector('#nav-favorites[aria-current=page]') && document.querySelector('.browse-bar .section-title').textContent==='特别关注'");
  await click('#nav-all');
  await until("document.querySelector('#nav-all[aria-current=page]') && document.querySelectorAll('.section-links [aria-current]').length===1");
  await click('#categories [data-resource-group="产品设计"]');
  await check("state.group==='产品设计' && filteredResources().length>0 && filteredResources().length<8");
  await check("(async()=>(await api('/api/export?'+queryParams())).total===filteredResources().length)()");
  await evaluate("$('#subcategories').value='体验研究';$('#subcategories').dispatchEvent(new Event('change'))");
  await check("state.category==='体验研究' && filteredResources().every(row=>row.category==='体验研究')");
  const filteredUrl=await evaluate("location.href");
  await click('#nav-favorites');
  await check("state.favorite && !state.category && location.search.includes('favorite=true')");
  await click('#section-ai');
  await evaluate("history.back()");
  await until("location.href==="+JSON.stringify(filteredUrl)+" && state.category==='体验研究' && !state.favorite && document.querySelector('.site-secondary #nav-all[aria-current=page]')");
  await evaluate("history.forward()");
  await until("state.favorite && document.querySelector('.site-secondary #nav-favorites[aria-current=page]')");
  await evaluate("history.back()");
  await until("state.category==='体验研究' && !state.favorite");
  await evaluate("window.beforeLibraryReload=true");
  await send('Page.reload');
  await until("!window.beforeLibraryReload && document.querySelector('#resources')?.getAttribute('aria-busy')==='false' && state.group==='产品设计' && state.category==='体验研究' && !!document.querySelector('#board-search input')");
  await click('#nav-all');
  await check("!state.group && !state.category && filteredResources().length===8");
  for (const width of [1280,1150,961,768,390,320]) {
    await resize(width);
    await capture('library-'+width);
    await fit();
  }
  await click('#menu-toggle');
  await click('#section-inspiration');
  await check("document.querySelector('#directory-inspiration a').offsetWidth && !document.querySelector('#site-directory').offsetWidth && location.search.includes('collection=library')");
  await click('#directory-inspiration a[href="/"]');
  const home="document.querySelector('#feed .cover-story .reading-actions') && document.querySelector('#feed .quick-practice')";
  await until(home);
  await check("[...document.querySelectorAll('.site-primary [data-section]')].map(link=>link.textContent).join('|')==='找灵感|查方法|跟着做|我的空间'");
  await check("select('#feed .cover-story .art') && select('#feed .quick-practice') && !select('#local-scope').checked && performance.getEntriesByType('resource').filter(entry=>new URL(entry.name).pathname.startsWith('/api/')).every(entry=>new URL(entry.name).pathname==='/api/lessons')");
  for (const width of [320,390,768,961,1024,1150,1280]) {
    await resize(width);
    await capture('guide-'+width);
    await fit();
  }
  const type=(selector,value)=>evaluate("document.querySelector("+JSON.stringify(selector)+").value="+JSON.stringify(value)+";document.querySelector("+JSON.stringify(selector)+").dispatchEvent(new Event('input'))");
  await check("document.querySelector('.site-secondary [aria-current]').textContent==='每日精选' && !document.querySelector('.site-secondary a[href=\"/boards\"]')");
  await click('.site-secondary a[href="/discover?issue=all"]');
  await until("location.search==='?issue=all' && document.querySelector('#feed .stage')");
  await check("select('#feed .monitor') && select('#feed a[href=\"#enroll\"]')");
  await evaluate("select('#topics').value='交互动效';select('#topics').dispatchEvent(new Event('change'))");
  await check("document.querySelectorAll('#feed .stage').length===9");
  await type('#query','做一个报名页');
  await click('#feed a[href="#enroll"]');
  await check("document.querySelector('#story').open");
  await type('#variables input','交互手作课');
  await click('#preview .confirm');
  await check("document.querySelector('#text').innerText.includes('交互手作课') && document.querySelector('#preview .confirm').innerText==='加入候补'");
  await click('#preview .confirm');
  await check("document.querySelector('#preview').innerText.includes('候补中')");
  await click('#close');
  await until("location.hash==='' && !document.querySelector('#story').open");
  await click('#feed a[href="#garden"]');
  await type('#variables input','植物拓印课');
  for (const number of [1,2,3]) {
    await click('#actions button:nth-child('+number+')');
    await check("document.querySelector('#preview').textContent.includes('植物拓印课') && document.querySelector('#text').textContent.includes('植物拓印课')");
  }
  await check("document.querySelector('#preview').textContent.includes('加入候补')");
  await click('#close');
  await until("location.hash==='' && !document.querySelector('#story').open");
  await type('#query','Figma');
  await check("!select('#feed .monitor') && !select('#matches a[href*=\"collection=library\"]') && select('#matches a[href$=\"#figma.com\"]')");
  await click('#local-scope');
  await until("document.querySelector('#matches a[href*=\"collection=library\"]')");
  await click('#local-scope');
  await check("!select('#matches a[href*=\"collection=library\"]') && select('#matches a[href$=\"#figma.com\"]')");
  await click('#matches a[href$="#figma.com"]');
  await until("document.querySelectorAll('.tool-list section').length===9 && location.hash==='#figma.com'");
  await click('#section-inspiration');
  await click('#directory-inspiration a[href="/"]');
  await until(home);
  await type('#query','xyz-no-results');
  await until("!document.querySelector('#empty').hidden");
  await click('#reset');
  await check(home);
  await click('#section-ai');
  await check("document.querySelector('#directory-ai a').offsetWidth && location.pathname==='/'");
  await click('#directory-ai a[href="/ai"]');
  await until("document.querySelector('#curriculum:not([hidden])') && document.querySelectorAll('#feed .tile').length===4");
  await check("[...document.querySelectorAll('.tracks a')].map(link=>new URL(link.href).searchParams.get('lesson')).join(',')==='1,5,8,12,15,19' && document.querySelector('#topics').hidden && document.querySelector('#section-ai').ariaExpanded==='true' && document.querySelector('.site-secondary [aria-current]').pathname==='/ai'");
  await check("performance.getEntriesByType('resource').filter(entry=>new URL(entry.name).pathname.startsWith('/api/')).every(entry=>new URL(entry.name).pathname==='/api/lessons')");
  await check("new Set(materials.map(item=>item.href)).size===75 && document.querySelectorAll('#lesson-files a[download]').length===2");
  await click('#start-lesson');
  await until("document.querySelector('#lesson:not([hidden])') && location.search.includes('lesson=1')");
  await check("document.querySelector('.site-primary [aria-current]').dataset.section==='ai' && document.querySelector('.site-secondary [aria-current]').search==='?path=workflow' && document.querySelector('.site-secondary a[href=\"/ai\"]')");
  await click('#directory-ai a[href="/ai"]');
  await until("document.querySelector('#start-lesson')?.textContent.includes('继续第 01 课')");
  await type('#query','Figma');
  await check("document.querySelector('#curriculum').hidden && document.querySelector('#matches a[href$=\"#figma.com\"]')");
  await type('#query','Skill');
  await check("document.querySelectorAll('#matches a[href*=\"/skills#S\"]').length===6");
  await type('#query','S05');
  await click('#matches a[href="/skills#S05"]');
  await until("document.querySelector('#skill-detail')?.open && document.querySelector('#skill-title').textContent==='评审视觉取舍'");
  await click('#related a[href$="item=S05"]');
  await until("document.querySelector('#toolkit')?.open && document.querySelector('[data-code=S05]')?.getAttribute('aria-pressed')==='true'");
  await check("document.querySelector('.site-secondary [aria-current]').href.endsWith('path=skill')");
  await click('#directory-ai a[href="/ai"]');
  await until("document.querySelector('#curriculum:not([hidden])')");
  await type('#query','');
  await check("!document.querySelector('#curriculum').hidden && document.querySelectorAll('#feed .tile').length===4");
  for (const [kit,section] of Object.entries({prompts:'prompt',tools:'tools',skills:'skill',cases:'examples'})) {
    await send('Page.navigate',{url:origin+'/learn?kit='+kit});
    await until("location.search==='?kit="+kit+"' && document.querySelector('#toolkit')?.open");
    await check("document.querySelector('.site-secondary [aria-current]').search==='?path="+section+"'");
  }
  await send('Page.navigate',{url:origin+'/#demos'});
  await until("location.hash==='#demos' && document.querySelectorAll('#guide-grid .guide-card').length===5");
  await check("[...document.querySelectorAll('#guide-grid .guide-card')].map(link=>new URL(link.href).searchParams.get('lesson')).join(',')==='5,8,9,11,12'");
  await capture('demos');
  await evaluate("window.beforeGuideReload=true");
  await send('Page.reload');
  await until("!window.beforeGuideReload && document.querySelectorAll('#guide-grid .guide-card').length===5");
  await click('#guide-grid .guide-card');
  await until("document.querySelector('#composer:not([hidden])')");
  await capture('composer');
  await check("$('.state-preview button').textContent==='查看报名结果'");
  await click('.state-preview button');
  await check("$('.state-preview b').textContent.includes('无需再报')");
  await click('.state-preview button');
  await check("$('.state-preview button').textContent==='查看报名结果'");
  await click('.example-options button:nth-child(2)');
  await check("$('.state-preview button').textContent==='申请候补'");
  await click('.example-options button:first-child');
  await check("$('.state-preview button').textContent==='确认报名'");
  await resize(320);
  await fit();
  await capture('composer-320');
  await resize(1280);
  const clipboard=()=>evaluate("Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}});true");
  await clipboard();
  await check("$('#prompt').textContent.includes('工作坊') && !$('#more').textContent.includes('后台')");
  await click('#clear-example');
  await check("$('#copy').disabled && !$('#prompt').textContent.includes('工作坊') && !$('#walkthrough').hidden");
  await click('#clear-example');
  await check("!$('#copy').disabled && $('#prompt').textContent.includes('工作坊')");
  await click('#clear-example');
  await type('#who','夜班店员');
  await type('#goal','盘点库存');
  await type('#deliverable','一份货架清单');
  await click('#copy');
  await check("window.copied===$('#prompt').textContent && copied.includes('夜班店员') && copied.includes('盘点库存') && copied.includes('一份货架清单') && !/销售主管|报名|工作坊/.test(copied) && !decodeURIComponent(location.href).includes('夜班店员') && $('#answer').hidden");
  await type('#limit','离线也能查');
  await click('#copy');
  await check("window.copied===$('#prompt').textContent && copied.includes('离线也能查')");
  await click('.site-secondary a[href="/learn?path=examples"]');
  await until("document.querySelectorAll('#example-list .guide-card').length===5 && document.querySelectorAll('#revision-project li').length===6 && document.querySelectorAll('#enroll-project li').length===7 && document.querySelectorAll('#visual-project li').length===6");
  await click('#enroll-project .guide-card');
  await until("document.querySelector('#simulation:not([hidden]) #en-steps')?.children.length===7");
  await check("$('#enroll-tab').hasAttribute('aria-current') && !$('#lab') && !$('#project') && $('#en-title').textContent.length>0");
  await click('#return-lesson');
  await until("document.querySelectorAll('#search-project li a').length===6");
  await check("$('#course-files a[download]').pathname==='/student.zip'");
  await click('.site-secondary a[href="/learn?path=workflow"]');
  await until("document.querySelectorAll('#syllabus a').length===20");
  await check("document.querySelectorAll('#syllabus section').length===6");
  await check("document.querySelectorAll('#intro a[download]').length===2 && document.querySelector('#intro a[download]').getClientRects().length>0");
  for (const width of [320,390,768,1024,1280]) {
    await resize(width);
    await capture('learn-'+width);
    await fit();
  }
  await click('#syllabus a[data-lesson="1"]');
  await until("document.querySelector('#lesson:not([hidden])') && location.search.includes('lesson=1')");
  await capture('lesson');
  await click('#next');
  await until("location.search.includes('lesson=2') && document.querySelector('#lesson:not([hidden])')");
  for (const [path,count] of [['tools',5],['prompt',4],['skill',2]]) {
    await send('Page.navigate',{url:origin+'/learn?path='+path});
    await until("document.querySelectorAll('#syllabus a').length==="+count);
    if (path==='skill') {
      await clipboard();
      await click('#copy-skill');
      await check("window.copied===$('#feature pre').textContent && $('#feature a[download]').pathname==='/example-skill.md'");
    }
    await click('#syllabus a');
    await until("location.search.includes('lesson=') && document.querySelector('#lesson:not([hidden])')");
    await check("$('#prompt').textContent && $('#example').textContent && $('#check').textContent");
  }
  await click('#next');
  await until("location.search.includes('lesson=20') && document.querySelector('#scenario')?.textContent.includes('报名')");
  await check("$('#practice a').download==='SKILL.md'");
  await check("!$('#completed').checked && lessonGuide.entries.length===20");
  await click('#completed');
  await click('#back');
  await until("document.querySelector('#syllabus a.done[data-lesson=\"20\"]')");
  await click('.site-secondary a[href="/learn?path=workflow"]');
  await until("document.querySelector('#progress')?.textContent.includes('1 / 20')");
  await check("document.querySelectorAll('#syllabus .done').length===1");
  await click('#syllabus a[data-lesson="9"]');
  await until("document.querySelector('#practice a[href^=\"/practice?\"]')");
  await click('#practice a[href^="/practice?"]');
  await until("document.querySelector('#simulation:not([hidden]) #send')");
  await click('#send');
  await until("!document.querySelector('#verify').hidden");
  await check("$('#send').disabled && $('#tries').textContent.includes('1')");
  await capture('practice-assignment');
  await click('#verify');
  await check("$('#send').disabled && $('#result').textContent.includes('小林')");
  await click('#return-lesson');
  await until("document.querySelector('#practice a[href^=\"/tasks?\"]')");
  await click('#practice a[href^="/tasks?"]');
  await until("location.pathname==='/tasks' && document.querySelector('#output:not([hidden])') && document.querySelector('#query')?.value==='表单 超时 重试'");
  await check("$('#query').value==='表单 超时 重试' && !decodeURIComponent(location.search).includes('表单')");
  await click('#save-search');
  await until("document.querySelector('#store-project[open] #store-confirm:enabled')");
  await click('#store-confirm');
  await until("document.querySelector('#project-detail:not([hidden])')");
  await check("$('#workspace-title').textContent.includes('练习 09') && $('#lesson-brief a').href.includes('lesson=9')");
  await click('#lesson-brief a');
  await until("document.querySelector('#lesson:not([hidden])') && location.search.includes('lesson=9')");
  await click('#back');
  await until("document.querySelector('#begin')?.textContent.includes('09')");
  await click('.site-secondary a[href="/learn?path=examples"]');
  await until("document.querySelectorAll('#search-project li a').length===6");
  await click('#search-project summary');
  await click('#search-project li:nth-child(4) a');
  await until("document.querySelector('#simulation:not([hidden]) #steps [aria-current]')");
  await check("$('#steps').children[3].hasAttribute('aria-current') && $('#results').children.length===3");
  await evaluate("$('#keyword').value='加载失败';$('#keyword').dispatchEvent(new Event('input'));$('#origin').value='浏览器';$('#origin').dispatchEvent(new Event('change'))");
  await check("$('#stats').textContent==='来源筛选后无匹配'");
  await click('#results button');
  await click('#fail');
  await click('#results button');
  await check("$('#keyword').value==='加载失败' && $('#stats').textContent==='1 项资源 · 1 条命中'");
  await click('#results summary');
  for (const width of [1280,961,768,390,320]) {
    await resize(width);
    await fit();
    await check("$('#sandbox').scrollWidth<=$('#sandbox').clientWidth+1");
    await capture('practice-'+width);
  }
  await click('#capture');
  await evaluate("$('#responseText').value='命中 02，返回时保留搜索词';$('#responseText').dispatchEvent(new Event('input'))");
  await send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:directory});
  await click('#exportWork');
  let homework;
  for (let attempt=0;attempt<60 && !homework;attempt++) {
    await wait(50);
    homework=await readFile(join(directory,'收藏搜索设计作业.md'),'utf8').catch(()=>'');
  }
  if (!homework.includes('命中 02，返回时保留搜索词') || !homework.includes('展开 A') || !homework.includes('未提交')) throw Error('Incomplete practice export');
  await click('#stepNext');
  await evaluate("window.beforePracticeReload=true");
  await send('Page.reload');
  await until("!window.beforePracticeReload && document.querySelector('#steps button:nth-child(5)[aria-current]') && location.search.includes('step=5')");
  await resize(1280);
  for (const path of ['/tasks','/projects','/gallery','/motion','/cases','/studies','/boards','/knowledge']) {
    await send('Page.navigate',{url:origin+path});
    const personal=['/projects','/studies','/boards','/knowledge'].includes(path);
    const group=personal?'#site-directory':'.site-secondary';
    await until("location.pathname==="+JSON.stringify(path)+" && document.readyState==='complete' && document.querySelector('"+group+" [aria-current]')?.pathname===location.pathname");
    await check("document.querySelector('.site-primary [aria-current]').dataset.section==="+JSON.stringify(personal?'space':'inspiration'));
    await fit();
    if (path==='/tasks') await capture('reference');
    await resize(320);
    await fit();
    await resize(1280);
  }
  for (const width of [1280,320]) {
    await resize(width);
    for (let id=1;id<=20;id++) {
      const query='?path=workflow&lesson='+id;
      await send('Page.navigate',{url:origin+'/learn'+query});
      await until("location.search==="+JSON.stringify(query)+" && document.querySelector('#walkthrough')?.innerText.trim().length>0 && document.querySelector('#loading').hidden");
      await fit();
      await check("$('#prompt').textContent.length>10 && $('#brief').textContent.length>10");
      if (![5,8,9,11,12].includes(id)) {
        await check("document.querySelectorAll('#walkthrough .example-pair p').length===2");
        continue;
      }
      if (id===8) {
        await check("!$('.list-demo tbody').textContent.includes('投诉')");
        await click('.example-options button:last-child');
        await check("$('.list-demo tbody').textContent.includes('投诉') && $('.list-demo tbody').textContent.includes('待分配')");
      }
      if (id===9) {
        await check("$('.state-preview button').textContent==='查询负责人'");
        await click('.state-preview button');
        await check("$('.state-preview b').textContent.includes('无需再提交')");
        await click('.example-options button:nth-child(3)');
        await check("$('.state-preview button').textContent==='返回客户列表'");
        await click('.example-options button:last-child');
        await check("$('.state-preview button').textContent==='重新提交'");
      }
      if (id===11) {
        await click('.example-options button:first-child');
        await click('.example-options button:last-child');
        await check("!$('.draft-type').getClientRects().length && $('.draft-frame').clientWidth===150");
        await click('.example-options button:first-child');
        await click('.example-options button:last-child');
        await check("$('.draft-type').getClientRects().length && $('.draft-frame').clientWidth>150");
      }
      if (id===12) {
        await check("document.querySelectorAll('.list-demo tbody tr').length===3");
        await click('.example-options button:last-child');
        await click('.list-demo tbody button');
        await check("$('.customer-detail p').textContent.includes('投诉') && !$('.customer-detail').hidden");
        await fit();
        await capture('prototype-'+width);
        await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});
        await check("$('.customer-detail').hidden && document.activeElement===$('.list-demo tbody button') && document.querySelectorAll('.list-demo tbody tr').length===2");
        await click('.list-demo tbody tr:last-child button');
        await check("$('.customer-detail p').textContent.includes('14 天')");
        await click('.customer-detail button');
        await check("$('.customer-detail').hidden && $('.example-options button:last-child').getAttribute('aria-pressed')==='true'");
      }
      await capture('example-'+id+'-'+width);
      await fit();
    }
  }
  console.log('Navigation, library groups, downloads, all 20 examples, interactive demos and narrow screens passed');
}
