(async () => {
  if (location.origin !== 'http://127.0.0.1:8484') throw Error('仅适用于独立 8484 合成库');
  const get = selector => document.querySelector(selector);
  const checks = [];
  function check(value,label) {
    if (!value) throw Error(label);
    checks.push(label);
  }
  async function waitFor(condition) {
    for (let step=0;step<400;step++) {
      if (condition()) return;
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    throw Error('页面操作超时');
  }
  const change = value => {
    get('#preview-filter').value = value;
    get('#preview-filter').dispatchEvent(new Event('change'));
  };
  await waitFor(()=>get('.preview-card'));
  const url = 'https://www.w3.org/WAI/';
  check(state.gallery.length===15 && state.resources.length===8 && state.resources.every(item=>item.provenance.kind==='public_example'),'合成库基线');
  get('#show-filters').click();
  change('ready');
  check(document.querySelectorAll('.preview-card').length===1 && filteredResources()[0].url===url,'仅显示支持路径');
  get('[data-picture]').click();
  check(get('#capture-page').disabled && get('#cover-save').disabled,'默认禁止访问与保存');
  get('#allow-page').click();
  get('#capture-page').click();
  check(get('#capture-page').disabled && get('#cover-save').disabled,'截取中防重复');
  await waitFor(()=>!get('#cover-canvas').hidden || !get('#cover-error').hidden);
  check(get('#cover-error').hidden,'公开页面截取成功');
  check(get('#preview-options').hidden && !get('#discard-preview').hidden,'预览与联网授权分离');
  check(!(await api('/api/covers')).manual[url] && !get('#allow-page').checked,'未保存且访问许可已重置');
  check(get('#cover-dialog').scrollWidth<=get('#cover-dialog').clientWidth,'对话框不溢出');
  get('#cover-save').click();
  await waitFor(()=>!get('#cover-dialog').open);
  const stored = await api('/api/covers');
  const key = stored.manual[url];
  check(stored.details[key].kind==='page' && Boolean(stored.details[key].saved_at),'保存来源与时间');
  check(get('.site-label').textContent.includes('单页截图'),'卡片截图标识');
  check(coverFor({url:url+'#intro'})?.id!==key && coverFor({url:'https://www.w3.org/standards/'})?.id!==key,'同站页面不串图');
  check((await api('/api/export')).total===8 && (await api('/api/export?preview=saved')).total===0,'未自动入库');
  change('saved');
  check(filteredResources().length===1,'按已保存截图查找');
  get('[data-picture]').click();
  check(get('#cover-remove').disabled && !get('#cover-replace').checked,'移除前需确认');
  get('#cover-dialog [data-close]').click();
  check((await api('/api/covers')).manual[url]===key,'取消保留图片');
  const media = navigator.mediaDevices;
  if (media?.getDisplayMedia) {
    const track = {stopped:false,stop(){this.stopped=true;},getSettings(){return {displaySurface:'monitor'};}};
    const original = media.getDisplayMedia;
    try {
      media.getDisplayMedia = async () => ({getTracks:()=>[track],getVideoTracks:()=>[track]});
      get('[data-picture]').click();
      get('#capture-tab').click();
      await waitFor(()=>!get('#cover-error').hidden);
      check(track.stopped && get('#cover-save').disabled,'模拟误选屏幕时停止且不可保存');
      const source = document.createElement('canvas');
      source.width = 900;
      source.height = 550;
      const context = source.getContext('2d');
      context.fillStyle = '#317758';
      context.fillRect(0,0,900,550);
      const stream = source.captureStream(10);
      const video = stream.getVideoTracks()[0];
      video.getSettings = () => ({displaySurface:'browser'});
      media.getDisplayMedia = async () => stream;
      const paint = setInterval(() => context.fillRect(10,10,20,20),60);
      try {
        get('#capture-tab').click();
        await waitFor(()=>!get('#cover-canvas').hidden || !get('#cover-error').hidden);
        check(!get('#cover-canvas').hidden && video.readyState==='ended','合成视频帧生成预览，共享已停止');
        check(get('#cover-save').disabled,'已有截图需重新确认替换');
        get('#discard-preview').click();
        check(get('#cover-canvas').hidden && !get('#preview-options').hidden && get('#capture-page').disabled,'放弃预览后重新授权');
        check((await api('/api/covers')).manual[url]===key,'放弃后保留原有截图');
      } finally {clearInterval(paint);video.stop();}
      get('#cover-dialog [data-close]').click();
    } finally {media.getDisplayMedia=original;}
  }
  check(performance.getEntriesByType('resource').every(entry=>new URL(entry.name).origin===location.origin),'应用内资源均来自本机');
  return checks;
})()
