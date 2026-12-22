import { spawnSync } from 'node:child_process';

process.env.DO_NOT_TRACK = '1';
const useKeychain = process.platform === 'darwin'
  && ['add', 'mcp'].includes(process.argv[2])
  && !process.env.BOARDUI_LICENSE_KEY
  && !Object.keys(process.env).some(name => /^BOARDUI_.*(?:URL|API)$/.test(name));

if (useKeychain) {
  const lookup = spawnSync('/usr/bin/security', [
    'find-generic-password', '-s', 'RainDesign.BoardUI.Pro', '-a', 'RainDesign', '-w'
  ], { encoding: 'utf8', timeout: 10000 });
  const key = lookup.stdout?.trim();
  if (lookup.status === 0 && key) {
    process.env = Object.defineProperty({ ...process.env }, 'BOARDUI_LICENSE_KEY', {
      value: key, enumerable: false
    });
  }
}

await import('boardui/dist/index.js');
