import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';

export async function testEnrollment({evaluate,until,send,resize,directory,origin}) {
  const check=async expression=>{
    if(!await evaluate(expression))throw Error(expression);
  };
  const click=id=>evaluate("get('en-"+id+"').click()");
  const change=(id,value)=>evaluate("get('en-"+id+"').value="+JSON.stringify(value)+";get('en-"+id+"').dispatchEvent(new Event('change'))");
  const finish=()=>until("!get('en-submit').disabled");
  const shot=async width=>{
    if(process.env.RD_CAPTURE!=='1')return;
    await evaluate("(innerWidth<901?get('en-studio'):get('enrollment')).scrollIntoView()");
    const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:88});
    await writeFile('data/teaching/enrollment-'+width+'.jpg',Buffer.from(data,'base64'),{mode:0o600});
  };
  await check("get('en-steps').children.length===7 && get('en-submit').disabled");
  await click('am');await click('submit');await click('submit');
  await check("get('en-pm').disabled && get('en-submit').disabled");
  await finish();
  await check("get('en-count').textContent.includes('提交 1 次') && get('en-notice').textContent.includes('已报名')");
  await click('mine');
  await check("get('en-notice').textContent.includes('上午场') && get('en-slots').hidden");
  await check("get('en-coverage').textContent.includes('1 / 5')");
  await click('submit');
  await resize(1440);
  await send('Page.navigate',{url:origin+'/discover?issue=2026-12-20'});
  await until("document.querySelector('#feed a[href=\"#enroll\"]')");
  await evaluate("document.querySelector('#feed a[href=\"#enroll\"]').click()");
  await evaluate("document.querySelector('#story a[href=\"/practice?case=enroll\"]').click()");
  await until("document.querySelector('#simulation:not([hidden]) #en-title')?.textContent.includes('名额')");
  await check("location.search.includes('case=enroll') && get('enroll-tab').getAttribute('aria-current')==='page'");
  await change('version','late');
  await check("!get('en-pmInfo').textContent.includes('已满')");
  await change('version','early');
  await check("get('en-pmInfo').textContent.includes('已满')");
  await click('pm');await click('submit');await finish();await click('mine');
  await check("get('en-coverage').textContent.includes('0 / 5') && get('en-input').textContent.includes('不符')");
  await click('restart');await click('am');await click('submit');await finish();await click('mine');
  await check("get('en-coverage').textContent.includes('1 / 5')");
  await change('case','T2');
  await evaluate("get('en-steps').children[2].click();get('en-answer').value='候补需主动选择';get('en-answer').dispatchEvent(new Event('input'))");
  await check("location.search.includes('step=3')");
  await click('am');await click('submit');await finish();
  await check("get('en-submit').textContent==='加入候补' && get('en-notice').textContent.includes('还没有') && document.activeElement.id==='en-submit'");
  for(const width of [1440,1024,768,390,320]){
    await resize(width);
    await check("document.documentElement.scrollWidth<=innerWidth && get('en-studio').scrollWidth<=get('en-studio').clientWidth");
    await shot(width);
  }
  await click('mine');await check("get('en-notice').textContent.includes('还没有报名')");
  await click('submit');await click('submit');await finish();
  await check("get('en-count').textContent.includes('提交 2 次') && get('en-notice').textContent.includes('候补中')");
  await click('mine');
  await click('next');await check("get('en-guide').open && !get('en-answer').value");
  await click('prev');await check("get('en-answer').value==='候补需主动选择'");
  for(const id of ['T3','T4']){
    await change('case',id);
    await click('am');await click('submit');await finish();
    await check("get('en-submit').textContent==='核对报名结果' && get('en-am').disabled && get('en-pm').disabled");
    await click('submit');
    await check("get('en-count').textContent.includes('提交 1 次')");
    if(id==='T4'){
      await check("get('en-submit').textContent==='重新报名' && get('en-am').getAttribute('aria-pressed')==='true'");
      await click('submit');await finish();
      await check("get('en-count').textContent.includes('提交 2 次')");
    }
    await check("get('en-notice').textContent.includes('已报名')");
    await click('mine');
  }
  await change('case','T5');
  await click('pm');await check("get('en-submit').textContent==='加入候补'");
  await click('submit');await finish();await click('mine');
  await check("get('en-notice').textContent.includes('下午场') && get('en-notice').textContent.includes('尚无座位')");
  await check("get('en-coverage').textContent.includes('5 / 5')");
  await click('measure');
  await check("get('en-size').textContent.includes('CSS px')");
  await change('case','T3');await click('am');await click('submit');await click('restart');
  await wait(600);
  await check("get('en-count').textContent.includes('提交 0 次') && get('en-submit').disabled && !get('en-am').disabled");
  await send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:directory});
  await click('export');
  let text;
  for(let attempt=0;attempt<50&&!text;attempt++){
    await wait(50);
    text=await readFile(join(directory,'工作坊报名设计交接单.md'),'utf8').catch(()=>'');
  }
  for(const word of ['候补需主动选择','提交 2 次','核对 · 已核对','浏览器测量','未提交','07 复用结论','版已回查']){
    if(!text.includes(word))throw Error('Missing handoff content '+word);
  }
  console.log('Enrollment online/offline, T1–T5, A/B, restart, measurement and handoff passed');
}
