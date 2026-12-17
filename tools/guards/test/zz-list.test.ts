import { test } from 'vitest';
import fs from 'node:fs';
import { refusalWords } from './test-rules.test.ts';
test('list', () => {
  const out: string[] = [];
  for (const f of fs.readFileSync('/tmp/zz-files.txt', 'utf8').trim().split('\n')) {
    const lines = refusalWords(fs.readFileSync('../../' + f, 'utf8'));
    for (const l of lines) out.push(f.replace('packages/agent-orchestrator/', '') + ':' + l);
  }
  fs.writeFileSync('/tmp/zz-out.txt', out.join('\n'));
});
