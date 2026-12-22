import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';

export async function testGarden({evaluate,until,send,resize,origin,directory}) {
  const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
  const check=async expression=>assert.ok(await evaluate(expression),expression);
  const fill=(selector,value)=>evaluate(`(()=>{
    const input=document.querySelector(${JSON.stringify(selector)});
    input.value=${JSON.stringify(value)};
    for (const name of ['input','change']) input.dispatchEvent(new Event(name,{bubbles:true}));
  })()`);
  const capture=async name=>{
    if (process.env.RD_CAPTURE!=='1') return;
    const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:90});
    await writeFile('artifacts/garden-'+name+'.jpg',Buffer.from(data,'base64'),{mode:0o600});
  };
  await send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:directory});
  async function downloaded(filename) {
    for (let attempt=0;attempt<80;attempt++) {
      await wait(50);
      const content=await readFile(join(directory,filename),'utf8').catch(()=>'');
      if (content) return content;
    }
    throw Error('Missing download '+filename);
  }
  const action='.workshop-action';
  const expectState=label=>check(`document.querySelector('.workshop-slot b').textContent==='${label}'`);
  await send('Page.navigate',{url:origin+'/discover?issue=2026-12-20'});
  await until("document.querySelector('#feed .monitor')");
  await check("select('#feed a[href=\"#garden\"]') && select('#feed .quick-practice[href=\"#garden-practice\"]')");
  await capture('home');
  await click('#feed a[href="#garden"]');
  await check("location.hash==='#garden' && select('.garden.single')");
  const title='春日植物拓印与纸艺拼贴体验课';
  await fill('#variables input',title);
  await click('#actions button:last-child');
  await check(`select('#preview').textContent.includes('${title}') && select('#variables input').maxLength===20`);
  await click('#garden-design .continue');
  await check(`location.hash==='#garden-practice' && select('.workshop-page h2').textContent==='${title}'`);
  const sample={title:'春日拼贴课',time:'周日 10:30',duration:'60 分钟',palette:'鸢尾紫',scenario:'最后一席被抢'};
  for (const [key,value] of Object.entries(sample)) await fill('#garden-fields [name='+key+']',value);
  await check("select('.workshop-page').dataset.palette==='鸢尾紫' && select('.workshop-slot strong').textContent==='周日 10:30'");
  await click(action);
  await expectState('本场已满');
  await check("select('.workshop-note').textContent.includes('还没有加入候补')");
  await capture('practice');
  await click(action);
  await expectState('候补中');
  await click(action);
  await expectState('余 1 位');
  await fill('#garden-fields [name=scenario]','报名成功');
  await click(action);
  await expectState('报名成功');
  await fill('#garden-fields [name=scenario]','本场已满');
  await expectState('本场已满');
  await fill('#garden-fields [name=scenario]',sample.scenario);
  await click('#garden-practice .continue');
  await check("location.hash==='#garden-resources' && select('.garden-poster').textContent.includes('60 分钟')");
  await evaluate("Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}})");
  for (const [index,text] of ['3:4','单文件 HTML','JSON'].entries()) {
    await click('#garden-intent button:nth-child('+(index+1)+')');
    await click('#garden-copy');
    await check(`window.copied===select('#garden-prompt').value && window.copied.includes('${text}') && window.copied.includes('春日拼贴课')`);
  }
  await click('#garden-json');
  const saved=await downloaded(sample.title+'.json');
  assert.deepEqual(JSON.parse(saved),sample);
  for (const invalid of ['{',JSON.stringify({...sample,title:'错误课程',palette:'无效'}),JSON.stringify({...sample,time:'时'.repeat(15)})]) {
    await fill('#garden-answer',invalid);
    await click('#garden-apply');
    await check("location.hash==='#garden-resources' && select('#garden-status').textContent && select('.workshop-page h2').textContent==='春日拼贴课'");
  }
  await fill('#garden-answer',JSON.stringify({...sample,title:'</script><img>',flower:'<img src=x>'}));
  await click('#garden-apply');
  await check("select('.workshop-page h2').textContent==='</script><img>' && !select('.workshop-page img')");
  await click('#board-steps [data-step=result]');
  await click('#garden-html');
  const escaped=await downloaded('--script--img-.html');
  assert.ok(!escaped.includes('</script><img>') && !escaped.includes('<img src=x>'));
  await click('#board-steps [data-step=resources]');
  await fill('#garden-answer',saved);
  await click('#garden-apply');
  await check("location.hash==='#garden-practice' && select('.workshop-page h2').textContent==='春日拼贴课'");
  for (const width of [320,390,768,1366]) {
    await resize(width);
    for (const step of ['design','practice','resources','result']) {
      await click('#board-steps [data-step='+step+']');
      await check(`select('#board-steps [aria-current]').dataset.step==='${step}' && select('#story').scrollWidth<=select('#story').clientWidth && select('#preview').textContent.includes('春日拼贴课')`);
      if (step==='practice' && width<=390) {
        await click('#garden-preview-link');
        await check("select('.workshop-action').getBoundingClientRect().bottom<=select('#story').getBoundingClientRect().bottom");
      }
    }
  }
  await click('#garden-svg');
  await click('#garden-html');
  const svg=await downloaded(sample.title+'.svg');
  const html=await downloaded(sample.title+'.html');
  assert.ok(svg.includes('#6458c5') && html.includes('春日拼贴课'));
  await click('#close');
  await until("!location.hash && !select('#story').open");
  await click('#feed a[href="#dashboard-design"]');
  await check("select('#garden-editor').hidden && !select('#workbench').hidden");
  await click('#close');
  await until("!location.hash && !select('#story').open");
  await fill('#query','报名页模板');
  await click('#matches a[href$="#garden-resources"]');
  await until("document.querySelector('#story[open] #garden-resources:not([hidden])')");
  await check("select('#garden-prompt').value.includes('纸艺拼贴课') && !select('#garden-answer').value");
  await send('Page.navigate',{url:origin+'/ai'});
  await until("document.querySelector('#feed #try-garden[href=\"#garden-practice\"]')");
  await click('#try-garden');
  await until("document.querySelector('#story[open] #garden-practice:not([hidden])')");
  await resize(390);
  await send('Network.enable');
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  const openFile=extension=>send('Page.navigate',{url:pathToFileURL(join(directory,sample.title+'.'+extension)).href});
  await openFile('svg');
  await until("location.protocol==='file:' && document.readyState==='complete'");
  await check("document.documentElement.localName==='svg' && !document.querySelector('parsererror') && ['春日拼贴课','周日 10:30','60 分钟'].every(text=>document.documentElement.textContent.includes(text))");
  await openFile('html');
  await until("location.protocol==='file:' && document.querySelector('.workshop-action')");
  await expectState('余 1 位');
  await click(action);
  await expectState('本场已满');
  await click(action);
  await expectState('候补中');
  await capture('mobile');
  await click(action);
  await expectState('余 1 位');
  await check("document.documentElement.scrollWidth<=innerWidth && !performance.getEntriesByType('resource').length");
  if (process.env.RD_CAPTURE==='1') {
    for (const [extension,content] of Object.entries({svg,html,json:saved})) {
      await writeFile('artifacts/garden-sample.'+extension,content,{mode:0o600});
    }
  }
  console.log('Garden reference, registration, waitlist, templates, search, responsive layout and offline SVG/HTML passed');
}
