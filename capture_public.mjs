import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFile, mkdir, mkdtemp, rm, writeFile, lstat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';

const catalog = JSON.parse(await readFile(new URL('./public_sites.json', import.meta.url)));
const output = fileURLToPath(new URL('./data/public-previews', import.meta.url));
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const names = process.argv.slice(2);
const single = names.length === 1 && names[0] === '--single';
const demos = single ? {} : JSON.parse(await readFile(new URL('./public_demos.json',import.meta.url)));
if (!single) Object.assign(catalog, JSON.parse(await readFile(new URL('./reference_sites.json', import.meta.url))));
const requested = names.length === 1 && names[0] === '--catalog' ? Object.keys(catalog) : names;
if (!single && (!requested.length || !requested.every(host => Object.hasOwn(catalog, host) || Object.hasOwn(demos,host)))) {
  console.error('仅受理公开清单中的主机名。传入 --catalog 处理整个清单。');
  process.exit(2);
}
process.umask(0o077);
const pendingDirectory = join(output,'pending');
if (!single) {
  await mkdir(output, {recursive:true, mode:0o700});
  if ((await lstat(output)).isSymbolicLink()) throw Error('预览目录不可为链接');
  await mkdir(pendingDirectory,{recursive:true,mode:0o700});
  if ((await lstat(pendingDirectory)).isSymbolicLink()) throw Error('待审目录不可为链接');
}

async function capture(identity, target = demos[identity] || 'https://'+identity+'/') {
  const host = new URL(target).hostname;
  const demo = Object.hasOwn(demos,identity);
  const destination = join(pendingDirectory,identity+'.jpg');
  for (const path of single ? [] : [join(output,identity+'.jpg'),destination]) {
    try { await lstat(path); return '已存在或待审'; }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  const profile = await mkdtemp(join(tmpdir(),'rd-preview-'));
  const child = spawn(chrome, ['--headless=new','--remote-debugging-pipe','--no-first-run','--no-default-browser-check',
    '--disable-background-networking','--disable-sync','--user-data-dir='+profile,'about:blank'],
    {stdio:['ignore','ignore','ignore','pipe','pipe']});
  const exit = once(child, 'exit').catch(() => {});
  const pending = new Map();
  let buffer = '';
  let nextId = 0;
  let active = true;
  let status = 0;
  let documentStarted = false;
  const timer = setTimeout(() => child.kill(), 25000);
  function send(method, params={}, sessionId) {
    return new Promise((resolve,reject) => {
      if (!active) return reject(Error('Chrome 不可用'));
      const id = ++nextId;
      pending.set(id,{resolve,reject});
      child.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
    });
  }
  child.stdio[3].on('error',()=>child.kill());
  exit.then(()=>{
    active = false;
    for (const entry of pending.values()) entry.reject(Error('Chrome 退出或超时'));
  });
  child.stdio[4].setEncoding('utf8');
  child.stdio[4].on('data',chunk=>{
    buffer += chunk;
    const messages = buffer.split('\0');
    buffer = messages.pop();
    for (const line of messages) {
      const {id,result,error,method,params,sessionId} = JSON.parse(line);
      if (pending.has(id)) {
        const call = pending.get(id);
        pending.delete(id);
        if (error) call.reject(Error('Chrome 未能完成操作 '+error.code));
        else call.resolve(result);
      } else if (method === 'Fetch.requestPaused') {
        const url = new URL(params.request.url);
        const same = url.hostname.replace(/^www\./,'') === host.replace(/^www\./,'');
        const asset = (catalog[host] || []).some(domain=>url.hostname===domain || url.hostname.endsWith('.'+domain));
        const staticAsset = ['Image','Stylesheet','Font'].includes(params.resourceType) || !single && params.resourceType==='Script';
        const document = params.resourceType==='Document' && !documentStarted && url.href===target;
        const example = demo && url.hostname===host && params.resourceType==='Document' && !url.search &&
          (host==='mobile.ant.design' && /^\/~demos\/[a-z0-9_-]+\/?$/i.test(url.pathname) ||
           host==='ui.shadcn.com' && /^\/view\/new-york-v4\/chart-[a-z-]+$/.test(url.pathname));
        if (document) documentStarted = true;
        const allowed = url.protocol==='https:' && !url.port && !url.username && !url.password && params.request.method==='GET'
          && (single || demo ? document || example || (same || asset) && staticAsset : same || asset && staticAsset);
        const requestId = params.requestId;
        const action = allowed ? send('Fetch.continueRequest',{requestId},sessionId)
          : send('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'},sessionId);
        action.catch(()=>{});
      } else if (method === 'Network.responseReceived' && params.type==='Document') {
        status = params.response.status;
      }
    }
  });
  try {
    await send('Browser.setDownloadBehavior',{behavior:'deny'});
    const {targetId} = await send('Target.createTarget',{url:'about:blank'});
    const {sessionId} = await send('Target.attachToTarget',{targetId,flatten:true});
    const page = (method,params)=>send(method,params,sessionId);
    await page('Page.enable');
    if (single) await page('Emulation.setScriptExecutionDisabled',{value:true});
    await page('Network.enable');
    await page('Network.setBypassServiceWorker',{bypass:true});
    await page('Fetch.enable',{patterns:[{urlPattern:'*'}]});
    await page('Emulation.setDeviceMetricsOverride',{width:1440,height:880,deviceScaleFactor:1,mobile:false});
    const navigation = await page('Page.navigate',{url:target});
    if (navigation.errorText) throw Error(navigation.errorText);
    let ready = false;
    for (let attempt=0;attempt<12;attempt++) {
      await wait(600);
      const {result} = await page('Runtime.evaluate',{expression:"[document.readyState,location.hostname,document.title,document.body?.innerText?.slice(0,400)]",returnByValue:true});
      const [state,domain,title,content] = result.value || [];
      if (state==='loading' || !content || !domain || content.length<25) continue;
      if (domain.replace(/^www\./,'')!==host.replace(/^www\./,'') || status<200 || status>=300 ||
          /just a moment|access denied|verify you are human|checking your browser|captcha|安全验证|访问受限|访问验证|访问异常|访问被拒|^sign in|^log in/i.test(title+' '+content)) throw Error('页面不可用或需要验证');
      ready = true;
      break;
    }
    if (!ready) throw Error('页面未就绪');
    await wait(2800);
    const final = await page('Runtime.evaluate',{expression:"[location.hostname, getComputedStyle(document.body).fontFamily, document.body.innerText.slice(0,400), location.href]",returnByValue:true});
    const [domain,font,content,address] = final.result.value || [];
    if ((single || demo) && (address!==target || status<200 || status>=300)) throw Error('页面已跳转或不可用');
    if (!domain || domain.replace(/^www\./,'')!==host.replace(/^www\./,'') || !content ||
        /Times New Roman/.test(font) || /just a moment|access denied|verify you are human|安全验证|访问限制|访问验证/.test(content)) throw Error('样式或内容不可用');
    let offset = 0;
    if (demo) {
      await page('Runtime.evaluate',{expression:'window.scrollTo(0,390)'});
      await wait(2400);
      offset = (await page('Runtime.evaluate',{expression:'window.scrollY',returnByValue:true})).result.value;
      if ((await page('Runtime.evaluate',{expression:'location.href',returnByValue:true})).result.value!==target) throw Error('已跳转');
    }
    const {data} = await page('Page.captureScreenshot',{format:'jpeg',quality:85,clip:{x:0,y:offset,width:1440,height:880,scale:0.5}});
    const bytes = Buffer.from(data,'base64');
    if (bytes.length<6000 || bytes.length>524288) throw Error('画面内容不足或图片过大');
    if (single) return bytes;
    await writeFile(destination,bytes,{mode:0o600,flag:'wx'});
    return '待审';
  } finally {
    clearTimeout(timer);
    if (active) child.kill();
    await exit;
    await rm(profile,{recursive:true,force:true,maxRetries:3});
  }
}
async function worker() {
  while (requested.length) {
    const host = requested.shift();
    try { console.log(host,await capture(host)); }
    catch (error) {console.log(host,error.message);process.exitCode=1;}
  }
}
if (single) {
  try {
    let raw = '';
    for await (const chunk of process.stdin) {
      raw += chunk;
      if (raw.length > 2048) throw Error();
    }
    const target = new URL(raw);
    const host = Object.keys(catalog).find(name => name.replace(/^www\./,'')===target.hostname.replace(/^www\./,''));
    if (!host || !/^https:\/\/[a-z0-9.-]+(?:\/[a-zA-Z0-9_./~-]{0,1023})?$/.test(raw)
        || target.href!==raw && target.href!==raw+'/') throw Error();
    process.stdout.write(await capture(host,target.href));
  } catch {
    process.exitCode = 1;
  }
} else {
  await Promise.all([worker(),worker()]);
}
