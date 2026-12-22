(async () => {
  if (location.origin !== 'http://127.0.0.1:8484') throw Error('只允许独立 8484 合成库');
  const get = selector => document.querySelector(selector);
  const list = selector => [...document.querySelectorAll(selector)];
  const checks = [];
  function check(value, label) {
    if (!value) throw Error(label);
    checks.push(label);
  }
  async function waitFor(test) {
    for (let attempt=0;attempt<100;attempt++) {
      if (test()) return;
      await new Promise(resolve=>setTimeout(resolve,50));
    }
    throw Error('Timeout '+String(test));
  }
  await waitFor(()=>get('.preview-card'));
  check(state.gallery.length===15 && state.resources.every(item=>item.provenance.kind==='public_example'),'synthetic baseline');
  check(list('[data-topic]').length>3,'topic suggestions');
  get('#show-filters').click();
  get('#evidence-filter').value = 'mixed';
  get('#evidence-filter').dispatchEvent(new Event('change'));
  check(list('.preview-card').length===1 && get('.preview-card').textContent.includes('多个方向'),'uncertain folder isolated');
  get('.preview-card').click();
  await waitFor(()=>get('#import-dialog').open);
  check(get('#review-list').textContent.includes('目录含多个方向') && !get('[data-candidate]').checked,'mixed folder not preselected');
  get('#import-dialog .dialog-footer [data-close]').click();
  get('#nav-all').click();
  check(!state.gallery && get('#browse-inbox').textContent.includes('15') && !get('#browse-inbox').hidden,'library offers pending shortcut');
  get('#with-cover').click();
  const subset = await api('/api/export?' + queryParams());
  check(subset.total>0 && subset.total===list('.resource-card').length && subset.resources.every(coverFor),'illustrated export matches library');
  check(location.search.includes('with_cover=true') && !get('#topics').getClientRects().length,'library filter location');
  get('#browse-inbox').click();
  await waitFor(()=>state.gallery && get('.preview-card'));
  check(!state.evidence && !state.withCover && document.activeElement.matches('[data-topic]'),'gallery resets filters and restores focus');
  document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true}));
  check(document.activeElement === list('[data-topic]').at(-1) && !state.topic,'keyboard navigation does not select');
  document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
  check(document.activeElement === get('[data-topic]'),'keyboard wraps to first topic');
  get('[data-topic="动效交互"]').click();
  check(list('.preview-card').length===2,'topic filter');
  get('[data-topic=""]').click();
  get('#with-cover').click();
  check(list('.real-cover').length>0 && list('.real-cover').length===list('.preview-card').length,'only illustrated');
  check(get('#with-cover').textContent.includes(list('.preview-card').length+' 组'),'cover count uses visible groups');
  await Promise.all(list('.real-cover img').map(image=>{image.loading='eager';return image.decode();}));
  check(list('.real-cover img').every(image=>image.naturalWidth===720 && new URL(image.src).origin===location.origin),'local images decoded');
  get('#with-cover').click();
  get('[data-category="待判断"]').click();
  const target = state.gallery[Number(get('[data-picture]').dataset.picture)];
  get('[data-picture]').click();
  const source = document.createElement('canvas');
  source.width=800;
  source.height=500;
  source.getContext('2d').fillRect(0,0,800,500);
  const blob = await new Promise(resolve=>source.toBlob(resolve));
  const transfer = new DataTransfer();
  transfer.items.add(new File([blob],'synthetic.png',{type:'image/png'}));
  get('#cover-dialog').dispatchEvent(new ClipboardEvent('paste',{clipboardData:transfer,bubbles:true}));
  await waitFor(()=>!get('#cover-save').disabled);
  check(!get('#cover-canvas').hidden && !(await api('/api/covers')).manual[target.url],'preview before save');
  get('#cover-save').click();
  await waitFor(()=>!get('#cover-dialog').open || !get('#cover-error').hidden);
  check(!get('#cover-dialog').open,'manual save');
  const identity = (await api('/api/covers')).manual[target.url];
  check(Boolean(identity) && get('.real-cover .site-label').textContent.includes('手动配图'),'manual cover applied');
  await get('.real-cover img').decode();
  check((await api('/api/export')).total===8,'no import');
  let conflict = false;
  try {await api('/api/covers',{method:'POST',body:{url:target.url,previous:'stale',remove:true}});}
  catch (error) {conflict=error.status===409;}
  check(conflict,'stale change rejected');
  get('[data-picture]').click();
  check(get('#cover-remove').disabled,'explicit consent');
  get('#cover-replace').click();
  get('#cover-remove').click();
  await waitFor(()=>!get('#cover-dialog').open && !get('#cover-canvas'));
  check(!(await api('/api/covers')).manual[target.url] && !get('.real-cover'),'reset cover');
  get('[data-category="设计相关"]').click();
  check(document.documentElement.scrollWidth<=innerWidth,'no horizontal overflow');
  check(performance.getEntriesByType('resource').every(entry=>new URL(entry.name).origin===location.origin),'no external requests');
  return checks;
})()
