/**
 * How the words of a call are read before `npmCommandOf` judges them (`npxCallOf`): which are npx's options, where they end, and what the
 * text of a package names. What is taken and refused of a call once read is proved (`contracts/npm-command.contract.ts`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { npmCommandOf, npxCallOf } from './npm-command.ts';

/** What a line runs, or the reason it is refused, its words split at spaces and its first one the program. */
const read = (line: string) => {
  const [program = '', ...args] = line.split(' ');
  const ran = npmCommandOf(npxCallOf(program, args));
  return ran.kind === 'refused' ? ran.reason : [ran.identifier, ran.wanted, ran.command, ran.args.join(' ')];
};

test.for([
  ['npx -y pkg', ['pkg', '', null, '']],
  ['npx pkg@1.2.3 --flag', ['pkg', '1.2.3', null, '--flag']],
  ['npx --yes --quiet @scope/pkg@latest a b', ['@scope/pkg', 'latest', null, 'a b']],
  ['npx @scope/pkg', ['@scope/pkg', '', null, '']],
  ['npx -y pkg@^2', ['pkg', '^2', null, '']],
  ['npx --package=pkg@1.0.0 prog -x', ['pkg', '1.0.0', 'prog', '-x']],
  ['npx -p=pkg prog', ['pkg', '', 'prog', '']],
  ['npx -p pkg -- prog -y', ['pkg', '', 'prog', '-y']],
  ['npx -- pkg -- x', ['pkg', '', null, '-- x']],
  ['npx pkg --package=other', ['pkg', '', null, '--package=other']],
] as const)('taken: %s', ([line, runs]) => {
  assert.deepEqual(read(line), runs);
});

test.for([
  ['node s.js', 'NotNpx'],
  ['uvx pkg', 'NotNpx'],
  ['cmd /c npx pkg', 'NotNpx'],
  ['/usr/bin/npx pkg', 'NotNpx'],
  ['npx', 'NothingToRun'],
  ['npx -y', 'NothingToRun'],
  ['npx -c x', 'UnknownOption'],
  ['npx --registry=http://r pkg', 'UnknownOption'],
  ['npx -y --package', 'UnknownOption'],
  ['npx -p a -p b prog', 'SeveralPackages'],
  ['npx ./dir', 'NotOnRegistry'],
  ['npx owner/repo', 'NotOnRegistry'],
  ['npx github:o/r', 'NotOnRegistry'],
  ['npx a@npm:b', 'NotOnRegistry'],
  ['npx a@http://h/b', 'NotOnRegistry'],
  ['npx x.tgz', 'NotOnRegistry'],
  ['npx --package=./dir prog', 'NotOnRegistry'],
] as const)('refused: %s', ([line, reason]) => {
  assert.equal(read(line), reason);
});
