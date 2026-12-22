const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const context = vm.createContext({TextDecoder, Set});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../static/review.js'), 'utf8'), context);
const file = (name, bytes) => ({name, size:bytes.byteLength, arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)});

test('synthetic UTF-8 file and BOM decode without truncation', async () => {
  const bytes = new TextEncoder().encode('﻿<DL>中文 &amp; UI</DL>');
  assert.equal(await context.readLocalText(file('公开.html',bytes),8388608,/.html?$/i),'<DL>中文 &amp; UI</DL>');
});
test('missing, empty, oversized, wrong extension, invalid encoding and read error', async () => {
  await assert.rejects(context.readLocalText(null,8,/html/));
  await assert.rejects(context.readLocalText(file('x.html',new Uint8Array()),8,/html/));
  await assert.rejects(context.readLocalText({name:'x.html',size:9,arrayBuffer:()=>{throw Error('must not read');}},8,/html/),/超过/);
  await assert.rejects(context.readLocalText(file('x.zip',new Uint8Array([65])),8,/html/));
  await assert.rejects(context.readLocalText(file('x.html',new Uint8Array([255])),8,/html/),/UTF-8/);
  await assert.rejects(context.readLocalText({name:'x.html',size:1,arrayBuffer:async()=>{throw Error('permission denied');}},8,/html/),/权限/);
});

test('Karakeep JSON decoding preserves Unicode and rejects ZIP or wrong extension', async () => {
  const content = JSON.stringify({bookmarks:[], lists:[{id:'demo',name:'设计 / 研究'}]});
  const bytes = new TextEncoder().encode(content);
  assert.equal(await context.readLocalText(file('public.JSON',bytes),8388608,/\.json$/i),content);
  await assert.rejects(context.readLocalText(file('public.zip',bytes),8388608,/\.json$/i));
  await assert.rejects(context.readLocalText(file('public.html',bytes),8388608,/\.json$/i));
});
