import {writeFile} from 'node:fs/promises';
import {setTimeout as wait} from 'node:timers/promises';

export async function testDirections({evaluate,until,send,resize,origin}) {
  let checks=0;
  async function check(expression) {
    if (!await evaluate(expression)) throw Error('Direction check failed '+expression);
    checks++;
  }
  const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
  async function capture(name) {
    if(process.env.RD_CAPTURE!=='1') return;
    await wait(350);
    const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:91});
    await writeFile('artifacts/v111-'+name+'.jpg',Buffer.from(data,'base64'),{mode:0o600});
  }
  await check("location.origin==='http://127.0.0.1:8484'");
  await send('Page.navigate',{url:origin+'/gallery'});
  await until("document.querySelector('#directions button') && document.querySelector('.pick')");
  await check("Object.keys(directions).length===5 && [...$('#directions').children].every(button=>Number(button.querySelector('small').textContent)>0)");
  await check("(async()=>{await Promise.all(all.map(async item=>{const image=new Image();image.src='/covers/'+item.id;await image.decode();if(image.naturalWidth!==720 || image.naturalHeight!==440) throw Error(item.id)}));return true})()");
  await capture('gallery');
  await click('[data-direction="dashboard"]');
  await check("visible.every(row=>row.labels.directions.includes('B 端后台')) && visible.some(row=>row.kind==='demo')");
  await click('.pick');
  await click('#toggle-tools');
  await check("$('[data-kind=demo]').offsetHeight>0");
  await click('[data-kind="demo"]');
  await check("visible.every(row=>row.kind==='demo') && visible.length>=2 && $('#visual-export').hidden");
  await capture('dashboard');
  await evaluate("window.beforeReload=true");
  await send('Page.reload');
  await until("!window.beforeReload && document.querySelector('.pick')");
  await check("filters.get('kind')==='demo' && filters.get('direction')==='dashboard' && visible.every(item=>item.kind==='demo')");
  await check("$('#tools').offsetHeight>0 && $('#toggle-tools').getAttribute('aria-expanded')==='true'");
  await click('#toggle-tools');
  await check("!$('#tools').offsetHeight && $('#toggle-tools').textContent.includes('公开演示')");
  await click('.pick');
  await click('[data-direction="mobile"]');
  await check("picks.size===1 && visible.every(item=>item.labels.directions.includes('移动端界面'))");
  await click('.pick');
  await click('#add-picks');
  await until('picker.open');
  await check("$('#chosen-images').children.length===2");
  await evaluate("$('#create-name').value='跨方向示例'");
  await click('#confirm-picks');
  await until("!picker.open && $('#toast a')");
  await check("(async()=>{const board=(await request('/api/boards')).boards[0];return board.keys.length===2})()");
  await until("$('#toast').hidden");
  for (const width of [1440,768,375,320]) {
    await resize(width);
    await check('document.documentElement.scrollWidth<=innerWidth');
    if(width===375) {
      await capture('mobile');
      await click('#toggle-tools');
      await check("$('#tools').offsetHeight>0 && $('#toggle-tools').getAttribute('aria-expanded')==='true'");
      await click('#toggle-tools');
      await check("!$('#tools').offsetHeight && $('#toggle-tools').getAttribute('aria-expanded')==='false'");
    }
    await click('.visual-card');
    await click('#zoom-component');
    await check("viewer.open && viewer.scrollWidth<=viewer.clientWidth && !$('#zoom-component').hidden && $('#frame').classList.contains('zoomed')");
    if(width===375) await capture('zoom');
    await click('#close');
  }
  await resize(1440);
  await click('.visual-card');
  await click('#annotate');
  await check("!$('#annotation').hidden && $('#save').offsetHeight>0");
  await click('#direction-options input[value="移动端界面"]');
  await click('#save');
  await until('!busy && !viewer.open');
  await check("!visible.some(item=>item.status==='confirmed') && all.some(item=>item.status==='confirmed' && item.labels.directions.join()==='设计系统')");
  await click('#clear');
  await click('[data-direction="saas"]');
  await evaluate("describe('SaaS 官网')");
  await check("visible.length>1 && visible.every(item=>item.labels.directions.includes('SaaS 官网'))");
  await click('#clear');
  await click('[data-direction="system"]');
  await check("(async()=>{const result=await request('/api/visuals?direction=system'); return result.total===visible.filter(row=>row.resources.length).length && result.images.every(row=>row.labels.directions.includes('设计系统') && row.resources.length && !row.image_key)})()");
  await click('[data-direction="mobile"]');
  const inbox=await evaluate("$('#related-inbox').href");
  await send('Page.navigate',{url:inbox});
  await until("document.querySelector('.direction-evidence')");
  await check("state.direction==='mobile' && !state.category && document.querySelector('.direction-evidence').textContent.includes('域名')");
  await click('#missing-shot');
  await check("document.querySelectorAll('.preview-card').length===1 && $('.preview-card').textContent.includes('mobbin.com/demo')");
  await click('#folder-hints');
  await check("document.querySelectorAll('.preview-card').length===2");
  await check("location.search.includes('missing=1') && location.search.includes('folder_hints=1') && !location.search.includes('mobbin')");
  await evaluate("window.beforeInboxReload=true");
  await send('Page.reload');
  await until("!window.beforeInboxReload && document.querySelector('#missing-shot:checked') && document.querySelector('.preview-card')");
  await check("state.folderHints && state.missing && state.direction==='mobile' && $('#direction-gallery').href.endsWith('direction=mobile')");
  await capture('inbox');
  await click('#batch-toggle');
  await click('.batch-pick input');
  await click('#batch-open');
  await until("document.querySelector('#batch-dialog[open]')");
  await check("!$('#batch-allow').checked && $('#batch-start').disabled");
  await check("performance.getEntriesByType('resource').every(entry=>new URL(entry.name).origin===location.origin)");
  await send('Page.navigate',{url:origin+'/gallery?kind=demo'});
  await until("document.querySelector('.method-link[href^=\"/#ref-\"]')");
  await click('.visual-card');
  await check("!$('#reuse').hidden && !$('#prompt').textContent.includes('单文件 HTML')");
  await evaluate("$('.editor-fields input').value='课程经营';$('.editor-fields input').dispatchEvent(new Event('input'))");
  await click('.editor-modes button:last-child');
  await check("$('#prompt').textContent.includes('单文件 HTML') && $('#prompt').textContent.includes('课程经营') && !dirty");
  await click('#close');
  await until("!viewer.open");
  await click('.method-link[href^="/#ref-"]');
  await until("document.querySelector('#story[open] #intent button')");
  await check("document.querySelector('#actions a[download]').href===document.querySelector('#preview img').src");
  await evaluate("document.querySelectorAll('#variables input').forEach((input,index)=>{input.value=['课程经营看板','筛选异常订单'][index];input.dispatchEvent(new Event('input'))})");
  for (const choice of ['last','first']) {
    await click('#intent button:'+choice+'-child');
    await check("['课程经营看板','筛选异常订单'].every(value=>document.querySelector('#text').textContent.includes(value))");
    await check("document.querySelector('#text').textContent.includes('HTML')==="+(choice==='last'));
  }
  await resize(320);
  await check("document.querySelector('#story').scrollWidth<=document.querySelector('#story').clientWidth");
  console.log('directions',checks);
}
