async function promptLibrary(read,session,tag) {
  const entries=[];
  const [result,covers] = await Promise.all([
    read('/api/resources?' + new URLSearchParams({tag:'AI 提示词',sort:'title'})),
    read('/api/covers',session.token)
  ]);
  for (const resource of result.resources) {
    if (tag && !resource.tags.includes(tag)) continue;
    const origin = resource.provenance;
    const custom = covers.manual[resource.url];
    const example = origin.url === resource.url && Object.hasOwn(session.prompt_examples,origin.post_id)
      ? session.prompt_examples[origin.post_id] : null;
    if (!resource.description || (!example && !custom)) continue;
    const image = custom ? '/covers/' + encodeURIComponent(custom) : '/prompt-examples/' + example + '.svg';
    const title = example || origin.kind === 'curated_prompt'
      ? resource.title.replace(/^\d+\s+/,'').replace(/\s*· AI 提示词.*$/,'') : resource.title;
    entries.push({resource,title,image,custom,example});
  }
  return entries;
}

function referencePrompts(item) {
  const {labels} = item;
  const note = labels.note || '';
  const topic=labels.directions?.includes('移动端界面')?'移动端':'界面设计';
  const context='我正在设计[页面名称]，用户最需要完成的事是[核心任务]。';
  const observation=note?'请对照截图核实这条观察「'+note.replace(/[。\s]+$/,'')+'」。':'';
  const viewport=topic==='移动端'?'以 390 像素宽的手机为主，检查小屏上的按钮是否容易点击。':'以桌面端为主，说明窄屏下次要信息如何收起。';
  return {topic,
    prompt:context+'请分析所附截图的阅读顺序、主要操作和信息层级。'+observation+
      '结合我的任务，说明哪些做法可以借鉴，哪些需要舍弃，分别给出理由。图中看不出的交互请标记为待验证。',
    prototype:context+'参考所附截图的布局和视觉层级，用我的业务内容写一个可直接打开的单文件 HTML 原型。'+observation+
      '首屏突出核心任务，让主按钮可点击，提供操作成功、失败和重试的反馈。'+viewport+'使用虚构数据，避免复用参考品牌和文案。'};
}

const promptDrafts=new Map();

function showPromptEditor(panel,key,templates) {
  if (!promptDrafts.has(key)) promptDrafts.set(key,{values:new Map(),mode:0,custom:new Map()});
  const draft=promptDrafts.get(key);
  const modes=templates.prototype?['拆解参考图','生成页面原型']:['提示词'];
  if (draft.mode>=modes.length) draft.mode=0;
  panel.innerHTML='<div class="editor-top"><strong>提示词</strong><button type="button" id="reset-prompt">还原</button><button type="button" id="copy"><span aria-live="polite">复制提示词</span></button></div>'+
    '<div class="editor-modes" role="group" aria-label="提示词用途"></div><div class="editor-fields" id="prompt-fields"></div>'+
    '<button type="button" id="expand-fields" aria-controls="prompt-fields" hidden></button>'+
    '<div id="prompt"></div><textarea aria-label="编辑提示词全文" rows="9" hidden></textarea>'+
    '<div class="editor-bottom"><span></span><button type="button" id="edit-prompt">编辑全文</button></div>';
  const get=selector=>panel.querySelector(selector);
  const fields=get('.editor-fields');
  const choices=get('.editor-modes');
  const expand=get('#expand-fields');
  const text=get('#prompt');
  const edit=get('#edit-prompt');
  const full=get('textarea');
  const reset=get('#reset-prompt');
  const copy=get('#copy');
  const result=copy.querySelector('span');
  let timer;
  function expandFields(open) {
    expand.setAttribute('aria-expanded',String(open));
    expand.textContent=open?'收起字段 ↑':'展开其余 '+(fields.children.length-2)+' 个字段 ↓';
    for (const label of Array.from(fields.children).slice(2)) label.hidden=!open;
  }
  expand.onclick=()=>expandFields(expand.getAttribute('aria-expanded')!=='true');
  const source=()=>draft.mode?templates.prototype:templates.prompt;
  const tokens=()=>[...new Set(source().match(/\[[^\]\n]{1,80}\]/g)||[])];
  const value=token=>draft.values.get(token)?.trim()||token;
  const composed=()=>source().replace(/\[[^\]\n]{1,80}\]/g,value);
  const output=()=>draft.custom.get(draft.mode)??composed();
  function update() {
    clearTimeout(timer);
    result.textContent='复制提示词';
    copy.disabled=!output().trim();
    const manual=draft.custom.has(draft.mode);
    const remaining=manual?0:tokens().filter(token=>value(token)===token).length;
    reset.hidden=!draft.custom.size&&!draft.values.size;
    edit.textContent=manual?'返回模板':'编辑全文';
    get('.editor-bottom span').textContent=manual?'全文模式 · 仅本页保留':remaining?'还有 '+remaining+' 处可替换':'可直接复制';
    fields.hidden=manual||!fields.children.length;
    expand.hidden=manual||fields.children.length<=2;
    full.hidden=!manual;
    text.hidden=manual;
    if (manual) return;
    const parts=source().split(/(\[[^\]\n]{1,80}\])/g);
    text.replaceChildren();
    for (const [index,part] of parts.entries()) {
      if (index%2===0) {
        text.append(part);
        continue;
      }
      const mark=document.createElement('mark');
      mark.textContent=value(part);
      mark.classList.toggle('filled',mark.textContent!==part);
      mark.onclick=()=>{
        const input=Array.from(fields.querySelectorAll('input')).find(field=>field.name===part);
        if (input?.parentElement.hidden) expandFields(true);
        input?.focus();
      };
      text.append(mark);
    }
  }
  function render() {
    fields.replaceChildren();
    for (const token of tokens()) {
      const label=document.createElement('label');
      label.textContent=token.slice(1,-1);
      const input=document.createElement('input');
      input.name=token;
      input.autocomplete='off';
      input.placeholder='填入你的内容';
      input.value=draft.values.get(token)||'';
      input.oninput=()=>{
        if (input.value) draft.values.set(token,input.value);
        else draft.values.delete(token);
        update();
      };
      label.append(input);
      fields.append(label);
    }
    expandFields(false);
    for (const [index,option] of Array.from(choices.children).entries()) {
      option.setAttribute('aria-pressed',String(draft.mode===index));
    }
    full.value=draft.custom.get(draft.mode)??'';
    update();
  }
  choices.hidden=modes.length===1;
  if (!choices.hidden) modes.forEach((label,index)=>{
    const option=document.createElement('button');
    option.type='button';
    option.textContent=label;
    option.onclick=()=>{draft.mode=index;render();};
    choices.append(option);
  });
  full.oninput=()=>{draft.custom.set(draft.mode,full.value);update();};
  edit.onclick=()=>{
    if (full.hidden) {
      full.value=composed();
      draft.custom.set(draft.mode,full.value);
      update();
      full.focus();
    } else {
      if (full.value!==composed()&&!confirm('返回模板会放弃本次全文编辑，保留已填写的字段。继续吗？')) return;
      draft.custom.delete(draft.mode);
      update();
    }
  };
  reset.onclick=()=>{
    if (!confirm('还原这张图的所有提示词和已填写的字段？')) return;
    draft.values.clear();
    draft.custom.clear();
    render();
  };
  copy.onclick=async()=>{
    const content=output();
    clearTimeout(timer);
    try {
      await navigator.clipboard.writeText(content);
      if (output()!==content) return;
      result.textContent='已复制';
    } catch {
      if (!copy.isConnected||output()!==content) return;
      if (full.hidden) window.getSelection().selectAllChildren(text);
      else full.select();
      result.textContent='请手动复制';
    }
    timer=setTimeout(()=>{result.textContent='复制提示词';},2200);
  };
  render();
}

function setupReferenceDownload(anchor,image,title) {
  anchor.href=image;
  anchor.download=title.replace(/[\\/:*?"<>|]/g,'-')+(image.endsWith('.svg')?'.svg':'.jpg');
}

function setupImageCopy(button,image) {
  button.hidden=!window.ClipboardItem||!navigator.clipboard?.write;
  button.textContent='复制参考图';
  const source=image.src;
  button.onclick=async()=>{
    const copy=button.onclick;
    const png=async()=>{
      await image.decode();
      if (image.src!==source) throw Error('已切换图片');
      const canvas=document.createElement('canvas');
      canvas.width=image.naturalWidth;
      canvas.height=image.naturalHeight;
      const context=canvas.getContext('2d');
      context.drawImage(image,0,0);
      return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('图片不可用')),'image/png'));
    };
    try {
      await navigator.clipboard.write([new ClipboardItem({'image/png':png()})]);
      if (button.onclick===copy) button.textContent='图片已复制';
    } catch {
      if (button.onclick===copy) button.textContent='复制失败，请保存图片';
    }
    setTimeout(()=>{
      if (button.onclick===copy) button.textContent='复制参考图';
    },2400);
  };
}
