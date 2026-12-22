import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as wait} from 'node:timers/promises';

const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const suites = {
  empty:[8481,'karakeep-smoke'],
  core:[8485,'smoke','recovery-smoke'],
  inbox:[8484,'visuals','inbox-smoke'],
  page:[8484,'page-preview'],
  batch:[8486,'batch'],
  gallery:[8488,'gallery'],
  boards:[8489],
  inspiration:[8490],
  directions:[8484],
  studies:[8491],
  editor:[8492],
  cases:[8493],
  knowledge:[8494],
  motion:[8495],
  tasks:[8496],
  projects:[8501],
  archives:[8502],
  recommendations:[8503],
  navigation:[8497],
  dashboard:[8497],
  garden:[8505],
  details:[8506],
  catalog:[8507],
  boardui:[0],
  insights:[0],
  daily:[8508],
  showcase:[0],
  editorial:[0],
  workbook:[8499],
  judgment:[8504],
  prompts:[8498],
};
const requested = process.argv.slice(2);
for (const suite of requested.length ? requested : ['empty','core','inbox']) {
  if (!Object.hasOwn(suites,suite)) throw Error('Unknown test suite');
  const [port,...scripts] = suites[suite];
  const directory = await mkdtemp(join(tmpdir(),'rd-ui-'));
  const args = [8484,8486].includes(port) ? ['tests/inbox_demo.py',...(port===8486?['--batch']:suite==='directions'?['--directions']:[])]
    : ['server.py','--port',String(port),'--db',join(directory,'temp.sqlite3'),...([8485,8488,8489,8490,8497,8502].includes(port)?['--seed-demo']:[])];
  if (suite==='editorial') args[0]='tests/editorial_demo.py';
  if (suite==='showcase') args.splice(0,args.length,process.env.RD_SHOWCASE_PACKAGE||'showcase.py','--port','0');
  const server = spawn('python3',['-B',...args],{env:{...process.env,PYTHONPATH:'.'},stdio:['ignore','pipe','inherit']});
  const stopped = once(server,'exit');
  let browser, exited;
  try {
    let log = '';
    server.stdout.on('data',chunk=>{log+=chunk;});
    const address = () => port ? 'http://127.0.0.1:'+port : log.match(/http:\/\/127\.0\.0\.1:\d+(?= )/)?.[0];
    for (let step=0;step<100 && !log.includes(address()) && server.exitCode===null;step++) await wait(50);
    const origin = address();
    if (!origin || !log.includes(origin) || server.exitCode!==null) throw Error('Temporary server unavailable');
    browser = spawn(chrome,['--headless=new','--remote-debugging-pipe','--no-first-run','--no-default-browser-check',
      '--disable-background-networking','--disable-sync','--user-data-dir='+join(directory,'profile'),'about:blank'],
      {stdio:['ignore','ignore','ignore','pipe','pipe']});
    exited = once(browser,'exit');
    let sequence=0, buffer='', sessionId, chooser;
    const pending=new Map();
    function send(method,params={}) {
      return new Promise((accept,reject)=>{
        const id=++sequence;
        const timer=setTimeout(()=>reject(Error('Timeout '+method)),100000);
        pending.set(id,{accept,reject,timer});
        browser.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
      });
    }
    const errors=[];
    const requests=new Map();
    browser.stdio[4].setEncoding('utf8');
    browser.stdio[4].on('data',chunk=>{
      const parts=(buffer+chunk).split('\0');
      buffer=parts.pop();
      for (const line of parts) {
        const {id,method,params,result,error}=JSON.parse(line);
        if (suite==='showcase' && method==='Network.requestWillBeSent') requests.set(params.requestId,new URL(params.request.url).pathname);
        if (suite==='showcase' && method==='Network.loadingFailed' && !params.canceled) errors.push(requests.get(params.requestId)+' '+params.errorText);
        if (method==='Page.fileChooserOpened') chooser=params.backendNodeId;
        if (method==='Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description);
        if (method==='Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog',{accept:true});
        const task=pending.get(id);
        if (!task) continue;
        pending.delete(id);
        clearTimeout(task.timer);
        if (error) task.reject(Error(error.message));
        else task.accept(result);
      }
    });
    const {targetId}=await send('Target.createTarget',{url:'about:blank'});
    sessionId=(await send('Target.attachToTarget',{targetId,flatten:true})).sessionId;
    await send('Page.enable');
    await send('Runtime.enable');
    async function evaluate(expression) {
      const result=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});
      if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result.value;
    }
    async function until(expression) {
      for (let step=0;step<500;step++) {
        try {
          if (await evaluate(expression)) return;
        } catch (error) {
          if (error.message!=='Inspected target navigated or closed' || browser.exitCode!==null) throw error;
        }
        await wait(50);
      }
      const status=await evaluate("[document.readyState, typeof state, document.getElementById('page-error')?.textContent]");
      throw Error('Timeout '+expression+' '+JSON.stringify(status)+' '+errors.join(' '));
    }
    async function resize(width) {
      await send('Emulation.setDeviceMetricsOverride',{width,height:width<600?844:940,deviceScaleFactor:1,mobile:false});
      await wait(180);
    }
    await resize(1440);
    if (suite==='showcase') {
      await send('Network.enable');
      const {testShowcase}=await import('./browser-showcase.mjs');
      await testShowcase({evaluate,until,send,resize,origin});
    } else {
      const entry=[8484,8486].includes(port) ? '/?view=inbox' : '/?collection=library';
      await send('Page.navigate',{url:origin+entry});
      await until("document.readyState==='complete' && typeof state!=='undefined' && !state.loading && document.querySelector('#resources')?.getAttribute('aria-busy')==='false'");
    }
    if (suite==='archives') {
      const {testArchives}=await import('./browser-archives.mjs');
      const selectFile=async path=>{
        chooser=undefined;
        await send('Page.setInterceptFileChooserDialog',{enabled:true});
        await evaluate("$('#archive-choose').click()");
        for (let step=0;step<40 && !chooser;step++) await wait(50);
        if (!chooser) throw Error('No ZIP chooser event');
        await send('DOM.setFileInputFiles',{backendNodeId:chooser,files:[path]});
      };
      await testArchives({evaluate,until,send,resize,origin,directory,selectFile});
    }
    if (suite==='core') {
      await send('Page.setInterceptFileChooserDialog',{enabled:true});
      await evaluate("$('#import-button').click();$('#import-source').value='公开样例';$('#bookmark-file').click()");
      for (let step=0;step<40 && !chooser;step++) await wait(50);
      if (!chooser) throw Error('No file picker event');
      await send('DOM.setFileInputFiles',{backendNodeId:chooser,files:[resolve('examples/bookmarks-demo.html')]});
      await evaluate("$('#preview-button').click()");
      await until("preview?.candidates.length===5 && $('#commit-import').disabled");
      await evaluate("$('#import-dialog [data-close]').click()");
      console.log('Chrome file chooser event + DOM file selection + preview passed');
    }
    if (suite==='boards') {
      const {testBoards}=await import('./browser-boards.mjs');
      await testBoards({evaluate,until,send,resize,directory});
    }
    if (suite==='inspiration') {
      const {testInspiration}=await import('./browser-inspiration.mjs');
      await testInspiration({evaluate,until,send,resize});
    }
    if (suite==='directions') {
      const {testDirections}=await import('./browser-directions.mjs');
      await testDirections({evaluate,until,send,resize,origin});
    }
    if (suite==='prompts') {
      const {testPrompts}=await import('./browser-prompts.mjs');
      await testPrompts({evaluate,until,send,resize,origin});
    }
    if (suite==='navigation') {
      const {testNavigation}=await import('./browser-navigation.mjs');
      await testNavigation({evaluate,until,send,resize,origin,directory});
    }
    if (suite==='editorial') {
      const {testEditorial}=await import('./browser-editorial.mjs');
      await testEditorial({evaluate,until,send,resize,origin,directory});
    }
    if (suite==='insights') {
      const {testInsights}=await import('./browser-insights.mjs');
      await testInsights({evaluate,until,send,resize,origin});
    }
    if (suite==='daily') {
      const {testDaily}=await import('./browser-daily.mjs');
      await testDaily({evaluate,until,send,resize,origin});
    }
    if (suite==='judgment') {
      const {testJudgment}=await import('./browser-judgment.mjs');
      await testJudgment({evaluate,until,send,resize,directory,origin});
    }
    if (suite==='workbook') {
      const {testWorkbook}=await import('./browser-workbook.mjs');
      await testWorkbook({evaluate,until,send,resize,directory});
      const {testEnrollment}=await import('./browser-enrollment.mjs');
      await testEnrollment({evaluate,until,send,resize,directory,origin});
      const {testToolkit}=await import('./browser-toolkit.mjs');
      await testToolkit({evaluate,until,send,resize,directory,origin});
      const {testVisual}=await import('./browser-visual.mjs');
      await testVisual({evaluate,until,send,resize,directory,origin});
      const {testRevision}=await import('./browser-revision.mjs');
      await testRevision({evaluate,until,send,resize,directory,origin});
    }
    if (suite==='recommendations') {
      const {testRecommendations}=await import('./browser-recommendations.mjs');
      await testRecommendations({evaluate,until,send,resize,origin,directory});
    }
    if (suite==='tasks') {
      const {testTasks}=await import('./browser-tasks.mjs');
      await testTasks({evaluate,until,send,resize,origin,directory});
    }
    if (suite==='projects') {
      const {testProjects}=await import('./browser-projects.mjs');
      await testProjects({evaluate,until,send,resize,origin,directory});
    }
    if (suite==='boardui') {
      const {testBoardUI}=await import('./browser-boardui.mjs');
      await testBoardUI({evaluate,until,send,resize,origin});
    }
    if (suite==='catalog') {
      const {testCatalog}=await import('./browser-catalog.mjs');
      await testCatalog({evaluate,until,send,resize,origin,directory});
    }
    if (suite==='details') {
      const {testDetails}=await import('./browser-details.mjs');
      await testDetails({evaluate,until,send,resize,origin,directory});
    }
    if (suite==='garden') {
      const {testGarden}=await import('./browser-garden.mjs');
      await testGarden({evaluate,until,send,resize,origin,directory});
    }
    if (suite==='dashboard') {
      const {testDashboard}=await import('./browser-dashboard.mjs');
      await testDashboard({evaluate,until,send,resize,origin,directory});
    }
    if (suite==='motion') {
      const {testMotion}=await import('./browser-motion.mjs');
      await testMotion({evaluate,until,send,resize});
    }
    if (suite==='knowledge') {
      const {testKnowledge}=await import('./browser-knowledge.mjs');
      await testKnowledge({evaluate,until,send,resize,origin,directory});
    }
    if (suite==='cases') {
      const {testCases}=await import('./browser-cases.mjs');
      await testCases({evaluate,until,send,resize,origin});
    }
    if (suite==='editor') {
      const {testEditor}=await import('./browser-editor.mjs');
      await testEditor({evaluate,until,send,resize,origin});
    }
    if (suite==='studies') {
      const {testStudies}=await import('./browser-studies.mjs');
      await testStudies({evaluate,until,send,resize,origin});
    }
    if (suite==='gallery') {
      await evaluate(`(async()=>{
        const canvas=document.createElement('canvas');
        canvas.width=720;
        canvas.height=440;
        const context=canvas.getContext('2d');
        context.fillStyle='#5376ea';
        context.fillRect(0,0,720,440);
        context.fillStyle='white';
        context.fillRect(140,120,350,200);
        const jpeg=canvas.toDataURL('image/jpeg').split(',')[1];
        for (const [kind,url] of [['page',state.resources[0].url],['manual','https://example.org/unlisted']]) {
          await api('/api/covers',{method:'POST',body:{kind,url,jpeg,previous:null}});
        }
      })()`);
      await evaluate("$('#nav-gallery').click()");
      await until("location.pathname==='/gallery' && document.getElementById('wall')?.getAttribute('aria-busy')==='false'");
    }
    for (const script of scripts) {
      const result=await evaluate(await readFile('tests/browser-'+script+'.js','utf8'));
      console.log(script, result.length ?? result.checks?.length ?? result.checks);
    }
    if (suite==='gallery') {
      await send('Page.reload');
      await until("document.getElementById('wall')?.getAttribute('aria-busy')==='false' && document.querySelector('.confirmed')");
      await evaluate("$('#clear').click()");
      for (const width of [320,375,768,1440]) {
        await resize(width);
        await evaluate("$('.visual-card').click()");
        if (await evaluate("document.documentElement.scrollWidth>innerWidth || !viewer.open || viewer.scrollWidth>viewer.clientWidth")) throw Error('Gallery overflow '+width);
        await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
        await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
        await until("!viewer.open");
      }
    }
    if (suite==='batch') {
      for (const width of [1440,375,320]) {
        await resize(width);
        if (await evaluate("document.documentElement.scrollWidth>innerWidth || $('#batch-dialog').scrollWidth>$('#batch-dialog').clientWidth || $('#batch-list').scrollWidth>$('#batch-list').clientWidth")) throw Error('Overflow '+width);
        const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:88});
        if (process.env.RD_CAPTURE!=='0') await writeFile('artifacts/v17-'+width+'.jpg',Buffer.from(data,'base64'),{mode:0o600});
      }
      await evaluate("$('#batch-finish').click()");
      for (const width of [320,375,1440]) {
        await resize(width);
        if (await evaluate('document.documentElement.scrollWidth>innerWidth')) throw Error('Gallery overflow '+width);
      }
    }
    if (errors.length) throw Error(errors.join('\n'));
  } finally {
    browser?.kill();
    await exited;
    server.kill('SIGINT');
    const [status]=await stopped;
    await rm(directory,{recursive:true,force:true,maxRetries:3});
    if (status) throw Error('Temporary server exited with code '+status);
  }
}
