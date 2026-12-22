import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';

export async function testRecommendations({evaluate,until,send,resize,origin,directory}) {
  if (origin!=='http://127.0.0.1:8503') throw Error('Temporary library required');
  let checks=0;
  const check=async expression=>{
    if (!await evaluate(expression)) throw Error(expression);
    checks++;
  };
  const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
  const ready=()=>until("document.querySelector('#output:not([hidden])') && !document.querySelector('#submit').disabled");
  const capture=async name=>{
    if (process.env.RD_CAPTURE!=='1') return;
    await wait(240);
    const result=await send('Page.captureScreenshot',{format:'jpeg',quality:90});
    await writeFile('artifacts/v119-'+name+'.jpg',Buffer.from(result.data,'base64'),{mode:0o600});
  };
  await send('Page.navigate',{url:origin+'/tasks'});
  await until("document.querySelector('[data-example]')");
  await evaluate(`(async()=>{
    for (const [host,title] of [['example.org','订单退款管理后台'],['example.net','订单后台'],['example.com','订单状态']]) {
      await request('/api/resources',{title,url:'https://'+host+'/orders?secret=123',description:'私有描述',tags:[]});
    }
    const ref=(await request('/api/knowledge/sources?source=builtin:dashboard')).options[0];
    const saved=await request('/api/knowledge/cards',{action:'create',source:ref.source,stamp:ref.stamp,title:'退款列表保留筛选条件',scene:'订单后台',principle:'从趋势图进入明细时保留日期和退款状态。',interaction:'',mistakes:'',verification:'返回后能否继续核对同一时段？',tags:['退款']});
    await request('/api/knowledge/cards',{action:'confirm',reviewed:true,...saved});
  })()`);
  await click('[data-example="0"]');
  await ready();
  await check("suggested.length===5 && new Set(suggested.map(item=>item.group)).size===4");
  await check("!picked.size && $('#tray').hidden && !$('#recommendations').hidden");
  await check("!document.body.textContent.includes('secret=') && !document.body.textContent.includes('私有描述')");
  await check("$('#rec-gaps').textContent.includes('全部 3')");
  await check("!location.search && $('#rec-detail a').target==='_blank'");
  await check("$('#rec-detail img').src.includes('shadcn-tasks') && $('#rec-detail').textContent.includes('步骤参考图')");
  await capture('plan');
  await evaluate("$('#rec-list button').focus()");
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowDown',code:'ArrowDown'});
  await check("activePick===1 && document.activeElement.dataset.index==='1'");
  await click('#rec-toggle');
  await check("$('#rec-content').hidden && $('#rec-toggle').getAttribute('aria-expanded')==='false'");
  await click('#rec-toggle');
  await evaluate("focusPick(suggested.findIndex(item=>item.group==='images'))");
  await until("$('#rec-detail img')?.naturalWidth>0");
  await click('#rec-detail summary');
  await check("$('#rec-detail details').open && $('#rec-detail').textContent.includes('关联')");
  const original=await evaluate('suggested[activePick].id');
  await click('#rec-swap');
  await check("suggested[activePick].id!=="+JSON.stringify(original)+" && !$('#rec-reset').hidden");
  await click('#rec-reset');
  await check("suggested.some(item=>item.id==="+JSON.stringify(original)+")");
  await evaluate("focusPick(suggested.findIndex(item=>item.group==='images'))");
  await click('#rec-pick');
  await check("picked.size===1 && $('#rec-swap').disabled && $('#rec-add').textContent.includes('4')");
  await click('[data-group="images"]');
  await check("$('#recommendations').hidden && !!$('.choose[aria-pressed=true]')");
  await click('[data-group=""]');
  for (const width of [1440,768,375,320]) {
    await resize(width);
    await evaluate("$('#recommendations').scrollIntoView({block:'start'})");
    await check("document.documentElement.scrollWidth<=innerWidth && $('#rec-layout').scrollWidth<=$('#rec-layout').clientWidth");
    if (width===375 || width===1440) await capture('image-'+width);
  }
  await evaluate("$('#rec-pick').focus()");
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
  await check("document.activeElement.id==='rec-add' && $('#rec-add').getBoundingClientRect().bottom<=$('#tray').getBoundingClientRect().top");
  await evaluate("$('#rec-list button').focus({preventScroll:true})");
  await check("$('#rec-list button').getBoundingClientRect().top>=$('#groups').getBoundingClientRect().bottom");
  await evaluate("$('#rec-add').focus()");
  await click('#rec-add');
  await check("picked.size===5 && $('#rec-add').disabled && document.activeElement.id==='review'");
  await click('#review');
  await until("!$('#download').disabled");
  await click('#guide summary');
  await check("$('#guide li') && document.querySelectorAll('#guide li').length===5 && !$('#pictures').checked && !$('#urls').checked");
  await check("!$('#raw pre').textContent.includes('secret=') && !$('#raw pre').textContent.includes('私有描述')");
  await check("$('#package').scrollWidth<=$('#package').clientWidth");
  await resize(1440);
  await capture('guide');
  await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:directory});
  await click('#download');
  await until("!$('#package').open");
  let data;
  for (let attempt=0;attempt<80 && !data;attempt++) {
    data=await readFile(join(directory,'raindesign-task.json'),'utf8').catch(()=>null);
    await wait(30);
  }
  const exported=JSON.parse(data);
  if (exported.reading_guide.length!==5 || exported.reading_guide.some((item,index)=>item.position!==index+1) || data.includes('secret=')) throw Error('Incorrect guide');
  checks++;
  await click('#save-picks');
  await until("!$('#store-confirm').disabled");
  await click('#store-confirm');
  await until("location.pathname==='/projects' && document.querySelectorAll('.reference-row').length===5");
  await check("!$('#invalid-refs').textContent.includes('5 项') && $('#invalid-refs').hidden");
  await click('#supplement');
  await ready();
  await check("storedRefs.size===5 && suggested.length>0 && suggested.every(item=>!storedRefs.has(item.id))");
  await click('#restart');
  await click('[data-example="1"]');
  await ready();
  await check("$('#rec-gaps').textContent.includes('中断')");
  await click('#strict');
  await ready();
  await check("response.task.strict && suggested.every(item=>!item.related.length && !item.missing.length)");
  await evaluate("$('#query').value='无此资料xyz';lookup()");
  await ready();
  await check("$('#recommendations').hidden && !$('#rec-detail').textContent && !picked.size");
  await check("performance.getEntriesByType('resource').every(entry=>new URL(entry.name).origin===location.origin)");
  console.log('recommendations',checks);
}
