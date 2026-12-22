import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';

export async function testRevision({evaluate,until,send,resize,directory,origin}) {
  const check=async expression=>{
    if(!await evaluate(expression))throw Error(expression);
  };
  const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
  await send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:directory});
  for(const online of [false,true]){
    await resize(1440);
    await send('Page.navigate',{url:online?origin+'/practice?case=revision&step=4':pathToFileURL(resolve('teaching/student/index.html')).href+'#revision-lab'});
    await until("document.querySelectorAll('#rev-steps button').length===6 && !document.querySelector('#revision-lab').closest('[hidden]')");
    if(online)await check("get('rev-output').textContent.startsWith('R04')");
    await click('#rev-check');
    await check("get('rev-result').textContent.includes('先选')");
    for(let number=1;number<=6;number++){
      await click('#rev-steps button:nth-child('+number+')');
      await check("!get('rev-answer').value && !get('rev-after').open");
      await click('#rev-options button:first-child');
      await check("get('rev-feedback').textContent.startsWith('"+(number%2?'选择符合':'再想')+"')");
      if(number%2===0)await click('#rev-options button:last-child');
      await evaluate("get('rev-answer').value='观察 "+number+"';get('rev-answer').dispatchEvent(new Event('input'))");
      await click('#rev-check');
      await check("get('rev-after').open && get('rev-result').textContent.includes('自查')");
    }
    await click('#rev-kit button');
    await check("document.querySelector('[data-code=R06]') && document.querySelector('#kit-detail details p').textContent.includes('review-diagram-revision')");
    await click('#kit-close');
    await click('#rev-steps button:nth-child(4)');
    await check("get('rev-answer').value==='观察 4' && get('rev-count').textContent.includes('6 / 6')");
    await check("document.querySelectorAll('#rev-drafts i').length===2 && get('rev-final').querySelector('.rev-parallel')!==null");
    await check("get('rev-edit').open && !get('rev-preview').querySelector('i')");
    await evaluate("get('rev-link').selectedIndex=2;get('rev-link').dispatchEvent(new Event('change'))");
    await click('#rev-lines');
    await click('#rev-note');
    await check("get('rev-preview').querySelector('.rev-parallel') && get('rev-diff').textContent.includes('一致')");
    await click('#rev-figures button:nth-child(2)');
    await check("!get('rev-note').checked && get('rev-link').selectedIndex===1");
    await check("get('rev-final').textContent.includes('试行建议') && !document.querySelector('.rev-v1 small') && get('rev-final').querySelectorAll('i').length===2");
    await click('#rev-figures button:last-child');
    await check("get('rev-note').checked && get('rev-link').selectedIndex===2");
    await click('#rev-edit summary');
    for(const width of [1440,1024,768,390,320]){
      await resize(width);
      await check("document.documentElement.scrollWidth<=innerWidth && get('rev-board').scrollWidth<=get('rev-board').clientWidth");
      if(online && process.env.RD_REVISION_CAPTURE==='1'){
        await evaluate("get('revision-lab').scrollIntoView()");
        const shot=await send('Page.captureScreenshot',{format:'jpeg',quality:90});
        await writeFile('data/teaching/revision-'+width+'.jpg',Buffer.from(shot.data,'base64'),{mode:0o600});
      }
    }
    await click('#rev-export');
    if(!online){
      let body='';
      for(let attempt=0;attempt<50&&!body;attempt++){
        await wait(60);
        body=await readFile(join(directory,'作业点评-改稿单.md'),'utf8').catch(()=>'');
      }
      for(const text of ['观察 6','R04','请 AI 复核','连接方式为总括线','每次点评后记录三类指标','已核对选项'])if(!body.includes(text))throw Error(text);
    }
  }
  console.log('Revision online/offline, diagrams, feedback, six drafts, mobile and export passed');
}
