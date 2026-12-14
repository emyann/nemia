#!/usr/bin/env node
/**
 * The `ae` command: `main` over its arguments, or the admission hook alone (`ae admission`), which loads no engine. A refusal — an
 * error that carries a numeric `exitCode` — prints its sentence, which says what to do, and its `reason` in brackets after it where it
 * has one (a `WordedRefusal`), and exits with that code, never with a stack; anything else is a crash, printed whole, and exits 1.
 */
const argv = process.argv.slice(2);
const run =
  argv[0] === 'admission'
    ? import('../src/harness/claude/admission.ts').then(({ admissionHook }) => admissionHook(argv.slice(1)))
    : import('../src/cli/main.ts').then(({ main }) => main(argv));

run.catch((e) => {
  const refused = typeof e?.exitCode === 'number';
  console.error(refused ? (typeof e.reason === 'string' ? `${e.message} (${e.reason})` : e.message) : String(e));
  process.exit(refused ? e.exitCode : 1);
});
