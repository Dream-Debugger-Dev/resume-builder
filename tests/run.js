// Runs every *.test.js in this folder as its own Node process and fails if any fails.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const files = fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.js')).sort();
let failed = 0;
files.forEach((f) => {
  console.log('\n=== ' + f + ' ===');
  const r = spawnSync(process.execPath, [path.join(__dirname, f)], { stdio: 'inherit' });
  if (r.status !== 0) failed++;
});
console.log(failed ? '\n' + failed + ' test file(s) FAILED' : '\nAll ' + files.length + ' test files passed');
process.exit(failed ? 1 : 0);
