import {readFile, writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';

export async function testWorkbook({evaluate,until,send,resize,directory}) {
  const check=async expression=>{
    if(!await evaluate(expression))throw Error(expression);
  };
  const click=id=>evaluate("get('"+id+"').click()");
  const fill=(id,value)=>evaluate("get('"+id+"').value="+JSON.stringify(value)+";get('"+id+"').dispatchEvent(new Event('"+(id==='origin'?'change':'input')+"',{bubbles:true}))");
  const workbook=await readFile('teaching/workbook.html','utf8');
  if(workbook!==await readFile('teaching/student/index.html','utf8')||/__PRIVATE|__PROJECT|__LESSONS__|\/Users\//.test(workbook))throw Error('Workbook build or separation failed');
  const course=JSON.parse(await readFile('teaching/student/AI-design.json','utf8'));
  await send('Page.navigate',{url:pathToFileURL(resolve('teaching/workbook.html')).href+'#project'});
  await until("document.querySelectorAll('#steps button').length===6 && document.readyState==='complete'");
  await check("get('menu').querySelectorAll('button').length===20 && !get('lib')");
  if(JSON.stringify(course)!==await evaluate('JSON.stringify(course)'))throw Error('Course data mismatch');
  await check("get('results').children.length===3 && get('stats').textContent==='3 项资源 · 6 条命中'");
  await click('flat');
  await check("get('results').children.length===6");
  await fill('keyword','motion desk');
  await check("get('results').children.length===4");
  await click('grouped');
  await check("get('results').children.length===2 && get('results').lastChild.textContent.includes('表单')");
  await fill('keyword','加载失败');
  await fill('origin','浏览器');
  await check("get('stats').textContent==='来源筛选后无匹配'");
  await evaluate("get('results').querySelector('button').click();get('results').querySelector('details').open=true");
  await check("!get('origin').value && get('keyword').value==='加载失败' && get('results').querySelectorAll('details p').length===3 && get('results').querySelectorAll('.matched').length===1 && get('results').querySelector('.matched').textContent.includes('02')");
  await click('capture');
  await fill('responseText','命中 02，保留 03');
  for(const width of [1440,768,390,320]) {
    await resize(width);
    await check("document.documentElement.scrollWidth<=innerWidth && get('sandbox').scrollWidth<=get('sandbox').clientWidth");
    await evaluate("(innerWidth<760?get('sandbox'):get('project')).scrollIntoView()");
    if(process.env.RD_CAPTURE==='1'){
      const shot=await send('Page.captureScreenshot',{format:'jpeg',quality:88});
      await writeFile('data/teaching/project-'+width+'.jpg',Buffer.from(shot.data,'base64'),{mode:0o600});
    }
  }
  await fill('origin','帖子');
  await click('fail');
  await check("get('stats').textContent==='读取失败' && get('keyword').disabled");
  await evaluate("get('results').querySelector('button').click()");
  await check("get('keyword').value==='加载失败' && get('origin').value==='帖子' && get('stats').textContent==='1 项资源 · 1 条命中'");
  await fill('keyword','不存在的模拟条目');
  await check("get('stats').textContent==='关键词无匹配'");
  await click('resetSearch');
  await fill('keyword','动效');
  for(const [mode,count] of [['flat',5],['grouped',2]]) {
    await click(mode);
    await check("get('results').children.length==="+count+" && get('stats').textContent==='2 项资源 · 5 条命中'");
  }
  for(let number=1;number<6;number++){
    await click('stepNext');
    await check("get('taskTitle').textContent===course.project.steps["+number+"].title && !get('responseText').value && !get('observations').children.length");
  }
  await evaluate("get('steps').firstChild.click()");
  await check("get('responseText').value.includes('02') && get('observations').children.length===1");
  await send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:directory});
  await click('exportWork');
  const path=join(directory,'收藏搜索设计作业.md');
  let body;
  for(let attempt=0;attempt<60&&!body;attempt++){
    await wait(50);
    body=await readFile(path,'utf8').catch(()=>'');
  }
  for(const expected of ['命中 02，保留 03','展开 A','未提交','步骤 06',course.project.review]) {
    if(!body.includes(expected))throw Error('Missing export content '+expected);
  }
  await evaluate("get('observations').querySelector('button').click()");
  await check("!get('observations').children.length");
  console.log('Workbook, six steps, grouping, source filters, recovery, narrow screens and Markdown download passed');
}
