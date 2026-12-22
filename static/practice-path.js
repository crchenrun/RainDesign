'use strict';

function practiceSteps(routes,editor,render) {
  const steps=select('#board-steps');
  function navigate(next,initial=false) {
    for (const button of steps.children) {
      if (button.dataset.step===next) button.setAttribute('aria-current','step');
      else button.removeAttribute('aria-current');
    }
    render(next,initial);
    if (initial) return;
    const hash=[...routes].find(entry=>entry[1]===next)[0];
    history.replaceState(history.state,'',hash);
    story.scrollTop=0;
    steps.querySelector('[aria-current]').focus({preventScroll:true});
  }
  for (const button of [...steps.children,...editor.querySelectorAll('[data-step]')]) {
    button.onclick=()=>navigate(button.dataset.step);
  }
  return navigate;
}

async function exportPrototype(data,stylesheet,heading,viewClass,render) {
  const response=await fetch(stylesheet);
  if (!response.ok) throw Error('原型样式读取失败，请检查本机服务。');
  const css=await response.text();
  const model=JSON.stringify(data).replaceAll('<','\\u003c');
  const file='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\';style-src \'unsafe-inline\';script-src \'unsafe-inline\';base-uri \'none\';form-action \'none\'">'+
    '<title>RainDesign · '+heading+'</title><style>'+css+'</style><body class="standalone"><main class="'+viewClass+'"></main><script>('+
    render.toString()+')(document.querySelector("main"),'+model+');</script></body></html>';
  downloadDesign(data.title,'html',file,'text/html');
}

function downloadDesign(title,extension,file,type) {
  const url=URL.createObjectURL(new Blob([file],{type:type+';charset=utf-8'}));
  const download=document.createElement('a');
  download.href=url;
  download.download=title.replace(/[\\/:*?"<>|]/g,'-')+'.'+extension;
  download.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
