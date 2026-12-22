import {writeFile} from 'node:fs/promises';
import {setTimeout as wait} from 'node:timers/promises';

export async function testMotion({evaluate,until,send,resize}) {
  const check = async expression=>{
    if (!await evaluate(expression)) throw Error(expression);
  };
  const capture = async name=>{
    if (process.env.RD_CAPTURE!=='1') return;
    await wait(300);
    const {data} = await send('Page.captureScreenshot',{format:'png'});
    await writeFile('artifacts/motion-'+name+'.png',Buffer.from(data,'base64'),{mode:0o600});
  };
  const preference = value=>send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value}]});
  await preference('no-preference');
  await check("!$('#nav-motion').hidden && !$('#nav-knowledge').hidden");
  for (const width of [320,390,961,1040,1171,1280]) {
    await resize(width);
    await check("document.documentElement.scrollWidth<=innerWidth");
  }
  await evaluate("$('#nav-motion').click()");
  await until("location.pathname==='/motion' && document.querySelectorAll('.preview').length===9");
  await until("clips[0].animations[0].playState==='running'");
  const time = await evaluate("clips[0].animations[0].currentTime");
  await until('clips[0].animations[0].currentTime>'+time);
  await evaluate("$('#toggle-all').click()");
  await until("clips.every(clip=>clip.animations.every(animation=>animation.playState==='paused'))");
  await capture('desktop');
  await evaluate("$('#groups button:nth-child(2)').click()");
  await check("document.querySelectorAll('#examples article:not([hidden])').length===2");
  await evaluate("$('#groups button').click()");
  for (const width of [320,390,768,960,1150,1440]) {
    await resize(width);
    await check("document.documentElement.scrollWidth<=innerWidth");
    await evaluate("$('.preview').click()");
    await check("player.open && player.scrollWidth<=player.clientWidth && $('#player svg')");
    await evaluate("$('#position').value=1200;$('#position').dispatchEvent(new Event('input'))");
    await check("active.animations.every(animation=>animation.currentTime===1200 && animation.playState==='paused')");
    if (width===390) await capture('detail');
    await evaluate("$('#speed').value='0.5';$('#speed').dispatchEvent(new Event('change'));$('#restart').click()");
    await until("active.animations.every(animation=>animation.playState==='running' && animation.playbackRate===.5)");
    await check("active.animations[0].currentTime<1200");
    await evaluate("$('#play').click();$('.close-button').click()");
    await until("!active && document.querySelectorAll('.preview svg').length===9");
  }
  await resize(390);
  await evaluate("scrollTo(0,0);$('#toggle-all').click()");
  await until("clips[0].animations[0].playState==='running' && clips[8].animations[0].playState==='paused'");
  await capture('mobile');
  await evaluate("clips[8].article.scrollIntoView()");
  await until("clips[8].animations[0].playState==='running' && clips[0].animations[0].playState==='paused'");
  await preference('reduce');
  await until("clips.every(clip=>!clip.enabled)");
  await send('Page.reload');
  await until("document.querySelectorAll('.preview').length===9 && document.readyState==='complete'");
  await check("clips.every(clip=>clip.animations.every(animation=>animation.playState==='paused'))");
  await resize(1280);
  await evaluate("scrollTo(0,0)");
  await capture('still');
  const sample = async fraction=>{
    const clip = await evaluate(`(async()=>{
      $('#position').value=active.duration*${fraction};
      $('#position').dispatchEvent(new Event('input'));
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const {x,y,width,height}=$('#player .stage').getBoundingClientRect();
      return {x:x+scrollX,y:y+scrollY,width,height,scale:1};
    })()`);
    return (await send('Page.captureScreenshot',{format:'png',clip})).data;
  };
  for (let index=0;index<9;index++) {
    await evaluate(`clips[${index}].article.querySelector('.preview').click()`);
    await check("player.open && active.animations.length>0");
    await evaluate("Promise.all(player.getAnimations().map(animation=>animation.finished)).then(()=>true)");
    if (await sample(.05)===await sample(.51)) throw Error('Unchanged frames for example '+index);
    await evaluate("$('#restart').click()");
    await until("active.animations[0].currentTime>100");
    await check("active.animations.every(animation=>animation.playState==='running')");
    await evaluate("$('#play').click();player.close()");
    await until("!active");
  }
  console.log('Motion playback, seeking, filters, responsive layout and reduced motion passed');
}
