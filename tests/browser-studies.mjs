import {writeFile} from 'node:fs/promises';
import {setTimeout as wait} from 'node:timers/promises';

export async function testStudies({evaluate,until,send,resize,origin}) {
  let count=0;
  async function check(expression) {
    if (!await evaluate(expression)) throw Error(expression);
    count++;
  }
  const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
  async function capture(name) {
    if (process.env.RD_CAPTURE!=='1') return;
    await wait(250);
    const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:91});
    await writeFile('artifacts/v112-'+name+'.jpg',Buffer.from(data,'base64'),{mode:0o600});
  }
  await check("location.origin==='http://127.0.0.1:8491' && !$('#nav-studies').hidden");
  await click('#nav-studies');
  await until("document.querySelector('.picture img')?.naturalWidth");
  await check("study.id==='dashboard' && $('#prepare').disabled && $('#switcher').children.length===3");
  for (const id of ['dashboard','assistant','membership']) {
    await click('[data-study="'+id+'"]');
    for (let index=0;index<3;index++) {
      await until("[...document.querySelectorAll('.picture img')].filter(image=>image.naturalWidth===720).length===2");
      await check("stepIndex==="+index+" && $('#question').textContent===study.steps[stepIndex].question && location.search.endsWith('step='+(stepIndex+1))");
      if (!index) await capture(id);
      if (await evaluate("Boolean($('.interrupt'))")) {
        await click('.interrupt');
        await check("interrupted && $('#question').textContent.includes('异常')");
        if (id==='membership') {
          await check("!$('.interrupt') && $('.continue').textContent.includes('查询')");
          await capture('timeout');
          await click('.continue');
          await check("stepIndex===2 && !interrupted && $('#mock').textContent.includes('已领取')");
          await click('[data-step="1"]');
        } else {
          await click('.recover');
          await check("!interrupted && Boolean($('.interrupt'))");
        }
      }
      for (const width of [320,375,768,1440]) {
        await resize(width);
        await check("document.documentElement.scrollWidth<=innerWidth && $('#mock').scrollWidth<=$('#mock').clientWidth");
        if (width===375 && id==='membership' && !index) await capture('narrow');
      }
      await click('.continue');
    }
  }
  await click('.continue');
  await click('.back');
  await check('stepIndex===0');
  await click('.picture');
  await until("detail.open && $('#original').naturalWidth");
  await check("$('#observation').textContent.includes('截图观察') && $('#interpret').textContent.includes('借鉴建议')");
  await click('#toggle');
  await click('#dismiss');
  await click('[data-step="2"]');
  await click('.pick-ref');
  await check('selected().size===2');
  await click('[data-study="assistant"]');
  await check('selected().size===0');
  await click('[data-study="membership"]');
  await check('selected().size===2');
  await click('#prepare');
  await until('review.open');
  await check("$('#chosen').children.length===2 && $('#goal').value===study.goal");
  await click('#chosen input');
  await check("$('#chosen textarea').disabled && $('#summary').textContent.includes('新增 1 张')");
  await click('#chosen input');
  await evaluate("$('#chosen textarea').value='我的借鉴点'; $('#project-name').value='会员设计练习'");
  await click('#confirm');
  await until("document.querySelector('#saved a')");
  await check("!review.open && !selected().size");
  await click('#select-all');
  await click('#prepare');
  await until('review.open');
  await evaluate("$('#destination').selectedIndex=1;updatePreview()");
  await check("$('#summary').textContent.includes('新增 4 张') && document.querySelectorAll('#chosen textarea:disabled').length===2");
  await capture('append');
  await resize(320);
  await check('review.scrollWidth<=review.clientWidth');
  await resize(1440);
  await click('#confirm');
  await until("!review.open && $('#saved').textContent.includes('4 张')");
  await click('#select-all');
  await click('#prepare');
  await until('review.open');
  await evaluate("$('#destination').selectedIndex=1;updatePreview()");
  await check("$('#confirm').disabled");
  await click('#cancel');
  await click('#saved a');
  await until("document.querySelector('#references article') && !busy");
  await check("board.items.length===6 && board.items[0].note==='我的借鉴点' && board.name==='会员设计练习' && board.notes.includes('待验证')");
  await check("(async()=>{const manifest=(await request('/api/boards/preview',{id:board.id,revision:board.revision})).manifest;return manifest.omitted===6 && manifest.references.length===0})()");
  await check("(async()=>{const manifest=(await request('/api/boards/preview',{id:board.id,revision:board.revision,unlisted:true})).manifest;return manifest.references.length===6 && manifest.references.every(item=>item.note && !item.url && !item.file)})()");
  await send('Page.navigate',{url:origin+'/studies?id=assistant&step=2'});
  await until("document.querySelector('.continue')");
  await check("study.id==='assistant' && stepIndex===1");
  await evaluate("window.reloading=true");
  await send('Page.reload');
  await until("!window.reloading && document.querySelector('.continue')");
  await check("study.id==='assistant' && stepIndex===1");
  await check("performance.getEntriesByType('resource').every(entry=>new URL(entry.name).origin===location.origin)");
  console.log('studies',count);
}
