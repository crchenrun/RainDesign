import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';

export async function testVisual({evaluate,until,send,resize,directory,origin}) {
  const check=async expression=>{
    if(!await evaluate(expression))throw Error(expression);
  };
  const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
  const read=async name=>{
    for(let attempt=0;attempt<60;attempt++){
      await wait(60);
      const body=await readFile(join(directory,name),'utf8').catch(()=>'');
      if(body)return body;
    }
    throw Error(name);
  };
  await send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:directory});
  for(const online of [false,true]){
    await resize(1440);
    await send('Page.navigate',{url:online?origin+'/practice?case=visual&step=3':pathToFileURL(resolve('teaching/student/index.html')).href+'#visual-lab'});
    await until("document.querySelectorAll('#vis-pair svg').length===2 && document.querySelector('#vis-size')?.textContent && !document.querySelector('#visual-lab').closest('[hidden]')");
    if(online)await check("get('vis-output').textContent.startsWith('V03')");
    await click('#vis-record');
    await check("get('vis-save').disabled && get('vis-status').textContent.includes('还需要')");
    for(let number=1;number<=6;number++){
      await click('#vis-steps button:nth-child('+number+')');
      await check("get('vis-output').textContent.startsWith('V0"+number+"') && get('vis-save').disabled && !get('vis-answer').value");
      await check("get('vis-pair').firstChild.firstChild.outerHTML!==get('vis-pair').lastChild.firstChild.outerHTML");
      if(online)await check("location.search.endsWith('step="+number+"')");
      await click('#vis-pair button:last-child');
      if(number===4){
        await check("!get('vis-image').hidden && get('vis-image-text').textContent.includes('九片朱橙色')");
        await click('#vis-art');
        await check("!get('vis-pair').querySelector('.vis-type').getClientRects().length");
        if(online){
          await click('#vis-save');
          const background=await read('V04-B-纸上花园-无字.svg');
          if(background.includes('<text')||!background.includes('<path'))throw Error('Artwork layer failed');
        }
        await click('#vis-art');
        await check("get('vis-pair').querySelector('.vis-type').getClientRects().length>0");
      }
      await evaluate("get('vis-answer').value='本轮观察 "+number+"';get('vis-answer').dispatchEvent(new Event('input'))");
      await click('#vis-record');
      await click('#vis-record');
      await check("get('vis-status').textContent.includes('上一轮')");
      if(online && process.env.RD_VISUAL_CAPTURE==='1'){
        await evaluate("get('visual-lab').scrollIntoView()");
        const shot=await send('Page.captureScreenshot',{format:'jpeg',quality:88});
        await writeFile('data/teaching/visual-'+number+'.jpg',Buffer.from(shot.data,'base64'),{mode:0o600});
      }
    }
    await click('#vis-kit button');
    await check("document.querySelector('[data-code=V06]') && document.querySelector('#kit-detail details p').textContent.includes('critique-visual-choices')");
    await click('#kit-close');
    await check("get('vis-count').textContent.includes('6 / 6')");
    if(online) {
      await click('#vis-save');
      const svg=await read('V06-B-纸上花园.svg');
      if(!svg.includes('加入候补')||!svg.includes('xmlns=')||svg.includes('立即报名'))throw Error('SVG export failed');
    }
    await click('#vis-steps button:nth-child(2)');
    await check("get('vis-answer').value==='本轮观察 2' && get('vis-pair').lastChild.getAttribute('aria-pressed')==='true'");
    await click('#vis-gray');await click('#vis-small');
    await check("get('vis-size').textContent.includes('灰度') && get('vis-pair').querySelector('svg').getBoundingClientRect().width<=108");
    await click('#vis-record');
    await click('#vis-gray');await click('#vis-small');
    for(const width of [1024,768,390,320]){
      await resize(width);
      await check("document.documentElement.scrollWidth<=innerWidth && get('vis-board').scrollWidth<=get('vis-board').clientWidth && !get('vis-size').textContent.includes('宽 0 ')");
      if(online && width===390 && process.env.RD_VISUAL_CAPTURE==='1'){
        await evaluate("get('visual-lab').scrollIntoView()");
        const shot=await send('Page.captureScreenshot',{format:'jpeg',quality:88});
        await writeFile('data/teaching/visual-mobile.jpg',Buffer.from(shot.data,'base64'),{mode:0o600});
      }
    }
    if(!online) {
      await click('#vis-export');
      const report=await read('纸上花园-视觉评审单.md');
      for(const expected of ['本轮观察 6','灰度','已记录 2 轮','V01','V06','请 AI 复核']){
        if(!report.includes(expected))throw Error('Report missing '+expected);
      }
    }
  }
  console.log('Visual comparison online/offline, six pairs, records, exports and mobile passed');
}
