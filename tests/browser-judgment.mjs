import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';

export async function testJudgment({evaluate,until,send,resize,directory,origin}) {
  const check=async expression=>{
    if(!await evaluate(expression))throw Error(expression);
  };
  const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
  await send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:directory});
  for(const online of [false,true]){
    await resize(1440);
    const url=online?origin+'/ai?round=2#judgment':pathToFileURL(resolve('teaching/student/index.html')).href+'#tide-lab';
    await send('Page.navigate',{url});
    await until("document.readyState==='complete' && document.querySelectorAll('.tide-pair button').length===2");
    if(online)await check("document.querySelector('#story').open && document.querySelector('.tide-question').textContent.includes('岔路口')");
    await click('#tide-steps button:first-child');
    const initial=await evaluate("document.querySelector('.tide-pair').innerHTML");
    const widthBefore=await evaluate("document.querySelector('.tide-pair svg').getBoundingClientRect().width");
    await click('.tide-views button:nth-child(2)');
    await check("document.querySelector('.tide-pair button:last-child').hidden && document.querySelector('.tide-pair svg').getBoundingClientRect().width>"+widthBefore);
    await click('.tide-pair button:first-child');
    await check("document.querySelector('.tide-outcome').textContent.includes('参考选 A')");
    await evaluate("(()=>{const field=document.querySelector('.tide-panel textarea');field.value='我看到了 <b>展览类型</b>';field.dispatchEvent(new Event('input'))})()");
    const text=online?'#text':'#tide-prompt';
    await check("document.querySelector('"+text+"').textContent.includes('<b>展览类型</b>') && !document.querySelector('"+text+" b')");
    await click('.tide-controls button');
    await check("document.querySelector('.tide-pair').innerHTML==="+JSON.stringify(initial));
    await click('.tide-pair button:last-child');
    await check("document.querySelector('.tide-outcome').textContent.includes('参考选 B')");
    await click('.tide-controls button');
    await check("document.querySelector('.tide-pair button:last-child').textContent.includes('19:00')");
    await click('.tide-pair button:last-child');
    await check("document.querySelector('.tide-outcome').textContent.includes('再核对一次时间')");
    await click('.tide-controls button');
    await check("document.querySelector('.tide-panel textarea').value.includes('展览类型') && document.querySelector('.tide-pair [aria-pressed=true]').value==='A'");
    for(const width of [1440,900,390,320]){
      await resize(width);
      await check("document.documentElement.scrollWidth<=innerWidth && ['.tide-pair','.tide-tabs','.tide-panel'].every(key=>document.querySelector(key).scrollWidth<=document.querySelector(key).clientWidth+1)");
      if(online && process.env.RD_JUDGMENT_CAPTURE==='1'){
        const shot=await send('Page.captureScreenshot',{format:'jpeg',quality:90});
        await writeFile('data/teaching/judgment-'+width+'.jpg',Buffer.from(shot.data,'base64'),{mode:0o600});
      }
    }
    if(!online){
      await click('.tide-controls button:last-child');
      let body='';
      for(let attempt=0;attempt<50&&!body;attempt++){
        await wait(60);
        body=await readFile(join(directory,'潮汐声场-审美判断.md'),'utf8').catch(()=>'');
      }
      for(const text of ['J01','J02','J03','&lt;b&gt;展览类型&lt;/b&gt;','放大 · 单稿宽','19:00','请 AI 评审'])if(!body.includes(text))throw Error(text);
      await click('#tide-kit button');
      await check("document.querySelector('[data-code=J01]')!==null");
      await click('#kit-close');
    }
  }
  await click('#close');
  await until("!document.querySelector('#story').open");
  await click('#feed a[href=\"#garden-practice\"]');
  await check("document.querySelector('#garden-practice:not([hidden])') && !document.querySelector('.tide-panel')");
  await send('Page.navigate',{url:origin+'/learn?kit=skills&item=S05'});
  await until("document.querySelector('#toolkit')?.open && document.querySelector('#kit-detail').textContent.includes('换场景复核')");
  await check("document.querySelector('[data-code=S05]').getAttribute('aria-pressed')==='true' && document.querySelectorAll('#kit-list button').length===6");
  await send('Page.navigate',{url:origin+'/learn?kit=prompts&item=J03'});
  await until("document.querySelector('#kit-detail a')?.href.endsWith('/ai?round=3#judgment')");
  console.log('Judgment online and offline, repeated pair, context, records and export passed');
}
