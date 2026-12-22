import { spawn } from 'node:child_process';
import { watch } from 'node:fs';

let running = false;
let pending = false;
let timer;

function check() {
  if (running) {
    pending = true;
    return;
  }
  running = true;
  const child = spawn('npm', ['run', 'check'], { stdio: 'inherit' });
  child.once('close', code => {
    running = false;
    if (pending) {
      pending = false;
      check();
    } else {
      console.log(code === 0 ? '检查通过，等待源码变化。' : '检查失败，修复后保存即可重试。');
    }
  });
}

function schedule() {
  clearTimeout(timer);
  timer = setTimeout(check, 500);
}

for (const directory of ['.', 'components', 'styles', 'utils', '../static', '../teaching']) {
  watch(directory, { recursive: ['components', 'styles', 'utils'].includes(directory) }, (event, file) => {
    if (!file || !/\.(?:tsx?|css|m?js|html)$/.test(file)) return;
    if (directory === '../static' && /^(?:boardui(?:-skills)?\.(?:css|js)|editorial\.js)$/.test(file)) return;
    schedule();
  });
}
watch('../tests/browser-boardui.mjs', schedule);
check();
