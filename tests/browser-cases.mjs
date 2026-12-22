import {writeFile} from 'node:fs/promises';
import {setTimeout as wait} from 'node:timers/promises';

export async function testCases({evaluate,until,send,resize,origin}) {
  let count=0;
  async function check(expression) {
    if (!await evaluate(expression)) throw Error(expression);
    count++;
  }
  const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
  async function capture(name) {
    if (process.env.RD_CAPTURE!=='1') return;
    await wait(350);
    const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:91});
    await writeFile('artifacts/v114-'+name+'.jpg',Buffer.from(data,'base64'),{mode:0o600});
  }
  const ready=()=>until("document.querySelector('#cards')?.getAttribute('aria-busy')==='false' && !document.querySelector('#error:not([hidden])')");
  const choose=async selector=>{await click(selector);await ready();};
  async function filter(key,value) {
    await evaluate(`(()=>{const input=$('#${key}');input.value=${JSON.stringify(value)};input.dispatchEvent(new Event('change',{bubbles:true}))})()`);
    await ready();
  }
  async function fit() {
    await check("document.documentElement.scrollWidth<=innerWidth && $('#cards').scrollWidth<=$('#cards').clientWidth+1 && (!overview.open || overview.scrollWidth<=overview.clientWidth)");
  }
  await check("location.origin==='http://127.0.0.1:8493' && !$('#nav-cases').hidden");
  await click('#nav-cases');
  await ready();
  await check("cards.length===3 && cards.every(card=>card.images===6 && card.steps.length===3)");
  await choose('[data-kind="personal"]');
  await check("!$('#empty').hidden && $('#create').href.endsWith('/studies?new=1')");
  await click('#create');
  await until("document.querySelector('#editor')?.open");
  await check("!draft.id && !draft.title");
  await click('#leave-editor');
  await evaluate(`(async()=>{
    const {images}=await request('/api/gallery');
    const key=id=>images.find(image=>image.id===id).image_key;
    const ref=id=>({key:key(id),caption:'参考布局',note:'保留支付条件'});
    const step={title:'核对套餐',question:'年付和月付如何切换？',advice:'对比价格',exception:'网络超时',reason:'保留原选择',recovery:'重试',
      refs:[ref('slack.com'),ref('www.dropbox.com'),ref('pixso.cn')]};
    await request('/api/my-studies',{action:'create',title:'SaaS 订阅方案',subtitle:'从比较套餐到确认订阅',direction:'saas',goal:'说明价格差异',check:'支付验证',steps:[step]});
    await request('/api/boards',{action:'create',name:'运营数据看板',goal:'对比指标、渠道和退款趋势',notes:'保留首次搜索',
      items:['shadcn-dashboard','shadcn-area','shadcn-bar'].map(id=>({key:key(id),note:'趋势细节'}))});
  })()`);
  await click('a[href="/cases"]');
  await ready();
  await until("document.querySelector('.mosaic img')?.naturalWidth>0");
  await check("cards.length===5 && cards[0].kind==='board' && cards[1].kind==='personal'");
  await capture('wall');
  for (const width of [320,375,768,1440]) {
    await resize(width);
    await fit();
    if (width===375) await capture('mobile');
    await click('[data-mode="list"]');
    await fit();
    if (width===1440) await capture('list');
    await click('[data-mode="grid"]');
  }
  await click('[data-card="0"]');
  await until("document.querySelector('[data-related]')");
  await check("overview.open && $('#open').href.includes('/boards?id=') && $('#suggested').textContent.includes('共用 3 张参考图')");
  await evaluate("overview.scrollTop=overview.scrollHeight");
  await capture('related');
  await click('[data-related="0"]');
  await until("document.querySelector('[data-related]')");
  await check("$('#case-title').textContent==='SaaS 数据后台' && !$('#back').hidden");
  await click('#back');
  await check("$('#case-title').textContent==='运营数据看板' && $('#back').hidden");
  await click('#close');
  await click('[data-card="1"]');
  await check("$('#outline').textContent.includes('网络超时') && $('#open').href.includes('/studies?id=')");
  for (const width of [320,375,768,1440]) {
    await resize(width);
    await fit();
  }
  await choose('[data-filter="direction"]');
  await check("!overview.open && $('#direction').value==='SaaS 官网' && cards.every(card=>card.directions.includes('SaaS 官网'))");
  await choose('#reset');
  await filter('scene','数据可视化');
  await check("cards.length===2 && cards.every(card=>card.scenes.includes('数据可视化'))");
  await filter('pattern','数据下钻');
  await check("cards.length===1 && cards[0].id==='builtin:dashboard'");
  await choose('#reset');
  await evaluate("$('#add').focus()");
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'/',code:'Slash'});
  await check("document.activeElement===$('#query')");
  await send('Input.insertText',{text:'保留 支付条件'});
  await until("typeof cards!=='undefined' && cards.length===1");
  await check("cards[0].kind==='personal' && !location.search");
  await check("$('.hits a').href.endsWith('&step=1') && $('.hits a').textContent.includes('核对套餐')");
  await send('Input.insertText',{text:'不存在'});
  await until("!document.querySelector('#empty').hidden");
  await check("!cards.length && $('#empty').textContent.includes('没有匹配')");
  await choose('#clear');
  await choose('[data-kind="builtin"]');
  await click('[data-card="0"]');
  await click('#outline a:nth-child(2)');
  await until("document.querySelector('#steps [aria-pressed=true]')");
  await check("study.id==='dashboard' && stepIndex===1");
  await click('a[href="/cases"]');
  await ready();
  await choose('[data-kind="board"]');
  await click('.description a');
  await until("document.querySelector('#name')?.value==='运营数据看板'");
  await check("board.items.length===3");
  await evaluate(`(async()=>{
    for(let index=0;index<21;index++) await request('/api/boards',{action:'create',name:'<em>项目</em>'+index,goal:'文字记录',items:[]});
  })()`);
  await click('a[href="/cases"]');
  await ready();
  await check("cards.length===24 && !$('#more').hidden && !$('#cards em') && !$('#cards article:first-child img')");
  await choose('#more');
  await check("cards.length===26 && $('#more').hidden && new Set(cards.map(card=>card.id)).size===26");
  await click('[data-card="0"]');
  await until("document.querySelector('#suggested')?.textContent.includes('没有找到')");
  await check("!$('#case-title em') && $('#case-title').textContent.includes('<em>')");
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await until("!document.querySelector('#overview').open");
  await check("performance.getEntriesByType('resource').every(entry=>new URL(entry.name).origin===location.origin)");
  console.log('cases',count);
}
