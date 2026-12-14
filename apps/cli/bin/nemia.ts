#!/usr/bin/env node
import { main } from '../src/main.ts';
import { exited } from '../src/exited.ts';
import { Refused, refusedIn } from '../src/refused.ts';

main(process.argv.slice(2), 'nemia')
  .then(exited)
  .catch((e: unknown) => {
    console.error(refusedIn(e, process.argv.slice(2)));
    exited(e instanceof Refused ? e.code : 1);
  });
