import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';

export async function testDetails({evaluate,until,send,resize,origin,directory}) {
  const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
  const act=name=>click('[data-action='+name+']');
  const check=async expression=>assert.ok(await evaluate(expression),expression);
  const type=(selector,text)=>evaluate(`(()=>{
    const field=document.querySelector(${JSON.stringify(selector)});
    field.value=${JSON.stringify(text)};
    field.dispatchEvent(new Event('input',{bubbles:true}));
  })()`);
  const fit=()=>check("['#story','#preview','#method'].every(key=>select(key).scrollWidth<=select(key).clientWidth+1)");
  const capture=async name=>{
    if (process.env.RD_CAPTURE!=='1') return;
    const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:90});
    await writeFile('artifacts/study-'+name+'.jpg',Buffer.from(data,'base64'),{mode:0o600});
  };
  await send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:directory});
  await send('Page.navigate',{url:origin+'/discover?issue=2026-12-20'});
  await until("document.querySelector('#feed a[href=\"#example-landing\"]')");
  await evaluate("Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}})");
  const samples=[['landing','山野周末','共 0 条路线'],['mobile','晨间手冲','冰美式'],['pricing','工作室订阅','¥1872']];
  for (const [id,title,expectation] of samples) {
    await resize(1366);
    await click('#feed a[href="#example-'+id+'"]');
    await until("document.querySelector('.study-reference img')?.naturalWidth>0");
    await check("document.querySelectorAll('.study-marker').length===3 && select('#actions a[download]') && !select('#study-views').hidden");
    await capture(id+'-design');
    await click('.study-marker:nth-of-type(2)');
    await check("select('.study-insights button:nth-child(2)').ariaPressed==='true'");
    await click('.study-insights button:last-child');
    await check("select('.study-marker:last-child').ariaPressed==='true'");
    await type('#variables input',title);
    for (const width of [320,390,768]) {
      await resize(width);
      await fit();
      await check("select('.study-caption').offsetHeight>0 && select('.study-caption strong').textContent===select('.study-insights button:last-child strong').textContent");
      if (width===390 && id==='mobile') await capture('mobile-note');
    }
    await click('#method .study-next');
    await check(`location.hash==='#example-${id}-practice' && select('.study-brand').textContent==='${title}'`);
    if (id==='landing') {
      await act('explore');
      await act('short');
      await act('advanced');
      await check("!select('.study-line') && select('.study-page p').textContent.includes('没有符合')");
      await act('short');
      await check("select('.study-line').textContent.includes('山脊穿越')");
      await act('short');
    } else if (id==='mobile') {
      await act('second');
      await check("select('.study-page').innerText.includes('榛果糖浆')");
      await act('back');
      await act('new');
      await check("!select('.study-page').innerText.includes('最近制作')");
      await act('second');
      await check("select('.study-page').innerText.includes('冰块')");
      await act('back');
      await check("select('[data-action=new]').ariaPressed==='true'");
    } else {
      await act('monthly');
      await act('minus');
      await act('minus');
      await check("select('[data-action=minus]').disabled && select('.study-feedback').textContent.includes('¥49')");
      for (let count=0;count<3;count++) await act('plus');
      await act('annual');
      await check("select('.study-plans').textContent.includes('¥4752') && select('.study-plans').textContent.includes('¥1872')");
    }
    await click('#study-views button:first-child');
    await check(`location.hash==='#example-${id}' && select('#variables input').value==='${title}'`);
    await click('#study-views button:last-child');
    await click('#copy');
    await check(`window.copied===select('#text').textContent && copied.includes('${title}') && copied.includes('${expectation}')`);
    await type('#variables input','</script><img>');
    await check("!select('.study-model img') && select('.study-brand').textContent==='</script><img>'");
    await type('#variables input',title);
    for (const width of [320,390,768,1366]) {
      await resize(width);
      await fit();
    }
    await capture(id+'-practice');
    await click('#method .study-next');
    const file=join(directory,title+'.html');
    let content='';
    for (let count=0;count<80 && !content;count++) {
      await wait(50);
      content=await readFile(file,'utf8').catch(()=>'');
    }
    assert.ok(content.includes(title) && !content.includes('/prompt-examples/'));
    await click('#close');
    await until("!location.hash && !select('#story').open");
  }
  await click('#feed a[href="#enroll"]');
  await check("select('#study-views').hidden && !select('.study-model') && select('#preview .confirm')");
  await send('Page.navigate',{url:origin+'/ai'});
  await until("document.querySelector('#curriculum:not([hidden])')");
  await type('#query','年付');
  await click('#feed a[href="#example-pricing-practice"]');
  await check("select('.seat-count strong').textContent==='3 席'");
  await send('Page.reload');
  await until("document.querySelector('#story[open] .study-plans')");
  await resize(390);
  await send('Network.enable');
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  for (const [id,title] of samples) {
    await send('Page.navigate',{url:pathToFileURL(join(directory,title+'.html')).href});
    await until(`location.protocol==='file:' && document.querySelector('.study-brand')?.textContent==='${title}'`);
    if (id==='landing') {
      await check("document.querySelector('.study-page p').textContent.includes('没有符合')");
      await act('reset');
      await check("document.querySelectorAll('.study-line').length===3");
    } else if (id==='mobile') {
      await check("document.querySelector('[data-action=new]').ariaPressed==='true'");
      await act('return');
      await act('second');
      await check("document.querySelector('.study-page').textContent.includes('榛果糖浆')");
    } else {
      await check("document.querySelector('.study-plans').textContent.includes('¥1872')");
      await act('monthly');
      await check("document.querySelector('.study-plans').textContent.includes('¥196')");
    }
    await check("document.documentElement.scrollWidth<=innerWidth && !performance.getEntriesByType('resource').length");
  }
  console.log('Three annotated studies, state changes, prompt handoff, deep links, four viewport sizes and offline HTML passed');
}
