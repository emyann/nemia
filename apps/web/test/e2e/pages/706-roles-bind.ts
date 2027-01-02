import path from 'node:path';
import { givenAndTakenBack } from '../access.ts';
import { photograph, themeOf } from '../board.ts';
import { FACTORIES } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT } from '../world.ts';

/** The factory whose access is changed. */
const FACTORY = FACTORIES.hiring.name;

/** The role the page creates, and the user it binds it to. */
const ROLE = 'e2e-page-role';
const TAKER = 'e2e-page-taker';

export default {
  /** Access given and taken back on a factory's Roles page (`givenAndTakenBack`), which leaves the store as seeded. */
  name: 'roles-bind',
  route: `/factories/${FACTORY}/roles`,
  expect: (page) =>
    givenAndTakenBack(page, {
      factory: FACTORY,
      role: ROLE,
      user: TAKER,
      bound: async () => {
        await photograph(page, path.join(OUT, `roles-bind-bound-${await themeOf(page)}.png`), { fullPage: true });
      },
    }),
} satisfies PageSpec;
