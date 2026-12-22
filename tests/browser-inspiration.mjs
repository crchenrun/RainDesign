import {writeFile} from 'node:fs/promises';
import {setTimeout as wait} from 'node:timers/promises';

export async function testInspiration({evaluate,until,send,resize}) {
  let count=0;
  async function check(expression) {
    if (!await evaluate(expression)) throw Error(expression);
    count++;
  }
  async function click(selector) {
    await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  }
  async function capture(name) {
    if (process.env.RD_CAPTURE!=='1') return;
    await wait(300);
    const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:90});
    await writeFile('artifacts/v110-'+name+'.jpg',Buffer.from(data,'base64'),{mode:0o600});
  }
  async function key(key,code,windowsVirtualKeyCode) {
    for (const type of ['keyDown','keyUp']) {
      const text=key==='Enter' && type==='keyDown'?'\r':'';
      await send('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode,text});
    }
  }
  async function search(query) {
    await evaluate("$('#query').focus();$('#query').select()");
    await send('Input.insertText',{text:query});
    await key('Enter','Enter',13);
    await until(`filters.get('intent')===${JSON.stringify(query)} && ranked && !$('#describe').disabled`);
  }
  await check("location.origin==='http://127.0.0.1:8490'");
  await click('#nav-gallery');
  await until("document.querySelector('.pick') && !$('#describe').hidden");
  await capture('gallery');
  await key('/','Slash',191);
  await check("document.activeElement===$('#query')");
  await search('适合 AI 产品官网的深色科技感设计');
  await check("visible.length>2 && visible.filter(item=>item.match.full).map(item=>item.title).join()==='Framer,Spline'");
  await click('#toggle-tools');
  await check("$('#visual-export').offsetHeight>0");
  await check("wall.textContent.includes('未命中 AI') && !$('#visual-export').hidden");
  await check("(async()=>{const result=await request($('#visual-export').getAttribute('href'));return result.total===visible.filter(item=>item.resources.length).length && result.images.every(item=>item.match && !item.image_key && item.resources.length)})()");
  await check("location.search.includes('intent=') && !filters.has('q')");
  await capture('results');
  await click('.visual-card');
  await check("viewer.open && $('#why').textContent.includes('风格') && $('#why').textContent.includes('智能体')");
  await key('Escape','Escape',27);
  await until('!viewer.open');
  await click('#strict');
  await check("visible.length===2 && visible.every(item=>item.match.full) && filters.has('strict') && $('#visual-export').hidden");
  await click('#strict');
  await click('[data-color="蓝色"]');
  await check("visible.length && visible.every(item=>item.labels.color==='蓝色')");
  await evaluate('window.beforeReload=true');
  await send('Page.reload');
  await until("!window.beforeReload && document.querySelector('.reason')");
  await check("filters.get('color')==='蓝色' && $('#query').value.startsWith('适合') && !$('#interpretation').hidden");
  await click('#clear');
  await click('[data-example*="后台"]');
  await until("ranked && !$('#describe').disabled");
  await check("visible.some(item=>item.title==='MUI' && item.match.hits.some(hit=>hit.term==='后台' && hit.related))");
  await check("['shadcn-dashboard','shadcn-tasks'].every(id=>visible.some(item=>item.id===id && item.kind==='demo' && item.match.hits.some(hit=>hit.term==='后台' && !hit.related)))");
  await click('#strict');
  await check("!visible.length && !$('#empty').hidden && filters.has('strict')");
  await click('#strict');
  for (const width of [320,375,768,1440]) {
    await resize(width);
    await check("document.documentElement.scrollWidth<=innerWidth && $('#finder').scrollWidth<=$('#finder').clientWidth");
    if(width===375) await capture('mobile');
  }
  await capture('dashboard');
  await click('#pick-top');
  await until("picker.open");
  await check("$('#chosen-images').children.length===3 && !$('#confirm-picks').disabled");
  await click('#cancel-picks');
  await check("picks.size===Math.min(3,visible.length) && !$('#selection').hidden && $('#selection').getBoundingClientRect().bottom<=innerHeight");
  await search('蓝色产品官网，不要插画');
  await check("ranked.search.excluded[0]==='插画' && visible.length>0 && visible.every(item=>!JSON.stringify(item.labels).includes('插画'))");
  await check('picks.size>=2');
  await click('#add-picks');
  await until('picker.open');
  await evaluate("$('#create-name').value='后台组件方向'");
  await click('#confirm-picks');
  await until("!picker.open && $('#toast a')");
  await check("(async()=>{const project=(await request('/api/boards')).boards[0];return project.name==='后台组件方向' && project.keys.length>=2 && !picks.size})()");
  await click('#literal');
  await check("!ranked && filters.has('q') && !filters.has('intent')");
  await click('#clear');
  await click('[data-example*="渐变"]');
  await until("ranked && !$('#describe').disabled");
  await check("visible[0].match.full && visible[0].title==='Canva'");
  await click('.visual-card');
  await click('#annotate');
  await check("!form.hidden && $('#save').offsetHeight>0");
  await evaluate("form.elements.style.value='黑白极简';form.elements.color.value='黑白';form.elements.scene.value='测试';form.elements.note.value='样例';form.elements.page_type.value='文档';");
  await click('#save');
  await until("!busy && !viewer.open && !$('#describe').disabled");
  await check("!visible.some(item=>item.title==='Canva') && all.find(item=>item.title==='Canva').status==='confirmed'");
  await search('不存在的示例abcdef');
  await check("!visible.length && !$('#empty').hidden");
  await click('#reset');
  await check("!ranked && !filters.size && visible.length===all.length");
  await evaluate("Promise.all([describe('深色科技'),describe('黑白')])");
  await check("ranked.search.terms.join()==='黑白'");
  await evaluate("describe('深色 不要深色')");
  await check("!ranked && !$('#error').hidden && !$('#describe').disabled");
  await check("performance.getEntriesByType('resource').every(entry=>new URL(entry.name).origin===location.origin)");
  console.log('inspiration',count);
}
