import fs from 'node:fs';

const math = fs.readFileSync('src/network-math.mjs', 'utf8').replace(/^export /gm, '');
const client = fs.readFileSync('src/client.mjs', 'utf8').replace(/^export /gm, '');
const cli = fs
  .readFileSync('bin/ipferret.mjs', 'utf8')
  .replace(/^#!\/usr\/bin\/env node\n/, '')
  .replace(/import\s+\{[\s\S]*?\}\s+from\s+'..\/src\/client\.mjs';\n/, '')
  .replace(/import\s+\{[\s\S]*?\}\s+from\s+'..\/src\/network-math\.mjs';\n/, '')
  .replace(
    /const isDirectRun[\s\S]*$/,
    `runCli().then((code) => { process.exitCode = code; });\n`,
  )
  .replace(/^export /gm, '');

fs.mkdirSync('dist', { recursive: true });
const out = `#!/usr/bin/env node\n// Standalone single-file build of ipferret-cli v1.0.0 (https://ipferret.com/cli)\n\n${math}\n${client}\n${cli}`;
fs.writeFileSync('dist/ipferret', out, { mode: 0o755 });
console.log(`Built dist/ipferret (${Buffer.byteLength(out)} bytes)`);
