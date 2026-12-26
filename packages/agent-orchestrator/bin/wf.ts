#!/usr/bin/env node
import { exitCodeOf, refusalWords } from '../src/cli/exit.ts';

import('../src/cli/main.ts')
  .then(({ aliased }) => aliased(process.argv.slice(2)))
  .catch((e: unknown) => {
    console.error(refusalWords(e));
    process.exit(exitCodeOf(e));
  });
