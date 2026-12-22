import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';

export async function testArchives({evaluate,until,send,resize,origin,directory,selectFile}) {
  if (origin!=='http://127.0.0.1:8502') throw Error('Temporary library required');
  let checks=0;
  const check=async expression=>{
    if (!await evaluate(expression)) throw Error(expression);
    checks++;
  };
  const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
  const ready=()=>until("!backupState.busy && !!$('#archive-create')");
  const capture=async name=>{
    if (process.env.RD_CAPTURE!=='1') return;
    await wait(200);
    const result=await send('Page.captureScreenshot',{format:'jpeg',quality:90});
    await writeFile('artifacts/v118-'+name+'.jpg',Buffer.from(result.data,'base64'),{mode:0o600});
  };
  await evaluate(`(async()=>{
    const canvas=document.createElement('canvas');
    canvas.width=720;
    canvas.height=440;
    const jpeg=canvas.toDataURL('image/jpeg').split(',')[1];
    const image=await api('/api/covers',{method:'POST',body:{url:state.resources[0].url,jpeg,previous:null}});
    await api('/api/boards',{method:'POST',body:{action:'create',name:'设计参考',items:[{key:image.id}]}});
  })()`);
  await click('.side-tools summary');
  await click('#backup-button');
  await ready();
  await check("document.activeElement.id==='archive-create' && $('#archive-list').textContent.includes('还没有')");
  await click('#archive-create');
  await ready();
  await check("$('#archive-status').textContent.includes('8 条收藏')");
  await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:directory});
  const name=await evaluate("$('[data-archive-download]').dataset.archiveDownload");
  await click('[data-archive-download]');
  await ready();
  const file=join(directory,name);
  let data;
  for (let attempt=0;attempt<100 && !data;attempt++) {
    data=await readFile(file).catch(()=>null);
    await wait(30);
  }
  if (data?.toString('ascii',0,2)!=='PK') throw Error('No downloaded ZIP');
  await evaluate("api('/api/resources',{method:'POST',body:{url:'https://example.org/test',title:'新增示例'}})");
  await click('[data-archive-preview]');
  await ready();
  await check("$('#archive-restore').disabled && $('#archive-review tbody tr td').textContent==='9'");
  await click('#archive-cancel');
  await check("!$('#archive-restore') && document.activeElement.id==='archive-choose'");
  const damaged=join(directory,'damaged.zip');
  await writeFile(damaged,data.subarray(0,500));
  await selectFile(damaged);
  await until("!$('#archive-error').hidden && !backupState.busy");
  await check("!$('#archive-restore') && !$('#archive-copies article')");
  await selectFile(file);
  await until("$('#archive-restore') && !backupState.busy");
  await check("$('#archive-error').hidden && $('#archive-restore').disabled");
  await check("$('#archive-review tbody tr').innerText.replace(/\\s+/g,' ').includes('9 8 0 1 0')");
  for (const width of [1440,768,375,320]) {
    await resize(width);
    await evaluate("$('#archive-review').scrollIntoView({block:'start'})");
    await check("document.documentElement.scrollWidth<=innerWidth && $('#backup-dialog').scrollWidth<=$('#backup-dialog').clientWidth");
    if ([1440,375].includes(width)) await capture('review-'+width);
  }
  await click('#archive-accept');
  await evaluate("$('#archive-phrase').focus()");
  await send('Input.insertText',{text:'恢复'});
  await check("$('#archive-restore').disabled");
  await send('Input.insertText',{text:'到独立库'});
  await check("!$('#archive-restore').disabled");
  await click('#archive-restore');
  await ready();
  await check("$('#archive-status').textContent.includes('回退副本') && $$('[data-archive-preview]').length===2");
  await check("(async()=> (await api('/api/resources')).total===9)()");
  await check("$('#backup-dialog').scrollWidth<=$('#backup-dialog').clientWidth");
  await resize(1440);
  await click('[data-open-copy]');
  await ready();
  await check("$('#archive-copies a').target==='_blank'");
  await evaluate("$('#backup-dialog').scrollTop=0");
  await capture('restored');
  const copy=await evaluate("$('#archive-copies a').href");
  if (new URL(copy).hostname!=='127.0.0.1' || new URL(copy).origin===origin) throw Error('Isolated port missing');
  await send('Page.navigate',{url:copy});
  await until("document.getElementById('recovered-banner') && !state.loading");
  await check("state.resources.length===8");
  await check("(async()=> (await api('/api/boards')).boards.length===1)()");
  await send('Page.navigate',{url:origin+'/?collection=library&backup=workspace'});
  await until("document.getElementById('archive-copies')?.querySelector('article') && !backupState.busy");
  await check("state.resources.length===9 && !$('#recovered-banner')");
  console.log('archives',checks,'ZIP download, both chooser events, independent library');
}
