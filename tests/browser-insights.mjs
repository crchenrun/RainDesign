import assert from 'node:assert/strict';

export async function testInsights({evaluate,until,send,resize,origin}) {
  const check=async expression=>assert.ok(await evaluate('Boolean('+expression+')'),expression);
  const visible=selector=>until('!!document.querySelector('+JSON.stringify(selector)+')?.offsetWidth');
  const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
  const go=async path=>{
    await send('Page.navigate',{url:origin+path});
    await until("location.pathname+location.search==="+JSON.stringify(path)+" && document.readyState==='complete'");
  };
  const fits=async()=>{
    for (const width of [320,390,768,1200]) {
      await resize(width);
      await check("document.documentElement.scrollWidth<=innerWidth");
    }
  };
  await go('/');
  await visible('#insight-picks .insight-strip a');
  await check("document.querySelectorAll('#insight-picks .insight-strip a').length===3");
  await fits();
  await evaluate("search.value='RICH 混合界面';search.dispatchEvent(new Event('input'))");
  await check("document.querySelector('#insight-picks').hidden && document.querySelector('#matches a[href*=rich]')");
  await evaluate("search.value='';search.dispatchEvent(new Event('input'))");
  await click('#insight-picks a[href="/insights"]');
  await until("location.pathname==='/insights' && !!document.querySelector('#board-search input')");
  await check("document.querySelector('#directory-resources a[aria-current=page]').pathname==='/insights'");
  await check("document.querySelectorAll('.insight-row').length===7 && document.querySelector('#insight-count').innerText.includes('12 篇')");
  await fits();
  const originals=await evaluate("Array.from(document.querySelectorAll('.insight-original a'),link=>link.href)");
  await click('#insight-topics a:nth-child(5)');
  await until("document.querySelector('#insight-topics [aria-current]')?.textContent==='设计工作流' && !!document.querySelector('#board-search input')");
  await check("document.querySelectorAll('.insight-row:not([hidden])').length===2");
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'/',code:'Slash'});
  await send('Input.insertText',{text:'TaoDesign'});
  await until("document.querySelectorAll('.insight-row:not([hidden])').length===1");
  await click('.insight-row:not([hidden]) a[data-read]');
  await visible('#insight-detail .insight-chapter a');
  await check("document.querySelector('.insight-chapter a').textContent.includes('TaoDesign')");
  await check("document.querySelector('.insight-chapter p').textContent.includes('适用范围')");
  await evaluate("Object.defineProperty(navigator,'clipboard',{value:{writeText:async url=>{window.copied=url}}});void 0");
  await click('.insight-source button');
  await check("window.copied===document.querySelector('.insight-source a').href && document.querySelector('.insight-source [role=status]').textContent==='已复制'");
  await fits();
  await evaluate('history.back()');
  await until("document.querySelector('#board-search input')?.value==='TaoDesign'");
  await click('#board-search button');
  await until("document.querySelectorAll('.insight-row:not([hidden])').length===2");
  await click('#insight-topics a:first-child');
  await until("!location.search && document.querySelector('.insight-lead a')?.offsetWidth");
  await evaluate("document.querySelector('.insight-lead a').focus()");
  for (const type of ['keyDown','keyUp']) await send('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  await until("document.querySelectorAll('.insight-chapter').length===5");
  await evaluate("Object.defineProperty(navigator,'clipboard',{value:undefined});void 0");
  await click('.insight-source button');
  await check("window.getSelection().toString()===document.querySelector('.insight-source a').href");
  await fits();
  originals.push(...await evaluate("Array.from(document.querySelectorAll('.insight-chapter a'),link=>link.href)"));
  assert.equal(new Set(originals).size,12);
  for (const link of originals) {
    const url=new URL(link);
    assert.equal(url.origin+url.pathname,'https://mp.weixin.qq.com/s');
    assert.deepEqual([...url.searchParams.keys()],['__biz','mid','idx','sn']);
  }
  await check("Array.from(document.links).filter(link=>link.origin!==location.origin).every(link=>link.target==='_blank'&&link.relList.contains('noreferrer'))");
  await check("performance.getEntriesByType('resource').every(resource=>new URL(resource.name).origin===location.origin)");
  await click('#insight-detail aside a');
  await visible('#simulation');
  await check("location.search==='?case=enroll&step=3' && document.body.innerText.includes('先把状态讲清')");
  await go('/discover?issue=archive');
  await check("document.querySelector('#insight-picks').hidden");
  console.log('Insights: 12 source links, home, search, filters, history, keyboard, responsive layouts and practice passed');
}
