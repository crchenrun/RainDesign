import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';

export async function testDashboard({evaluate,until,send,resize,origin,directory}) {
  const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
  const check=async expression=>assert.ok(await evaluate(expression),expression);
  const fill=(selector,value,event='input')=>evaluate("(()=>{const input=document.querySelector("+JSON.stringify(selector)+");input.value="+JSON.stringify(value)+";input.dispatchEvent(new Event('"+event+"'))})()");
  await send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:directory});
  const downloaded=async filename=>{
    for (let attempt=0;attempt<80;attempt++) {
      await wait(50);
      const file=await readFile(join(directory,filename),'utf8').catch(()=>'');
      if (file) return file;
    }
    throw Error('Missing download '+filename);
  };
  await send('Page.navigate',{url:origin+'/discover?issue=2026-12-20'});
  await until("document.querySelector('#feed .monitor')");
  await click('#feed a[href="#dashboard-design"]');
  await check("location.hash==='#dashboard-design' && select('#board-design').innerText.includes('12.5%')");
  await click('#preview .monitor-toggle');
  await click('#preview .monitor-row');
  await check("select('#preview .monitor-detail').innerText.includes('40 ÷ 支付订单 320')");
  await click('#board-design .advance');
  await fill('#board-name','课程复盘');
  await fill('#threshold',11);
  await check("location.hash==='#dashboard' && select('#rule').innerText.includes('1 项达到')");
  await click('#board-practice .advance');
  await check("location.hash==='#dashboard-resources' && select('#board-prompt').value.includes('课程复盘') && select('#board-prompt').value.includes('11%') && select('#board-prompt').value.includes('单文件 HTML')");
  await evaluate("Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}})");
  await click('#copy-template');
  await check("window.copied===select('#board-prompt').value");
  await click('#template-kind button:last-child');
  await click('#copy-template');
  await check("window.copied===select('#board-prompt').value && window.copied.includes('只输出 JSON')");
  await click('#get-json');
  const saved=await downloaded('课程复盘.json');
  assert.equal(JSON.parse(saved).threshold,11);
  await click('#return-rewrite');
  await fill('#answer',saved);
  await click('#apply-data');
  await check("select('#board-name').value==='课程复盘' && select('#threshold').value==='11'");
  for (const width of [320,390,768,1366]) {
    await resize(width);
    for (const step of ['design','practice','resources','result']) {
      await click('#board-steps [data-step='+step+']');
      await check("select('#story').scrollWidth<=select('#story').clientWidth && select('#board-steps [aria-current]').dataset.step==="+JSON.stringify(step));
    }
  }
  await check("select('#board-summary').innerText.includes('11%') && select('#preview .monitor-head strong').innerText==='课程复盘'");
  await click('#finish-board');
  assert.ok((await downloaded('课程复盘.html')).includes('课程复盘'));
  await click('#close');
  await until("!location.hash && !select('#story').open");
  await click('.site-primary [data-section=resources]');
  await check("document.querySelector('#section-resources').ariaExpanded==='true' && location.pathname!=='/resources'");
  await click('.section-links a[href="/resources#prompts"]');
  await until("document.querySelector('#catalog a[href=\"/prompts\"]')");
  await click('#catalog a[href="/prompts"]');
  await until("document.querySelectorAll('#feed a[href^=\"/#example-\"]').length===3");
  await click('#feed a[href="/#example-landing"]');
  await until("document.querySelector('#story[open] #variables input')");
  await fill('#variables input','山野周末');
  await check("select('#text').textContent.includes('山野周末')");
  await click('#close');
  await click('.site-primary [data-section=resources]');
  await check("document.querySelector('#section-resources').ariaExpanded==='true' && location.pathname!=='/resources'");
  await click('.section-links a[href="/resources#templates"]');
  await until("document.querySelector('#catalog a[href$=\"#dashboard-resources\"]')");
  await click('#catalog a[href$="#dashboard-resources"]');
  await until("document.querySelector('#story[open] #board-resources:not([hidden])')");
  await check("select('#board-prompt').value.includes('课程经营看板') && !select('#board-prompt').value.includes('课程复盘')");
  await click('#close');
  await send('Page.navigate',{url:origin+'/ai'});
  await until("document.querySelector('#feed a[href=\"#dashboard\"]')");
  await click('#feed a[href="#dashboard"]');
  await check("document.querySelector('#story').open && select('#rule').textContent.includes('7.53%') && select('#rule').textContent.includes('2 项')");
  await click('#preview .monitor-toggle');
  await check("document.querySelectorAll('#preview .monitor-row').length===2");
  await click('#preview .monitor-row');
  await check("select('#preview .monitor-detail').innerText.includes('40 ÷ 支付订单 320')");
  await fill('#threshold',20);
  await click('#preview .monitor-toggle');
  await check("select('#preview .monitor-list').innerText.includes('均低于')");
  await fill('#industry',1,'change');
  await check("select('#story-title').textContent.includes('直播间') && select('#preview .numbers').textContent.includes('2 / 4')");
  await fill('#board-name','新品概览');
  await fill('#paint','莓紫','change');
  await click('#save-board');
  await click('#close');
  await until("!location.hash && !select('#story').open");
  await click('.site-primary [data-section=space]');
  await until("document.querySelector('#site-directory a[href$=\"#dashboard-saved\"]')?.offsetWidth");
  await click('#site-directory a[href$="#dashboard-saved"]');
  await until("document.querySelector('#story[open] #board-name')?.value==='新品概览'");
  await evaluate("window.beforeBoardReload=true");
  await send('Page.reload');
  await until("!window.beforeBoardReload && document.querySelector('#story[open] #load-board:not([hidden])')");
  await click('#load-board');
  await check("select('#preview .monitor').dataset.color==='莓紫' && select('#board-name').value==='新品概览'");
  await click('#workbench .modes button:last-child');
  await fill('#brief','比较门店退货率');
  await evaluate("Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}})");
  await click('#copy-brief');
  await check("copied.includes('比较门店退货率') && copied.includes('新品概览') && !copied.includes('http://')");
  for (const value of ['{','null','{}',JSON.stringify({title:'示例',group:'门店',total:'数量',event:'退货',metric:'退货率',threshold:5,color:'靛蓝',rows:[['深圳',2,5],['北京',10,1]]})]) {
    await fill('#answer',value);
    await click('#apply-data');
    await check("select('#board-status').textContent && select('#preview .monitor-head strong').textContent==='新品概览'");
  }
  await click('#sample-data');
  await click('#apply-data');
  await check("select('#story-title').textContent.includes('未交率') && select('#preview .monitor-head strong').textContent==='训练营作业看板'");
  const data={title:'门店售后看板',group:'门店',total:'销售量',event:'退货量',metric:'退货率',threshold:10,color:'松绿',rows:[['南山店',80,8],['福田店',120,6],['</script><img>',60,20]]};
  await click('#workbench .modes button:last-child');
  await fill('#answer','```json\n'+JSON.stringify(data)+'\n```');
  await click('#apply-data');
  await check("select('#board-name').value==='门店售后看板' && !select('#preview img') && select('#preview .monitor').textContent.includes('</script><img>')");
  for (const width of [320,390,768,900,1366]) {
    await resize(width);
    await check("select('#story').scrollWidth<=select('#story').clientWidth && select('#preview .monitor').scrollWidth<=select('#preview .monitor').clientWidth");
  }
  await check("performance.getEntriesByType('resource').every(entry=>new URL(entry.name).origin===location.origin)");
  await click('.export-board');
  const path=join(directory,'门店售后看板.html');
  const html=await downloaded('门店售后看板.html');
  assert.ok(html && !html.includes('</script><img>') && !html.includes('比较门店退货率'));
  await send('Page.navigate',{url:pathToFileURL(path).href});
  await until("document.querySelector('.standalone .monitor-row')");
  await click('.monitor-toggle');
  await check("document.querySelectorAll('.monitor-row').length===2 && !document.querySelector('img')");
  await click('.monitor-row');
  await check("document.querySelector('.monitor-detail').innerText.includes('20 ÷ 销售量 60')");
  await check("performance.getEntriesByType('resource').length===0");
  console.log('Dashboard editing, saved draft, AI data, local-only HTML download and offline interaction passed');
}
