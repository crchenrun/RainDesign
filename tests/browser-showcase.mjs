import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';

export async function testShowcase({evaluate,until,send,resize,origin}) {
  const check=async expression=>assert.ok(await evaluate('Boolean('+expression+')'),expression);
  const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
  const routes=[
    ['/','#tile-press-shelf'],['/discover?issue=archive','#issue-list a'],
    ['/discover?issue=all#ref-demo','#feed .tile'],['/ai','#curriculum:not([hidden])'],
    ['/skills#brand-visual-language','#skill-detail[open]'],['/resources','.handbook'],
    ['/resources#files','.resource-card'],['/prompts','#feed .tile'],['/motion','#examples article'],
    ['/insights','.insight-row'],['/learn?path=guide','#guide-grid a'],
    ['/learn?path=tools','.tool-list'],['/learn?path=skill','.skill-demo'],
    ['/learn?lesson=1','.practice-actions a'],['/practice','#lab'],
    ['/practice?case=enroll','#enrollment'],['/practice?case=visual','#visual-lab'],
    ['/practice?case=revision','#revision-lab'],['/practice?case=search','#project'],
    ['/ai#garden-practice','#garden-practice:not([hidden])'],['/ai#dashboard-resources','#board-steps [aria-current]']
  ];
  const go=async (path,selector)=>{
    await send('Page.navigate',{url:origin+path});
    await until("location.href.startsWith("+JSON.stringify(origin+path)+") && document.readyState==='complete' && !!document.querySelector("+JSON.stringify(selector)+")");
    if (path.startsWith('/practice')) await until("document.querySelector('#practice-status').hidden");
    await check("showcaseMode && !document.querySelector('#section-space, #scope:not([hidden])')");
    await check("performance.getEntriesByType('resource').every(entry=>entry.name.startsWith(location.origin+'/') && !entry.name.includes('/api/') && entry.responseStatus<400)");
    await check("[...document.images].every(image=>image.loading==='lazy'||image.naturalWidth)");
    const paths=await evaluate("[...new Set([...document.links].filter(link=>link.origin===location.origin && link.protocol===location.protocol).map(link=>link.pathname))]");
    for (const link of paths) {
      if (!checked.has(link)) {
        assert.equal((await fetch(origin+link,{method:'HEAD',redirect:'manual'})).status,200,path+' links to '+link);
        checked.add(link);
      }
    }
  };
  const checked=new Set();
  for (const [path,selector] of routes) await go(path,selector);
  await go('/','#tile-linear-board');
  for (const width of [1440,390,320]) {
    await resize(width);
    await check("document.documentElement.scrollWidth<=innerWidth");
    if (process.env.RD_CAPTURE==='1') {
      const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:92});
      await writeFile('artifacts/showcase-'+width+'.jpg',Buffer.from(data,'base64'));
    }
  }
  await click('#tile-linear-board');
  await click('.print-tools button:nth-child(2)');
  await check("document.querySelector('#preview svg title').textContent.includes('按编号排列')");
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await until("!location.hash && !document.querySelector('dialog[open]')");
  await evaluate("search.value='Dear Data';search.dispatchEvent(new Event('input'))");
  await check("feed.childElementCount===1 && select('#tile-dear-data') && select('#scope').hidden");
  await evaluate("search.value='';search.dispatchEvent(new Event('input'))");
  await check("select('#tile-press-shelf') && select('#scope').hidden");
  for (const path of ['/api/session','/api/lessons','/api/resources','/api/daily','/api/gallery','/api/editorial','/editorial','/data/library.sqlite3','/covers/test','/server.py','/missing']) {
    assert.equal((await fetch(origin+path)).status,404,path);
  }
  assert.ok([405,501].includes((await fetch(origin+'/api/resources',{method:'POST'})).status));
  console.log('Showcase passed:',routes.length,'page states,',checked.size,'link paths, no private requests, keyboard, search, 404 and write rejection');
}
