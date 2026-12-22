import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';

export async function testToolkit({evaluate,until,send,resize,directory,origin}) {
  const check=async expression=>{
    if(!await evaluate(expression))throw Error(expression);
  };
  const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
  const fill=(selector,value)=>evaluate('(()=>{const input=document.querySelector('+JSON.stringify(selector)+');input.value='+JSON.stringify(value)+';input.dispatchEvent(new Event("input",{bubbles:true}))})()');
  const visit=async url=>{
    await send('Page.navigate',{url});
    await until("document.readyState==='complete' && document.querySelector('.kit-entry')");
  };
  const download=async (name,expected)=>{
    await click('#kit-detail .kit-primary+button');
    for(let attempt=0;attempt<60;attempt++){
      await wait(50);
      const contents=await readFile(join(directory,name),'utf8').catch(()=>'');
      if(contents===expected)return;
    }
    throw Error('Unexpected download '+name);
  };
  await send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:directory});
  const course=JSON.parse(await readFile('teaching/student/AI-design.json','utf8'));
  for(const online of [false,true]){
    await resize(1440);
    await visit(online?origin+'/learn?kit=prompts':pathToFileURL(resolve('teaching/student/index.html')).href);
    if(!online){
      await click('#route .kit-entry');
      await click('[data-kit="prompts"]');
    }
    await check("document.querySelector('#toolkit').open && document.querySelectorAll('#kit-list button').length===48");
    for(const item of course.toolkit.prompts){
      await click('[data-code="'+item.id+'"]');
      await check("document.querySelector('.kit-preview').textContent==="+JSON.stringify(item.original));
      await check("document.querySelector('#kit-detail details p').textContent.includes("+JSON.stringify(item.original)+")");
    }
    await fill('#kit-query','工作坊 候补');
    await check("document.querySelector('[data-code=E03]') && !document.querySelector('[data-code=L03]')");
    await fill('#kit-query','无结果测试');
    await check("!document.querySelector('#kit-list button') && document.querySelector('#kit-detail').textContent.includes('没有匹配')");
    await click('#kit-reset');
    await click('[data-code="L09"]');
    await click('#kit-detail .kit-actions button:nth-child(2)');
    await fill('#kit-detail label:nth-of-type(1) textarea','读者预约自习座位');
    await fill('#kit-detail label:nth-of-type(2) textarea','材料 01 · 超时记录 <b>待核对</b>');
    await fill('#kit-detail label:nth-of-type(3) textarea','只调整提示');
    const preview=await evaluate("document.querySelector('.kit-preview').textContent");
    if(!preview.includes('预约自习座位')||!preview.includes('只调整提示')||!preview.includes('状态表')||/指派|小林|客户/.test(preview))throw Error(preview);
    await check("!document.querySelector('.kit-preview b')");
    if(online)await download('L09项目提示词.md',preview);
    for(const width of [1440,768,390,320]){
      await resize(width);
      await check("['#toolkit','#kit-detail','#kit-tabs'].every(selector=>{const node=document.querySelector(selector);return node.scrollWidth<=node.clientWidth+1})");
      if(process.env.RD_KIT_CAPTURE==='1' && online){
        const shot=await send('Page.captureScreenshot',{format:'jpeg',quality:90});
        await writeFile('data/teaching/toolkit-'+width+'.jpg',Buffer.from(shot.data,'base64'),{mode:0o600});
      }
    }
    for(const [key,total] of [['tools',11],['cases',10],['skills',6]]){
      await click('[data-kit="'+key+'"]');
      await check("document.querySelectorAll('#kit-list button').length==="+total);
    }
    await click('[data-code="S03"]');
    if(!online)await download('SKILL.md',course.skill);
    await click('#kit-close');
    if(online)await visit(origin+'/practice?case=enroll&step=2');
    await click('#en-steps button:nth-child(3)');
    await fill('#en-answer','保留作答');
    await click('#en-task .kit-entry');
    await check("document.querySelector('#kit-scope').textContent.includes('E03') && document.querySelectorAll('#kit-list button').length===1");
    await click('[data-kit="skills"]');
    await check("document.querySelector('[data-code=S03]')!==null");
    await click('[data-kit="cases"]');
    await check("document.querySelector('[data-code=C03]')!==null");
    await click('#kit-reset');
    await click('[data-code="C04"]');
    await check("Boolean(document.querySelector('#kit-detail a[href^=\"/studies\"]'))==="+online);
    if(online)await check("document.querySelector('#kit-detail a[href^=\"/learn\"]').search==='?lesson=8'");
    await click('#kit-close');
    await check("document.querySelector('#en-answer').value==='保留作答'");
    if(online)await visit(origin+'/practice?case=search');
    await click('#steps button:nth-child(4)');
    await click('#task .kit-entry');
    await check("document.querySelector('[data-code=Q04]')!==null");
    if(online)await click('#kit-close');
    else {
      await click('#kit-reset');
      await click('[data-code=E03]');
      await click('#kit-detail > button:last-child');
      await check("!document.querySelector('#toolkit').open && document.querySelector('#en-answer').value==='保留作答'");
    }
    if(online)await visit(origin+'/learn?lesson=11');
    else await click('#menu button[value="11"]');
    await click('#lesson .kit-entry');
    await check("document.querySelector('[data-code=L11]')!==null");
    await click('[data-kit=tools]');
    await check("document.querySelector('[data-code=T09]')!==null");
    await click('#kit-close');
  }
  await visit(origin+'/learn?kit=prompts&item=E03');
  await check("document.querySelector('#toolkit').open && document.querySelector('#kit-detail a').search==='?case=enroll&step=3'");
  console.log('Toolkit online/offline, all prompts, filters, drafts, handoff files and exercise links passed');
}
