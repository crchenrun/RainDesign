(async () => {
  if (location.origin !== 'http://127.0.0.1:8484') throw Error('仅适用于独立 8484 合成库');
  const checks = [];
  const get = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const check = (condition, label) => {
    if (!condition) throw Error(label);
    checks.push(label);
  };
  async function waitFor(test) {
    for (let attempt = 0; attempt < 150; attempt++) {
      if (test()) return;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw Error('未能完成 ' + String(test));
  }
  function search(value) {
    get('#search').value = value;
    get('#search').dispatchEvent(new Event('input'));
  }
  await waitFor(() => all('.preview-card').length);
  const baseline = await api('/api/resources');
  check(baseline.total === 8 && baseline.resources.every(item => item.provenance.kind === 'public_example'), '仅使用合成库');
  check(all('.preview-card').length === 12 && get('#inbox-count').textContent === '15', '初筛与分组');
  const shelves = all('#shelves button');
  const totalGroups = Number(shelves[0].querySelector('small').textContent);
  check(totalGroups===14 && shelves.slice(1).reduce((sum,button)=>sum+Number(button.querySelector('small').textContent),0)===totalGroups,'每组仅归入一个用途');
  for (const button of shelves.slice(1)) {
    button.click();
    check(all('.preview-card').length===Number(button.querySelector('small').textContent) &&
      location.search.includes('shelf='+button.dataset.shelf),'按用途跨分类浏览');
    const picker = get('#shelf-section');
    if (picker.parentElement.hidden) continue;
    let sectionTotal = 0;
    for (const option of [...picker.options].slice(1)) {
      picker.value = option.value;
      picker.dispatchEvent(new Event('change'));
      check(location.search.includes('section='+option.value) && all('.preview-card').length>0,'主题可直达');
      sectionTotal += all('.preview-card').length;
    }
    check(sectionTotal===Number(button.querySelector('small').textContent),'每个网址组恰好一个细分主题');
  }
  const sample = {url:'https://example.org/test',tags:[],folder_path:['B端竞品','在线教育'],title:'课程平台'};
  check(inboxGroupInfo([sample,{...sample,folder_path:[]}]).section==='education','跨来源保留具体业务目录');
  check(inboxGroupInfo([{...sample,title:'--------国外产品--------'}]).shelf==='markers','目录分隔符不计作竞品');
  check(inboxGroupInfo([{...sample,topic:'字体排版',evidence:'manual'}]).shelf==='assets','不覆盖人工指定');
  check(inboxGroupInfo([{...sample,folder_path:['内部网址','B端竞品']}]).shelf==='work','内部目录优先');
  get('#nav-all').click();
  check(all('[data-id]').length===8 && get('#inbox-banner').hidden,'用途不影响正式库');
  history.back();
  await waitFor(()=>state.gallery && state.shelf===shelves.at(-1).dataset.shelf && get('#nav-inbox[aria-current=page]'));
  history.forward();
  await waitFor(()=>!state.gallery && get('#nav-all[aria-current=page]'));
  get('#nav-inbox').click();
  await waitFor(()=>all('.preview-card').length===12);
  get('#group-switch').click();
  check(all('.preview-card').length === 13, '逐条显示');
  get('#group-switch').click();
  get('[data-category="待判断"]').click();
  check(all('.preview-card').length === 2, '未匹配仍可浏览');
  get('[data-category=""]').click();
  search('Safari 设计 mobbin');
  check(all('.preview-card').length === 1 && !location.search.includes('mobbin'), '跨来源检索不写入地址栏');
  search('mobbin');
  get('.match-count').click();
  check(all('.group-item').length === 2 && get('#group-items').textContent.includes('Chrome'), '跨批分组对照');
  all('.group-item')[1].click();
  await waitFor(() => get('#import-dialog').open);
  check(all('[data-candidate]').length === 1 && !get('[data-candidate]').checked, '仅预览指定卡片，默认未选');
  check(get('.duplicate-details').textContent.includes('其他批次 1 条'), '可解释的跨批候选');
  check(!get('#apply-topics').checked && get('#review-list').textContent.includes('建议分类'), '细分类只建议');
  check(get('#import-dialog').scrollWidth <= get('#import-dialog').clientWidth, '核对弹窗无横向溢出');
  get('[data-candidate]').click();
  get('#confirm-selection').click();
  check(get('#commit-import').disabled, '未确认重复项时阻止提交');
  get('[data-ack]').click();
  check(!get('#commit-import').disabled, '双重确认可提交');
  get('#apply-topics').click();
  check(get('#commit-import').disabled && !get('#confirm-selection').checked, '变更分类选择需再次确认');
  get('#confirm-selection').click();
  check((await api('/api/export')).total === 8, '预览不进入导出');
  get('#commit-import').click();
  await waitFor(() => !get('#import-dialog').open && get('#inbox-count').textContent === '14' && !get('.match-count'));
  const saved = await api('/api/export');
  const imported = saved.resources.filter(item => item.provenance.kind === 'browser_bookmarks');
  check(saved.total === 9 && imported.length === 1 && imported[0].source === 'Chrome · Default', '只导入勾选项');
  check(imported[0].provenance.folder_path.join('/') === '收藏栏/设计参考', '原目录保留');
  check(imported[0].category === '界面与网页', '采用的建议进入分类和导出');
  get('#open-inbox').click();
  await waitFor(() => get('[data-inbox-preview]'));
  check(get('#inbox-batches').textContent.includes('已导入 1 条'), '进度回读');
  get('[data-inbox-preview]').click();
  await waitFor(() => get('#import-dialog').open);
  check(get('#review-list').textContent.includes('本条已导入') && all('[data-candidate]:checked').length === 0, '再次预览不默认勾选');
  get('#import-dialog .dialog-footer [data-close]').click();
  check(get('#inbox-dialog').open, '返回批次');
  get('#inbox-dialog [data-close]').click();
  check(document.documentElement.scrollWidth <= innerWidth, '页面无横向溢出');
  check(performance.getEntriesByType('resource').every(entry => new URL(entry.name).origin === location.origin), '零第三方资源请求');
  return {checks, passed:checks.length, width:innerWidth};
})()
