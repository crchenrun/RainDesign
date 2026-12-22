import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';

export async function testTasks({evaluate,until,send,resize,directory,origin}) {
  let count=0;
  const check=async expression=>{
    if (!await evaluate(expression)) throw Error(expression);
    count++;
  };
  const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
  const ready=()=>until("document.querySelector('#output:not([hidden])') && !document.querySelector('#submit').disabled");
  const preview=()=>until("document.querySelector('#package')?.open && !document.querySelector('#download').disabled");
  const home=()=>until("document.querySelectorAll('[data-example]').length===3");
  async function capture(name) {
    if (process.env.RD_CAPTURE!=='1') return;
    await wait(300);
    const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:90});
    await writeFile('artifacts/v116-'+name+'.jpg',Buffer.from(data,'base64'),{mode:0o600});
  }
  async function fit() {
    await check("document.documentElement.scrollWidth<=innerWidth && (!panel.open || panel.scrollWidth<=panel.clientWidth)");
  }
  async function download(extension) {
    await click('#download');
    for (let step=0;step<80;step++) {
      await wait(50);
      const file=await readFile(join(directory,'raindesign-task.'+extension)).catch(()=>null);
      if (file) return file;
    }
    throw Error('Missing '+extension+' download');
  }
  await check("location.origin==='http://127.0.0.1:8496' && !$('#nav-tasks').hidden");
  await click('.site-primary [data-section=inspiration]');
  await until("document.querySelector('#side-content .site-secondary a[href=\"/tasks\"]')?.offsetWidth");
  await click('.site-secondary a[href="/tasks"]');
  await home();
  await check("$('.site-primary [aria-current]').dataset.section==='inspiration' && $('.site-secondary [aria-current]').getAttribute('href')==='/tasks'");
  await until("document.querySelector('#examples img')?.naturalWidth>0");
  await check("document.querySelectorAll('#examples img').length===6");
  await check("!$('#submit').disabled && !location.search && !$('#start').hidden");
  await capture('start');
  await resize(375);
  await fit();
  await capture('start-mobile');
  await resize(1440);
  await evaluate(`(async()=>{
    await request('/api/resources',{title:'退款订单管理后台',tags:['筛选'],url:'https://example.org/orders?session=private',description:'不能导出的笔记'});
    const ref=(await request('/api/knowledge/sources?source=builtin:dashboard')).options[4];
    const saved=await request('/api/knowledge/cards',{action:'create',source:ref.source,stamp:ref.stamp,
      title:'退款筛选保留上下文',scene:'订单后台',principle:'从趋势图进入明细，保留原日期范围。',interaction:'带入退款状态',mistakes:'清空筛选',verification:'返回后检查日期',tags:['运营']});
    await request('/api/knowledge/cards',{...saved,action:'confirm',reviewed:true});
  })()`);
  await click('[data-example="0"]');
  await ready();
  await check("Object.values(response.groups).every(bucket=>bucket.total>0)");
  await check("response.groups.cases.items[0].id==='builtin:dashboard' && !location.search");
  await check("$('.site-scope').textContent.includes('订单、退款')");
  await evaluate("$('#query').focus();$('#query').select()");
  await send('Input.insertText',{text:'移动端会员'});
  await check("$('#notice').textContent.includes('上次检索') && $('#terms').textContent.includes('退款')");
  await evaluate("$('#query').select()");
  await send('Input.insertText',{text:'B 端订单退款后台'});
  await check("$('#notice').textContent.includes('找到')");
  await evaluate("$('#query').blur()");
  await check("!document.body.textContent.includes('session=private') && !document.body.textContent.includes('不能导出')");
  await capture('results');
  await click('.images .why summary');
  await check("$('.images .why').open && $('.images .why').textContent.includes('案例')");
  await click('.images .choose');
  await click('[data-group="cases"]');
  await check("picked.size===1 && $('.cases .target').href.includes('step=')");
  await click('.cases .choose');
  await click('[data-group="principles"]');
  await click('.principles .choose');
  await click('[data-group="sites"]');
  await click('.sites .choose');
  const resource=await evaluate("$('.sites .target').href");
  await click('[data-group=""]');
  await check("picked.size===4 && document.querySelectorAll('.choose[aria-pressed=true]').length===4");
  for (const width of [320,375,768,1440]) {
    await resize(width);
    await fit();
    if (width===375) await capture('results-mobile');
  }
  await click('#review');
  await preview();
  await check("$('#selection-list').children.length===4 && !$('#urls').checked && !$('#pictures').checked");
  await check("$('#coverage').textContent.includes('覆盖每个检索词')");
  await click('#coverage summary');
  await check("$('#coverage tbody').rows.length===3 && $('#coverage tbody').rows[1].cells[2].textContent==='1'");
  await check("$('#selection-list small').textContent.includes('1 · 参考图')");
  await check("!$('#raw pre').textContent.includes('session=private')");
  await click('#urls');
  await preview();
  await check("$('#raw').open && $('#raw pre').textContent.includes('session=private')");
  await click('#close');
  await until("!document.querySelector('#raw pre').textContent");
  await check("$('#download').disabled && $('#raw').hidden");
  await click('#review');
  await preview();
  await check("!$('#urls').checked && !$('#raw pre').textContent.includes('session=private')");
  await click('#urls');
  await click('#urls');
  await preview();
  const expected=await evaluate("JSON.parse($('#raw pre').textContent)");
  await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:directory});
  const json=JSON.parse(await download('json'));
  if (JSON.stringify(expected)!==JSON.stringify(json) || json.references.length!==4) throw Error('Mismatched JSON');
  count++;
  await click('#review');
  await preview();
  await click('#pictures');
  await preview();
  await check("$('#summary').textContent.includes('1 张原图') && $('#raw pre').textContent.includes('images/01.jpg')");
  await click('#coverage summary');
  await capture('package');
  await resize(320);
  await fit();
  await resize(1440);
  const zip=await download('zip');
  if (!zip.includes('task.json') || !zip.includes('images/01.jpg') || zip.includes('session=private')) throw Error('Mismatched ZIP');
  count++;
  await click('#review');
  await preview();
  await click('#selection-list button');
  await preview();
  await check("picked.size===3 && $('#pictures').disabled");
  await evaluate(`(async()=>{
    const [card]=(await request('/api/knowledge')).cards;
    await request('/api/knowledge/cards',{action:'withdraw',id:card.id,revision:card.revision});
  })()`);
  await click('#download');
  await until("!document.querySelector('#issue').hidden");
  await check("$('#download').disabled && $('#issue').textContent.includes('撤回')");
  await check("!$('#raw pre').textContent && $('#coverage').hidden && plan===null");
  await click('#close');
  await click('#clear');
  await click('#strict');
  await ready();
  await check("response.task.strict && response.groups.principles.total===0 && response.groups.images.total===0");
  await click('#restart');
  await evaluate("$('#submit').focus()");
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'/',code:'Slash'});
  await check("document.activeElement===$('#query')");
  await send('Input.insertText',{text:'<em>不存在</em>'});
  await click('#submit');
  await ready();
  await check("!$('#terms em') && $('#notice').textContent.includes('没有匹配')");
  await evaluate("$('#query').value='后台，不要后台'");
  await click('#submit');
  await until("!document.querySelector('#error').hidden");
  await check("$('#error').textContent.includes('排除')");
  await click('[data-example="2"]');
  await ready();
  await check("response.groups.cases.items[0].id==='builtin:membership'");
  await check("performance.getEntriesByType('resource').every(entry=>new URL(entry.name).origin===location.origin)");
  if (!resource.startsWith(origin+'/?collection=library&resource=')) throw Error('Resource navigation');
  await send('Page.navigate',{url:resource});
  await until("document.querySelector('#detail-dialog')?.open");
  await check("$('#detail-title').textContent==='退款订单管理后台'");
  console.log('tasks',count);
}
