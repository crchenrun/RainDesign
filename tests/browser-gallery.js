(async()=>{
  if (location.origin!=='http://127.0.0.1:8488' || !all.some(item=>item.url==='https://example.org/unlisted')) throw Error('仅用于独立 8488 画廊合成库');
  const checks=[];
  function check(value,label) {
    if(!value) throw Error(label);
    checks.push(label);
  }
  async function waitFor(condition) {
    for(let step=0;step<120;step++) {
      if(condition()) return;
      await new Promise(resolve=>setTimeout(resolve,40));
    }
    throw Error('Timeout '+condition+' '+$('#save-error').textContent);
  }
  const click=selector=>$(selector).click();
  const select=(field,value)=>{
    $('#'+field).value=value;
    $('#'+field).dispatchEvent(new Event('change'));
  };
  const search=value=>{
    $('#query').value=value;
    $('#query').dispatchEvent(new Event('input'));
  };
  const type=(field,value)=>{
    form.elements[field].value=value;
    form.elements[field].dispatchEvent(new Event('input',{bubbles:true}));
  };
  const initial=all.length;
  check(initial>=2 && visible.length===initial,'两个合成封面可见');
  check(all.filter(item=>item.kind==='site').every(item=>item.status==='suggested'),'公开图保持建议状态');
  if (initial>24) {
    check(wall.children.length===24,'初始分页');
    click('#more');
    check(wall.children.length===Math.min(48,initial),'展开第二页');
  }
  check(!$('#tools').offsetHeight,'来源和导出默认收起');
  click('#toggle-tools');
  check($('[data-kind="manual"]').offsetHeight>0,'展开后显示来源');
  click('[data-kind="manual"]');
  check(visible.length===1 && $('#visual-export').hidden,'未入库手动图不导出');
  check(!(await request('/api/visuals?kind=manual')).total,'只读结果隔离');
  click('[data-kind="page"]');
  check(visible.length===1 && visible[0].status==='unlabeled','实图与首页分开');
  click('.visual-card');
  await waitFor(()=>$('#palette button'));
  check(viewer.open && $('#palette').textContent.includes('#'),'本机取色');
  type('style','自定义风格');
  type('scene','体验研究');
  type('page_type','文档门户');
  type('color','蓝色');
  type('note','<img src=x> 仅作文本');
  click('#save');
  await waitFor(()=>!viewer.open);
  check(visible[0].status==='confirmed' && $('.confirmed'),'人工标注保存');
  select('style','自定义风格');
  select('scene','体验研究');
  select('page_type','文档门户');
  select('status','confirmed');
  click('[data-color="蓝色"]');
  search('仅作文本 文档');
  check(visible.length===1 && filters.size===7,'四类组合筛选、搜索、来源和状态');
  const exported=await request($('#visual-export').getAttribute('href'));
  check(exported.total===1 && exported.images[0].labels.note==='<img src=x> 仅作文本','筛选与正式库只读接口一致');
  click('[data-color="粉色"]');
  check(!visible.length && !$('#empty').hidden,'空结果可恢复');
  click('#reset');
  check(visible.length===initial && document.activeElement===$('#query'),'重置并还原焦点');
  click('.visual-card');
  const first=current.id;
  viewer.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
  check(current.id!==first,'方向键切换');
  click('#close');
  await waitFor(()=>!viewer.open);
  click('[data-kind="page"]');
  click('.visual-card');
  check(form.elements.note.value.includes('<img') && !$('#annotation img'),'标注不执行 HTML');
  click('#restore');
  await waitFor(()=>!viewer.open);
  check(visible[0].status==='unlabeled','清空人工标注');
  click('.visual-card');
  type('style','留白');
  type('scene','体验研究');
  type('page_type','海报');
  type('color','蓝色');
  const draft={style:'已更新',scene:'品牌设计',page_type:'海报',color:'蓝色',note:'其他窗口'};
  await request('/api/gallery/labels',{id:current.id,image_key:current.image_key,revision:current.revision,labels:draft});
  click('#save');
  await waitFor(()=>!$('#save-error').hidden);
  check(viewer.open && form.elements.style.value==='留白','冲突保留草稿');
  check((await request('/api/visuals?kind=page')).images[0].labels.note==='其他窗口','冲突未覆盖');
  click('#close');
  check(performance.getEntriesByType('resource').every(entry=>new URL(entry.name).origin===location.origin),'无第三方请求');
  return checks;
})()
