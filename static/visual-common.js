const $ = selector => document.querySelector(selector);
const html = value => String(value ?? '').replace(/[&<>"']/g, letter => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[letter]));
const kinds = {site:'站点首页',demo:'公开演示',page:'页面截图',tab:'标签页截图',manual:'手动配图'};
const states = {suggested:'建议',confirmed:'已确认',unlabeled:'待标注'};
let token, toastTimer;


async function request(path, body, download=false) {
  const response = await fetch(path, {
    method:body ? 'POST' : 'GET',
    headers:{'X-RainDesign-Token':token || '', 'Content-Type':'application/json'},
    body:body ? JSON.stringify(body) : undefined,
  });
  if (download && response.ok) return response.blob();
  const result = await response.json();
  if (!response.ok) throw Error(result.error || '本机请求失败，请刷新。');
  return result;
}

function sample(image) {
  const canvas = document.createElement('canvas');
  canvas.width=60;
  canvas.height=36;
  const context=canvas.getContext('2d');
  context.drawImage(image,0,0,60,36);
  const pixels=context.getImageData(0,0,60,36).data;
  const buckets=new Map();
  for (let offset=0;offset<pixels.length;offset+=4) {
    const rgb=[pixels[offset],pixels[offset+1],pixels[offset+2]];
    const key=rgb.map(value=>value>>5).join('');
    if (!buckets.has(key)) buckets.set(key,{count:0,sum:[0,0,0]});
    const bucket=buckets.get(key);
    bucket.count++;
    rgb.forEach((value,index)=>bucket.sum[index]+=value);
  }
  const sorted=[...buckets.values()].map(({count,sum})=>{
    const rgb=sum.map(value=>Math.round(value/count));
    return {rgb,weight:count*(1+(Math.max(...rgb)-Math.min(...rgb))/50)};
  }).sort((left,right)=>right.weight-left.weight);
  const picked=[];
  for (const {rgb} of sorted) {
    if (picked.some(other=>Math.hypot(...rgb.map((value,index)=>value-other[index]))<55)) continue;
    picked.push(rgb);
    if (picked.length===5) break;
  }
  return picked.map(rgb=>'#'+rgb.map(value=>value.toString(16).padStart(2,'0')).join('').toUpperCase());
}

function chip(hex) {
  return `<svg width="16" height="16" aria-hidden="true"><rect width="16" height="16" rx="4" fill="${hex}" stroke="#0001"/></svg>`;
}
function toast(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  toastTimer = setTimeout(()=>$('#toast').hidden=true,3500);
}
