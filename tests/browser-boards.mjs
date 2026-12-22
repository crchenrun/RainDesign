import {readFile,writeFile,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {execFileSync} from 'node:child_process';

export async function testBoards({evaluate,until,send,resize,directory}) {
  let checks=0;
  async function check(expression) {
    if (!await evaluate(expression)) throw Error('Board check failed: '+expression);
    checks++;
  }
  async function click(selector) {
    await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  }
  async function fill(selector,value) {
    await evaluate(`((element)=>{element.value=${JSON.stringify(value)};element.dispatchEvent(new Event('input',{bubbles:true}))})(document.querySelector(${JSON.stringify(selector)}))`);
  }
  async function screenshot(name) {
    if (process.env.RD_CAPTURE!=='1') return;
    await wait(300);
    const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:90});
    await writeFile('artifacts/v19-'+name+'.jpg',Buffer.from(data,'base64'),{mode:0o600});
  }
  async function download(ext) {
    const path=join(directory,'raindesign-project.'+ext);
    await click('#download');
    await until("!pack.open");
    for(let step=0;step<75;step++) {
      if (await stat(path).catch(()=>null)) return path;
      await wait(50);
    }
    throw Error('No download '+ext);
  }
  await check("location.origin==='http://127.0.0.1:8489' && !$('#nav-boards').hidden");
  await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:directory});
  await click('#nav-boards');
  await until("document.querySelector('#collage img') && !busy");
  await check("!$('#welcome').hidden && !board");
  await screenshot('empty');
  await click('#welcome a');
  await until("document.querySelector('.pick')");
  await click('.pick');
  await fill('#query','Motion');
  await click('.pick');
  await check("picks.size===2");
  await fill('#query','');
  await click('[data-pick="2"]');
  await click('[data-pick="3"]');
  await click('#add-picks');
  await until("picker.open");
  await check("$('#chosen-images').children.length===4");
  await click('#chosen-images button:last-child');
  await fill('#create-name','创意工具 · 首页探索');
  await click('#confirm-picks');
  await until("!picker.open && $('#toast a')");
  await check("picks.size===0");
  await click('#toast a');
  await until("document.querySelector('#references article') && !busy");
  await check("board.items.length===3 && new Set(board.items.map(item=>item.image.url)).size===3");
  await fill('#goal','让第一次来的设计师在一屏内看懂产品，并试用一个工具。');
  await fill('#notes','左侧只留一句价值主张。右侧用可操作的产品画面，让用户提前感受结果。');
  await fill('article textarea','首屏用一组大色块展示结果，主操作保持单一。');
  await click('article [data-action=next]');
  await check("references.children[1].querySelector('textarea').value.startsWith('首屏') && dirty && $('#export').disabled");
  await click('article [data-action=next]');
  await click('article input');
  await click('article:nth-child(2) input');
  await click('#compare');
  await until("Array.from(document.querySelectorAll('#pair img')).every(img=>img.naturalWidth) && spread.open");
  await fill('#pair article:nth-child(2) textarea','比较黑白底与彩色按钮的对比度，控制强调色数量。');
  await check("$('#pair').children.length===2 && references.children[1].querySelector('textarea').value.includes('对比度')");
  await screenshot('compare');
  await click('#done');
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'s',code:'KeyS',modifiers:4});
  await until("!dirty && !busy");
  await screenshot('board');
  await evaluate("window.beforeReload=true");
  await send('Page.reload');
  await until("!window.beforeReload");
  await until("document.querySelector('#references article') && !busy");
  await check("board.items[1].note.includes('对比度') && board.goal.includes('一屏')");
  await click('#collect');
  await until("document.querySelector('.pick')");
  await click('.pick');
  await click('#add-picks');
  await until("picker.open");
  await check("$('#confirm-picks').disabled && $('#pick-summary').textContent.includes('已有 1 张')");
  await click('#cancel-picks');
  await click('[data-pick="4"]');
  await click('#add-picks');
  await until("picker.open");
  await check("$('#pick-summary').textContent.includes('新增 1 张')");
  await click('#confirm-picks');
  await until("!picker.open && $('#toast a')");
  await click('#toast a');
  await until("document.querySelector('#references article') && !busy");
  await check("board.items.length===4 && board.items[0].note.includes('首屏')");
  for (const width of [320,375,768,1440]) {
    await resize(width);
    await check("document.documentElement.scrollWidth<=innerWidth");
    if(width===375) await screenshot('mobile');
    await evaluate("document.querySelectorAll('article input').forEach(box=>{if(!box.checked) box.click()})");
    await click('#compare');
    await check("spread.open && spread.scrollWidth<=spread.clientWidth && $('#pair').children.length===4");
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
    await until("!spread.open");
    await click('#export');
    await until("previewRequest");
    await check("pack.scrollWidth<=pack.clientWidth && !previewRequest.unlisted && !previewRequest.pictures && !previewRequest.urls");
    await click('#package .close-button');
  }
  await click('#export');
  await click('#unlisted');
  await until("previewRequest?.unlisted");
  const manifest=JSON.parse(await readFile(await download('json'),'utf8'));
  if (manifest.references.length!==4 || manifest.references.some(item=>item.url || item.file)) throw Error('JSON scope');
  await click('#export');
  await click('#unlisted');
  await click('#pictures');
  await click('#urls');
  await until("previewRequest?.pictures && previewRequest.urls");
  await until("Array.from(document.querySelectorAll('#export-images img')).every(image=>image.naturalWidth)");
  await check("$('#export-images').children.length===4");
  await screenshot('package');
  const zip=await download('zip');
  execFileSync('python3',['-B','-c',`import json, sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as archive:
    assert archive.testzip() is None and len(archive.namelist()) == 5
    entries = json.loads(archive.read('project.json'))['references']
    assert len(entries) == 4
    for item in entries:
        assert item['url'].startswith('https://') and archive.read(item['file']).startswith(bytes.fromhex('ffd8ff'))`,zip]);
  await click('article [data-action=remove]');
  await click('#save');
  await until('!dirty && !busy');
  await check("(async()=>board.items.length===3 && (await request('/api/boards')).boards[0].keys.length===3)()");
  await click('#new');
  await fill('#new-name','第二个项目');
  await click('#create .button');
  await until("!busy && board.name==='第二个项目'");
  await check("!board.items.length && $('#projects').length===2");
  await click('#delete');
  await until("!busy && board.items.length===3");
  await fill('#notes','未保存的草稿 <img>');
  await evaluate("request('/api/boards',{...board,action:'edit',notes:'其他窗口'})");
  await click('#save');
  await until("!busy && !$('#error').hidden");
  await check("dirty && $('#notes').value.includes('<img>') && !$('#error img')");
  await check("performance.getEntriesByType('resource').every(entry=>new URL(entry.name).origin===location.origin)");
  console.log('boards',checks,'+ JSON + ZIP');
}
