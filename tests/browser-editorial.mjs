import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';

export async function testEditorial({evaluate,until:waitUntil,send,resize,directory,origin}) {
  const until=expression=>waitUntil('Boolean('+expression+')');
  const check=async expression=>assert.ok(await evaluate('Boolean('+expression+')'),expression);
  const click=selector=>evaluate("document.querySelector("+JSON.stringify(selector)+").click()");
  const ready=()=>until("document.querySelector('#picks[aria-busy=false]')");
  const key=async (key,code)=>{
    for (const type of ['keyDown','keyUp']) await send('Input.dispatchKeyEvent',{type,key,code});
  };
  const capture=async name=>{
    if (process.env.RD_CAPTURE!=='1') return;
    const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:94});
    await writeFile('artifacts/editorial-'+name+'.jpg',Buffer.from(data,'base64'),{mode:0o600});
  };
  const fit=()=>check("document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll('#editorial .row')].every(row=>row.scrollWidth<=row.clientWidth+1)");
  const choose=async (index,position)=>{
    await evaluate(`document.querySelectorAll('.review button[aria-haspopup=listbox]')[${index}].focus()`);
    await key('Enter','Enter');
    await until("document.querySelector('[role=listbox] [role=option]')");
    await key('Home','Home');
    for (let step=0;step<position;step++) await key('ArrowDown','ArrowDown');
    await key('Enter','Enter');
    await until("!document.querySelector('[role=listbox]')");
  };
  await send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:directory});
  await click('#site-directory a[href="/editorial"]');
  await ready();
  await check("!document.querySelector('#picks article') && document.querySelector('#check-all').textContent.includes('5')");
  await click('#picks a[href="#sample"]');
  await until("document.querySelectorAll('.issue-card').length===6 && [...document.querySelectorAll('.issue-card img')].every(image=>image.naturalWidth)");
  await check("document.querySelector('.issue-card .garden svg') && document.querySelector('.issue-card .monitor') && document.querySelector('.issue-card .stage svg')");
  await check("[...document.querySelectorAll('.issue-card')].every(card=>card.querySelector('a[href^=\"/skills#\"]') && card.querySelector('a[href^=\"https://github.com/\"][href$=\"SKILL.md\"]') && card.querySelector('a[href^=\"/ai#\"],a[href^=\"/motion#\"]') && card.querySelector('details p').textContent.length>25)");
  await check("!performance.getEntriesByType('resource').some(entry=>entry.name.includes('/api/editorial/issue'))");
  for (const width of [1440,1000,768,390,320]) {
    await resize(width);
    await fit();
    if ([1440,390].includes(width)) await capture('sample-'+width);
  }
  await resize(1440);
  await click('#issue-preview .intro button[aria-expanded]');
  await until("document.querySelector('#review-demo .comparison .garden')");
  await check("document.querySelectorAll('#review-demo .comparison .garden svg').length===3");
  for (const width of [1440,390,320]) {
    await resize(width);
    await fit();
    if (width!==320) await capture('demo-'+width);
  }
  await resize(1440);
  await choose(1,1);
  await choose(2,1);
  await until("document.querySelector('#review-demo .monitor')");
  await check("!document.querySelector('#review-demo a[href^=\"/ai#\"]')");
  await choose(1,0);
  await check("!document.querySelector('#review-demo a .art') && !document.querySelector('#review-demo button[type=submit]')");
  await click('#issue-preview .intro button[aria-expanded]');
  await click('#issue-preview a[href="#issue"]');
  await until("document.querySelector('#issue-editor a[href=\"#pending\"]')");
  await click('.tabs a[href="#sources"]');
  await until("document.querySelector('#feeds button:not(:disabled)')");
  await capture('sources');
  await click('[data-feed="codrops"] button:first-child');
  await until("document.querySelector('[data-feed=codrops] button:first-child')?.textContent==='启用' && !document.querySelector('[data-feed=codrops] button').disabled");
  await check("document.querySelector('[data-feed=codrops] button:last-child').disabled");
  await click('[data-feed="codrops"] button:first-child');
  await until("document.querySelector('[data-feed=codrops] button:last-child:not(:disabled)')");
  await click('[data-feed="codrops"] button:last-child');
  await until("document.querySelector('[role=status]').textContent.includes('新增 2') && document.querySelector('[data-feed=codrops] button:not(:disabled)')");
  await check("document.querySelector('[role=status]').textContent.includes('重复 1')");
  await click('[data-feed="codrops"] button:last-child');
  await until("document.querySelector('[role=status]').textContent.includes('新增 0')");
  await click('.tabs a[href="#pending"]');
  await until("document.querySelectorAll('#picks article').length===2 && document.querySelector('#picks button:not(:disabled)')");
  await key('/','Slash');
  await check("document.activeElement.matches('.filters input')");
  await send('Input.insertText',{text:'fluid'});
  await until("document.querySelectorAll('#picks article').length===1");
  await key('Escape','Escape');
  await until("document.querySelectorAll('#picks article').length===2");
  await click('#picks .entry button:first-child');
  await until("document.querySelectorAll('#picks article').length===1 && document.querySelector('#picks button:not(:disabled)')");
  await click('#picks .entry button:last-child');
  await until("document.querySelector('.review-actions input')");
  await check("document.querySelector('.review button[type=submit]').disabled");
  await evaluate("document.querySelector('.review button[aria-haspopup=listbox]').focus()");
  await key('Enter','Enter');
  await until("document.querySelector('[role=listbox] [role=option]')");
  await key('Enter','Enter');
  await until("!document.querySelector('[role=listbox]')");
  await evaluate("document.querySelector('.review-actions input').focus()");
  await send('Input.insertText',{text:'试着缩窄画面，检查标题层级。'});
  await choose(1,2);
  await check("document.querySelector('.review button[type=submit]').disabled");
  await choose(2,0);
  await until("document.querySelector('.review button[type=submit]:not(:disabled)')");
  await check("document.querySelector('.comparison a[href^=\"https://github.com/\"]') && document.querySelector('.comparison .garden')");
  const proof=async valid=>evaluate(`(async()=>{
    const canvas=document.createElement('canvas');
    canvas.width=480;
    canvas.height=320;
    const context=canvas.getContext('2d');
    context.fillStyle='#193244';context.fillRect(0,0,480,320);
    context.fillStyle='#ffeeb2';context.font='bold 36px sans-serif';context.fillText('Design Notes',36,80);
    context.font='22px sans-serif';context.fillText('Type scale   /   36  22  14',36,136);
    context.font='14px sans-serif';context.fillText('Local image test',36,174);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve));
    const transfer=new DataTransfer();
    transfer.items.add(new File([blob],'private-test.png',{type:${valid}?'image/png':'image/svg+xml'}));
    const input=document.querySelector('.proof input');
    input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));
  })()`);
  await proof(false);
  await until("document.querySelector('.review [role=alert]')");
  await proof(true);
  await until("document.querySelector('.proof canvas:not([hidden])')?.width===480");
  await click('.proof button:last-child');
  await check("document.querySelector('.proof canvas').width===0");
  await proof(true);
  await until("document.querySelector('.proof canvas:not([hidden])')?.width===480");
  await evaluate('document.activeElement.blur()');
  for (const width of [1440,960,768,390,320]) {
    await resize(width);
    await fit();
    if ([1440,390].includes(width)) await capture('review-'+width);
  }
  await click('.review button[type=submit]');
  await until("document.querySelector('[role=status]').textContent.includes('已入选')");
  await click('.tabs a[href="#selected"]');
  await until("document.querySelector('#picks article p')?.textContent.includes('缩窄') && document.querySelector('.intro button:not(:disabled)')");
  await click('.intro button');
  await until("document.querySelector('#draft article')");
  await fit();
  await click('.intro button:last-child');
  let draft;
  for (let attempt=0;attempt<50 && !draft;attempt++) {
    await wait(50);
    draft=await readFile(join(directory,'RainDesign-日刊草稿.json'),'utf8').then(JSON.parse).catch(()=>null);
  }
  assert.equal(draft.visibility,'local-draft');
  assert.equal(draft.items.length,1);
  assert.ok(draft.items[0].note.includes('缩窄'));
  assert.equal(draft.items[0].suggested,'garden');
  assert.equal(draft.items[0].purpose,'动手实践');
  assert.ok(!JSON.stringify(draft).includes('private-test'));
  await click('.intro button:first-child');
  await click('.tabs a[href="#issue"]');
  await until("document.querySelector('#available button')");
  await click('#available button');
  await until("document.querySelector('#lineup button[aria-haspopup=listbox]')");
  await evaluate("document.querySelector('.issue-fields input').focus()");
  await send('Input.insertText',{text:'看见变化'});
  await check("!document.querySelector('#issue-editor .intro button').disabled && document.querySelector('#lineup a[href=\"/skills#kubai-mobile-web\"]')");
  await evaluate("document.querySelector('#lineup button[aria-haspopup=listbox]').focus()");
  await key('Enter','Enter');
  await until("document.querySelector('[role=listbox] [role=option]')");
  await key('Enter','Enter');
  await until("document.querySelector('#lineup a[href=\"/skills#kubai-mobile-web\"]')");
  await fit();
  await resize(1440);
  await capture('compose');
  await click('#issue-editor .intro button');
  await until("document.querySelector('#issue-preview h1')?.textContent==='看见变化'");
  await check("document.querySelector('.issue-card h2 a').hostname==='tympanus.net' && document.querySelector('.issue-card a[href=\"/ai#garden-resources\"]')");
  await click('.issue-card summary');
  await capture('preview');
  await click('#issue-preview button');
  let edition;
  const date=await evaluate("new Date().toLocaleDateString('sv-SE')");
  for (let attempt=0;attempt<50 && !edition;attempt++) {
    await wait(50);
    edition=await readFile(join(directory,'RainDesign-日刊-'+date+'.json'),'utf8').then(JSON.parse).catch(()=>null);
  }
  assert.equal(edition.visibility,'local-draft');
  assert.equal(edition.items.length,1);
  assert.equal(edition.items[0].study.practice,'/ai#garden-practice');
  assert.equal(edition.items[0].study.result,'/ai#garden-result');
  assert.equal(edition.items[0].purpose,'动手实践');
  assert.ok(edition.items[0].study.skill.source.startsWith('https://github.com/'));
  assert.ok(!JSON.stringify(edition).includes('revision'));
  await check("!document.querySelector('#featured-list')");
  await click('#feature-issue');
  await until("document.querySelector('#featured-list button:not(:disabled)')");
  const direct=await evaluate("document.querySelector('#featured-list a').href");
  assert.equal(direct,origin+'/discover?issue=local-'+date);
  await send('Page.navigate',{url:origin+'/discover?issue=sample'});
  await until("document.querySelectorAll('.local-card').length===6 && [...document.querySelectorAll('.local-card img')].every(image=>image.naturalWidth)");
  await check("!select('meta[name=local-editions]') && !select('.local-card h3 a') && !select('#feed').textContent.includes('缩窄')");
  await check("select('#issue-turn').hidden && !select('.cover-story') && select('.local-card.lead .pick-links').offsetHeight");
  await click('.local-card:not(.lead) button[aria-expanded=false]');
  await check("select('.local-card:not(.lead) .pick-details:not([hidden]) .pick-links').offsetHeight");
  await click('.local-card:not(.lead) button[aria-expanded=true]');
  await check("!performance.getEntriesByType('resource').some(entry=>/\\/api\\/(session|editorial|daily|resources)/.test(entry.name))");
  for (const width of [1440,960,768,390,320]) {
    await resize(width);
    await fit();
    if ([1440,390].includes(width)) await capture('home-sample-'+width);
  }
  await evaluate("select('#topics').value='设计工程'; select('#topics').dispatchEvent(new Event('change'))");
  await check("feed.children.length===1 && select('.local-card .monitor')");
  await click('.local-card .tile');
  await until("location.hash==='#dashboard-design' && document.querySelector('#story[open]')");
  await click('#close');
  await until("!location.hash && !document.querySelector('#story[open]')");
  await evaluate("select('#topics').value='交互动效'; select('#topics').dispatchEvent(new Event('change'))");
  await check("feed.children.length===1 && !select('#motion').hidden");
  await click('.local-card .tile');
  await until("location.hash==='#motion-1' && document.querySelector('#story[open] .stage')");
  await click('#close');
  await until("!location.hash && !document.querySelector('#story[open]')");
  await check("feed.children.length===1 && select('.local-card .stage')");
  await send('Page.navigate',{url:origin+'/'});
  await until("document.querySelector('#feed .local-card.lead')");
  await check("select('#issue-title').textContent==='看见变化' && feed.children.length===1 && !localScope.checked");
  await check("!select('.cover-story') && select('.local-card .study-label') && !select('#issue-turn').hidden");
  await check("select('.local-card h3 a').hostname==='tympanus.net' && select('.local-card h3 a').rel.includes('noreferrer')");
  await check("select('.local-card .pick-note').textContent.includes('缩窄') && select('.local-card .garden svg')");
  await check(`select('.local-card a[href="/skills#kubai-mobile-web"]') && select('.local-card a[href="/ai#garden-practice"]') && select('.local-card a[href="/ai#garden-resources"]')`);
  await check("performance.getEntriesByType('resource').every(entry=>new URL(entry.name).origin===location.origin && (!entry.name.includes('/api/') || /\\/api\\/(daily|lessons|session)$/.test(entry.name)))");
  for (const width of [1440,960,768,390,320]) {
    await resize(width);
    await fit();
    if ([1440,390].includes(width)) await capture('home-'+width);
  }
  await resize(1440);
  await click('.local-card .tile');
  await until("location.hash==='#garden' && document.querySelector('#story[open]')");
  await click('#close');
  await until("!location.hash && document.querySelector('.local-card.lead')");
  await evaluate("search.value='tympanus.net 缩窄';search.dispatchEvent(new Event('input'))");
  await check("feed.children.length===1 && select('.local-card .pick-byline a').href==="+JSON.stringify(direct));
  await evaluate("search.value='';search.dispatchEvent(new Event('input'))");
  await click('#issue-archive');
  await until("document.querySelector('#issue-list:not([hidden]) a')");
  await check(`select('#issue-list a[href="/discover?issue=2026-12-20"]') && select('#issue-list a[href="/discover?issue=local-${date}"]')`);
  await click('#issue-list a[href="/discover?issue=2026-12-20"]');
  await until("document.querySelector('#pick-garden')");
  await check("!select('.local-card') && select('#issue-meta').textContent.includes('样刊')");
  await send('Page.navigate',{url:direct});
  await until("document.querySelector('.local-card.lead')");
  await send('Page.navigate',{url:origin+'/editorial#preview'});
  await until("document.querySelector('#featured-list button:not(:disabled)')");
  await click('#featured-list button');
  await until("document.querySelector('#feature-issue:not(:disabled)')");
  await send('Page.navigate',{url:direct});
  await until("document.querySelector('#issue-list:not([hidden]) a')");
  await check("!select('.local-card') && select('#issue-title').textContent.includes('没有精选') && !select('meta[name=local-editions]')");
  await send('Page.navigate',{url:origin+'/editorial#preview'});
  await until("document.querySelector('#feature-issue:not(:disabled)')");
  await click('#feature-issue');
  await until("document.querySelector('#featured-list button:not(:disabled)')");
  await click('.tabs a[href="#selected"]');
  await until("document.querySelector('#picks .entry button:not(:disabled)')");
  await click('#picks .entry button:last-child');
  await until("document.querySelector('.review-actions input')");
  await evaluate("document.querySelector('.review-actions input').focus()");
  await send('Input.insertText',{text:'未提交的推荐语'});
  assert.equal(await evaluate(`(async()=>{
    const {token}=await (await fetch('/api/session')).json();
    const headers={'X-RainDesign-Token':token,'Content-Type':'application/json'};
    const {items}=await (await fetch('/api/editorial?state=selected',{headers})).json();
    const result=await fetch('/api/editorial',{method:'POST',headers,
      body:JSON.stringify({...items[0],action:'review',note:'另一个窗口保存的内容'})});
    return result.ok;
  })()`),true);
  await click('.review button[type=submit]');
  await until("document.querySelector('.message[role=alert]')?.textContent.includes('已保留')");
  await check("document.querySelector('.review-actions input').value.includes('未提交')");
  await click('.review button:has(+ button[type=submit])');
  await until("document.querySelector('#picks article p')?.textContent.includes('另一个窗口') && document.querySelector('#picks button:not(:disabled)')");
  await click('#picks .entry button:first-child');
  await until("document.querySelector('[role=status]').textContent.includes('待审核')");
  await click('.tabs a[href="#skipped"]');
  await until("document.querySelector('#picks article button:not(:disabled)')");
  await click('#picks .entry button:first-child');
  await until("document.querySelector('.tabs a[href=\"#pending\"]').textContent.includes('2')");
  await evaluate("location.hash='preview'");
  await until("document.querySelector('#issue-preview [role=status]')?.textContent.includes('已从预览排除')");
  await check("!document.querySelector('#featured-list')");
  await check("!document.querySelector('.issue-card') && document.querySelector('#issue-preview button').disabled");
  await click('.tabs a[href="#skipped"]');
  await ready();
  await check("performance.getEntriesByType('resource').every(entry=>new URL(entry.name).origin===location.origin && (!entry.name.includes('/api/') || /\\/api\\/(editorial|session)/.test(entry.name)))");
  await evaluate("window.beforeEditorialReload=true");
  await send('Page.reload');
  await until("!window.beforeEditorialReload && document.readyState==='complete'");
  await ready();
  await check("location.hash==='#skipped' && !document.querySelector('#picks article')");
  await click('.tabs a[href="#sources"]');
  await until("document.querySelector('#check-all:not(:disabled)')");
  await evaluate("window.savedConfirm=window.confirm;window.confirm=question=>{window.batchQuestion=question;return false}");
  await click('#check-all');
  await check("window.batchQuestion.includes('5 个来源') && window.batchQuestion.includes('加入待审核') && !document.querySelector('#check-all').disabled");
  await evaluate("window.confirm=window.savedConfirm;delete window.savedConfirm");
  await click('#check-all');
  await until("document.querySelector('.message[role=status]')?.textContent.includes('新增 6') && document.querySelector('[data-feed=nng] .outcome')?.textContent.includes('模拟网络断开')");
  await check("document.querySelector('.message[role=alert]').textContent.includes('Nielsen Norman Group')");
  await check("document.querySelectorAll('#feeds [data-feed]').length===17 && document.querySelectorAll('#feeds h2').length===5");
  await click('#feeds [role=group] button:nth-child(3)');
  await check("document.querySelectorAll('#feeds [data-feed]').length===3 && document.querySelector('#check-all').textContent.includes('1 个源')");
  await evaluate("document.querySelector('[data-feed=figma] [aria-expanded]').focus()");
  await check("document.activeElement.matches('[data-feed=figma] button[aria-expanded=false]')");
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r'});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  await until("document.querySelector('.feed-preview button:not(:disabled),.message[role=alert]')");
  assert.equal(await evaluate("document.querySelector('.message[role=alert]')?.textContent || ''"),'');
  await check("document.querySelector('.feed-preview a').hostname==='www.figma.com' && document.querySelector('.feed-preview a').rel.includes('noreferrer')");
  await check("document.querySelector('[data-feed=figma] .outcome').textContent.includes('已暂停')");
  for (const width of [1440,960,768,390,320]) {
    await resize(width);
    await fit();
    if ([1440,390].includes(width)) await capture('trial-'+width);
  }
  const pendingCount=()=>evaluate(`Number(document.querySelector('.tabs a[href="#pending"] span').textContent)`);
  const before=await pendingCount();
  await click('.feed-preview button');
  await until("document.querySelector('.feed-preview span.text-text-secondary')?.textContent==='待审核' && document.querySelector('#check-all:not(:disabled)')");
  assert.equal(await pendingCount(),before+1);
  await click('.feed-preview a[href="#pending"]');
  await ready();
  await until("document.querySelector('#picks article a[href^=\"https://www.figma.com/\"]')");
  await check("document.querySelectorAll('#picks article').length===1 && document.querySelector('#check-all').disabled");
  await resize(1440);
  await click('#picks .entry button:last-child');
  await until("document.querySelector('.review-actions input')");
  await choose(0,0);
  await choose(1,0);
  await evaluate("document.querySelector('.review-actions input').focus()");
  await send('Input.insertText',{text:'只保留参考链接'});
  await click('.review button[type=submit]');
  await until("document.querySelector('.message[role=status]').textContent.includes('已入选')");
  await click('.tabs a[href="#issue"]');
  await until("document.querySelector('#available button')");
  await click('#available button');
  await check("!document.querySelector('#lineup button[aria-haspopup=listbox]')");
  await click('#issue-editor .intro button');
  await until("document.querySelector('.issue-card.reference')");
  await check("!document.querySelector('.issue-card .art')");
  await click('#feature-issue');
  await until("document.querySelector('#featured-list button:not(:disabled)')");
  await send('Page.navigate',{url:origin+'/'});
  await until("document.querySelector('#feed .reference-only.lead')");
  await check("!select('.local-card .tile') && !select('.local-card .pick-links') && select('.local-card h3 a').hostname==='www.figma.com'");
  await evaluate("search.value='收藏参考';search.dispatchEvent(new Event('input'))");
  await until("document.querySelector('#feed .reference-only')");
  await resize(320);
  await fit();
  await resize(1440);
  await send('Page.navigate',{url:origin+'/editorial#sample'});
  await until("document.querySelectorAll('.issue-card').length===6");
  const destinations=await evaluate(`[...document.querySelectorAll('.issue-card')].map(card=>({
    detail:card.querySelector('a').href,
    practice:card.querySelector('a[href^="/ai#"],a[href^="/motion#"]').href,
    skill:card.querySelector('a[href^="/skills#"]').href,
    source:card.querySelector('a[href^="https://github.com/"]').href,
    result:card.querySelector('a[href$="-result"]')?.href,
    resource:card.querySelector('a[href$="-resources"],a[href^="/learn?"]')?.href
  }))`);
  assert.equal(destinations.find(item=>item.detail.endsWith('#example-mobile')).skill,origin+'/skills#prototype');
  const navigate=async (url,selector)=>{
    await send('Page.navigate',{url});
    await until("location.href==="+JSON.stringify(url)+" && document.querySelector("+JSON.stringify(selector)+")");
  };
  for (const item of destinations) {
    await navigate(item.detail,'#story[open]');
    await navigate(item.skill,'#skill-detail[open] #source-link');
    assert.equal(await evaluate("document.querySelector('#source-link').href"),item.source);
    const path=new URL(item.practice);
    await navigate(item.practice,path.pathname==='/motion'?'#player[open]':path.hash==='#dashboard'?
      '#story[open] #board-practice:not([hidden])':path.hash==='#garden-practice'?
      '#story[open] #garden-practice:not([hidden])':'#story[open] .study-model');
    if (item.result) {
      const fragment=new URL(item.result).hash.replace('#dashboard-', '#board-');
      await navigate(item.result,'#story[open] '+fragment+':not([hidden])');
    }
    if (item.resource) {
      const fragment=new URL(item.resource).hash.replace('#dashboard-', '#board-');
      await navigate(item.resource,fragment?'#story[open] '+fragment+':not([hidden])':'#lesson:not([hidden])');
    }
  }
  console.log('Editorial sources, review conflicts, downloads, issue previews, withdrawal and six linked learning paths passed');
}
