import assert from 'node:assert/strict';
import {join} from 'node:path';
import {readFile,writeFile} from 'node:fs/promises';
import {setTimeout as wait} from 'node:timers/promises';

export async function testCatalog({evaluate,until,send,resize,origin,directory}) {
  const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
  const check=async expression=>assert.ok(await evaluate(expression),expression);
  const navigationStyle=()=>evaluate(`(()=>{
    const nav=document.querySelector('.site-primary');
    const active=getComputedStyle(nav.querySelector('[aria-current]'));
    const brand=getComputedStyle(document.querySelector('.brand'));
    const search=getComputedStyle(document.querySelector('#board-search [role=group]') || document.querySelector('.search-box,.search'));
    const bounds=nav.getBoundingClientRect();
    return [bounds.left,bounds.top,getComputedStyle(nav).backgroundColor,
      active.color,active.backgroundColor,active.fontSize,active.fontWeight,active.borderRadius,
      brand.fontSize,brand.fontWeight,brand.letterSpacing,search.height,search.borderRadius,
      getComputedStyle(document.querySelector('.workspace')).backgroundColor];
  })()`);
  await until("!!document.querySelector('#board-search input')");
  const libraryStyle=await navigationStyle();
  let railStyle;
  const query=text=>evaluate(`document.querySelector('#query').value=${JSON.stringify(text)};document.querySelector('#query').dispatchEvent(new Event('input'))`);
  const capture=async name=>{
    if (process.env.RD_CAPTURE!=='1') return;
    const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:90});
    await writeFile('artifacts/catalog-'+name+'.jpg',Buffer.from(data,'base64'),{mode:0o600});
  };
  const fit=async name=>{
    await until("!!document.querySelector('#board-search input')");
    await check(`document.querySelector('.site-primary [aria-current]').dataset.section==='${name==='skills'?'resources':name}' && document.querySelectorAll('.site-primary [data-section][aria-current]').length===1 && document.querySelectorAll('.section-links [aria-current]').length===1`);
    await check("performance.getEntriesByType('resource').every(entry=>new URL(entry.name).origin===location.origin && (!entry.name.includes('/api/') || entry.name.endsWith('/api/lessons')))");
    for (const width of [320,390,768,885,960,961,1060,1440]) {
      await resize(width);
      await check("document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll('.site-primary,.resource-card,.skill-card')].every(item=>item.scrollWidth<=item.clientWidth+1)");
      await check("document.querySelector('.section-title').getBoundingClientRect().left>=document.querySelector('#sidebar').getBoundingClientRect().right");
      await check("document.querySelector('#side-content .site-primary') && !document.querySelector('.library-header .site-primary')");
      if (name==='skills') await check("document.querySelectorAll('#skill-groups a').length===12 && [...document.querySelectorAll('#skill-groups a')].every(tab=>tab.offsetWidth && tab.getBoundingClientRect().right<=innerWidth)");
      if (width===390) {
        await click('#menu-toggle');
        await check("document.querySelector('#side-content').offsetHeight>0 && document.querySelector('#section-ai').offsetWidth && document.querySelector('#side-content .section-links [aria-current]').offsetWidth && !document.querySelector('.workspace .section-links')");
        await check("document.querySelector('#site-directory a').search==='?collection=library' && document.querySelector('.site-primary [data-section][aria-current]').nextElementSibling.matches('.site-secondary:not([hidden])')");
        await evaluate("document.querySelector('.section-links [aria-current]').focus()");
        for (const type of ['keyDown','keyUp']) await send('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape'});
        await check("document.activeElement.matches('#menu-toggle') && document.activeElement.ariaExpanded==='false'");
        await check("!document.querySelector('#side-content').offsetHeight");
      }
      if (width===1440) {
        const style=await navigationStyle();
        assert.deepEqual(style.slice(8),libraryStyle.slice(8),name+' should match the collection brand and search');
        railStyle??=style;
        assert.deepEqual(style,railStyle,name+' should match the inspiration sidebar');
        await click('#rail-toggle');
        await check("document.querySelector('#rail-toggle').ariaExpanded==='false' && !document.querySelector('#side-content').offsetHeight");
        await check("!document.querySelector('.library-header .site-primary') && document.querySelectorAll('.site-primary').length===1 && document.querySelector('#side-content .site-primary') && !document.querySelector('.workspace .section-links')");
        await click('#rail-toggle');
        await check("document.querySelector('#side-content .site-primary').offsetWidth && document.querySelector('#side-content .section-links [aria-current]').offsetWidth");
      }
      if (width===390 || width===1440) {
        await click('#board-search');
        await check("document.activeElement.matches('#query,#board-search input') && document.activeElement.clientWidth>150 && document.documentElement.scrollWidth<=innerWidth");
        await evaluate("document.activeElement.blur()");
      }
      if (width===390 || width===1440) await capture(name+'-'+width);
    }
  };
  await send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:directory});
  await send('Page.navigate',{url:origin+'/'});
  await until("document.querySelector('#feed .cover-story')");
  await query('纸艺课海报与报名页');
  await check("document.querySelector('.tile[href=\"#garden\"]')");
  await query('');
  await click('#issue-dates a[href$="2026-12-20"]');
  await until("document.querySelectorAll('.quick-practice').length===5");
  await fit('inspiration');
  await query('kubai-agent-loaders');
  await check("document.querySelector('#matches a[href=\"/skills#kubai-agent-loaders\"]')");
  await query('');
  await click('.tile[href="#garden"]');
  await check("document.querySelector('#story[open] #links a[href=\"/skills#kubai-mobile-web\"]')");
  await check("document.querySelector('#story[open] #links a[href=\"/skills#S05\"]')");
  await click('#close');
  await until("!location.hash && !document.querySelector('#story').open");
  await click('.quick-practice[href="#garden-practice"]');
  await check("document.querySelector('#story').open && !document.querySelector('#garden-practice').hidden");
  await click('#close');
  await until("!location.hash && !document.querySelector('#story').open");
  await click('.site-primary [data-section=resources]');
  await check("location.pathname==='/discover' && document.querySelector('#directory-resources a[href=\"/skills\"]').offsetWidth");
  await until("document.querySelector('.section-links a[href=\"/skills\"]')?.offsetWidth");
  await click('.section-links a[href="/skills"]');
  const allSkills="typeof designGuide!=='undefined' && document.querySelectorAll('.skill-card').length===designGuide.skills.length";
  const emilSkills="document.querySelectorAll('.skill-card').length===designGuide.skills.filter(item=>item.author==='Emil Kowalski').length";
  await until(allSkills);
  await until("!!document.querySelector('#board-search input') && !!document.querySelector('#board-author button')");
  await check("!document.querySelector('.search').offsetWidth && !document.querySelector('#skill-source').offsetWidth");
  await fit('skills');
  await check("new Set(designGuide.skills.map(item=>item.source)).size===designGuide.skills.length && designGuide.skills.every(item=>item.source.startsWith('https://github.com/') && item.source.endsWith('/SKILL.md'))");
  await check("designGuide.skills.filter(item=>item.demo).length===39 && designGuide.skills.filter(item=>item.demo).every(item=>item.source.endsWith('/'+item.name+'/SKILL.md') && item.demo.startsWith('https://'))");
  await check("designGuide.skills.length===125 && new Set(designGuide.skills.map(item=>item.name)).size===125 && new Set(designGuide.skills.map(item=>item.category)).size===10");
  await check("designGuide.skills.filter(item=>item.repo==='ibelick/skills').length===4 && document.querySelectorAll('.skill-card small span').length===39");
  await check("designGuide.skills.every(skill=>document.querySelector('.skill-card[href=\"#'+skill.name+'\"] .skill-credit').textContent.includes(skill.author))");
  await click('#export-skills');
  let index;
  for (let attempt=0;attempt<80 && !index;attempt++) {
    await wait(50);
    index=await readFile(join(directory,'RainDesign-skills.json'),'utf8').then(JSON.parse).catch(()=>null);
  }
  assert.deepEqual(index.map(item=>item.source),await evaluate('designGuide.skills.map(item=>item.source)'));
  assert.ok(index.every(item=>item.author && item.note && item.category && !item.text));
  await click('.skill-card[href="#frontend-design"]');
  await check("document.querySelector('#category-exercise a').hash==='#garden' && document.querySelector('#category-exercise p').textContent.includes('海报')");
  await check("document.querySelector('#skill-detail').open && document.querySelector('#demo-link').hidden && !document.querySelector('#demo-link').hasAttribute('href') && document.querySelector('#source-link').href.endsWith('/frontend-design/SKILL.md')");
  await click('#close');
  await until("!location.hash");
  await query('思考 等待');
  await check("document.querySelectorAll('.skill-card').length===1");
  await click('.skill-card');
  await check("location.hash==='#kubai-agent-loaders' && document.querySelector('#skill-detail').open && document.querySelector('#lesson-skill').hidden");
  await check("document.querySelector('#demo-link').href==='https://vibedesign.tips/zh/031-agent-loaders/' && document.querySelector('#source-link').href==='https://github.com/kubai087/vibedesign-skills/blob/main/skills/kubai-agent-loaders/SKILL.md'");
  await evaluate("Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}})");
  await click('#copy-source');
  await check("window.copied===document.querySelector('#source-link').href");
  await click('#close');
  await until("!location.hash");
  await query('');
  await evaluate("document.querySelector('#skill-source').value='Emil Kowalski';document.querySelector('#skill-source').dispatchEvent(new Event('change'))");
  await check(emilSkills+" && document.querySelector('.skill-card[href=\"#gestures\"]')");
  for (const key of ['taste','review','typography','color','layout','motion','interaction','components','effects','accessibility']) {
    await click('#skill-groups a[href$="category='+key+'"]');
    await until("location.search==='?category="+key+"' && document.querySelector('#catalog .skill-card')");
    await check("document.querySelectorAll('.skill-card').length===designGuide.skills.filter(item=>item.category===categories[selectedGroup]).length && [...document.querySelectorAll('.skill-card small')].every(item=>item.textContent.startsWith(categories[selectedGroup]))");
  }
  await click('#skill-groups a[href$="category=lessons"]');
  await until("document.querySelectorAll('.skill-card').length===6 && document.querySelector('.skill-card[href=\"#S05\"]')");
  await check("[...document.querySelectorAll('.skill-card')].every(card=>card.querySelector('small span').textContent==='可下载')");
  await until("!!document.querySelector('#board-search input')");
  await check("!document.querySelector('#board-author') && document.querySelector('#skill-source').hidden");
  await query('S05');
  await check("document.querySelectorAll('.skill-card').length===1");
  await click('.skill-card');
  await check("location.hash==='#S05' && document.querySelector('#skill-detail').open && document.querySelectorAll('#skill-detail dd').length===3");
  await evaluate("Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}})");
  await click('#copy-skill');
  const source=await readFile('teaching/student/critique-visual-choices/SKILL.md','utf8');
  assert.equal(await evaluate('window.copied'),source);
  await click('#get-skill');
  let downloaded='';
  for (let attempt=0;attempt<80 && !downloaded;attempt++) {
    await wait(50);
    downloaded=await readFile(join(directory,'SKILL.md'),'utf8').catch(()=>'');
  }
  assert.equal(downloaded,source);
  await evaluate('history.back()');
  await until("!document.querySelector('#skill-detail').open && !location.hash");
  await check("document.querySelector('#query').value==='S05'");
  await evaluate('history.forward()');
  await until("document.querySelector('#skill-detail').open && location.hash==='#S05'");
  await resize(320);
  await check("document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth");
  await click('#close');
  await until("!location.hash");
  await query('no-such-skill');
  await check("!document.querySelector('#no-results').hidden");
  await click('#no-results button');
  await check("document.querySelectorAll('.skill-card').length===6");
  await click('#menu-toggle');
  await click('.section-links a[href="/resources"]');
  await until("document.querySelectorAll('.handbook article').length===6");
  await check("document.querySelectorAll('.handbook article a').length===18 && document.querySelector('.section-links [aria-current]').pathname==='/resources'");
  await fit('resources');
  await check("!document.querySelector('#board-author') && !!document.querySelector('#board-search input')");
  const handbook="location.pathname==='/resources' && document.querySelectorAll('.handbook article').length===6";
  await click('.handbook article a[href$="#garden"]');
  await until("document.querySelector('#story[open] #garden-design:not([hidden])')");
  await click('#close');
  await until(handbook);
  await click('.handbook article a[href$="#kubai-mobile-web"]');
  await until("document.querySelector('#skill-detail[open] #category-exercise a')?.hash==='#garden-practice'");
  await click('#category-exercise a');
  await until("document.querySelector('#story[open] #garden-practice:not([hidden])')");
  await click('#close');
  await until(handbook);
  await click('.handbook article a[href*="lesson=5"]');
  await until("document.querySelector('#composer:not([hidden])') && document.querySelector('.back-to-handbook')");
  await click('.back-to-handbook');
  await until(handbook);
  await until("!!document.querySelector('#board-search input')");
  await query('kubai-crowded-layouts');
  await check("document.querySelector('.tool-grid a').hash==='#kubai-crowded-layouts'");
  await query('报名页模板');
  await check("document.querySelectorAll('.resource-card').length===1 && document.querySelector('.resource-card').hash==='#garden-resources'");
  await query('');
  for (const [key,count] of Object.entries({templates:3,prompts:3,files:3,tools:9})) {
    await click('.section-links a[href="/resources#'+key+'"]');
    await until(`document.querySelector('.section-links [aria-current]').hash==='#${key}' && document.querySelectorAll('.resource-card').length===${count}`);
    if (key==='files') await check("document.querySelectorAll('.resource-card[download]').length===2");
    await check("document.querySelector('.section-title').textContent===document.querySelector('.section-links [aria-current]').textContent");
  }
  await query('Figma');
  await check("document.querySelector('.tool-grid .resource-card strong').textContent==='Figma' && !document.querySelector('.tool-grid .art')");
  await check("document.querySelectorAll('.resource-card').length===1 && document.querySelector('.resource-card').hash==='#figma.com'");
  await click('.resource-card');
  await until("location.pathname==='/learn' && location.hash==='#figma.com' && document.getElementById('figma.com')");
  await send('Page.navigate',{url:origin+'/resources#templates'});
  await until("document.querySelectorAll('.resource-card').length===3");
  await click('.resource-card[href$="#garden-resources"]');
  await until("document.querySelector('#story[open] #garden-resources:not([hidden])')");
  await send('Network.enable');
  await send('Network.setBlockedURLs',{urls:['*/api/lessons']});
  await send('Page.navigate',{url:origin+'/skills#gestures'});
  await until("document.querySelector('#skill-detail[open]') && document.querySelector('#notice').textContent.includes('站内练习暂时')");
  await check(allSkills+" && document.querySelector('#source-link').href==='https://github.com/emilkowalski/skills/blob/main/skills/gestures/SKILL.md'");
  console.log('Navigation, gallery shortcuts, Skill lookup and download, resource filters, legacy destinations and mobile layout passed');
}
