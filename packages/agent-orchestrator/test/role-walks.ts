/**
 * The Role door's contract (`RoleDoor`, `src/role/role.store.ts`), as walks (`door-walks.ts`, awaited by `walkedOn`): every collection's
 * rows, run on the keyspace and on the memory stand-in by `src/role/role.store.test.ts`. An object written is read back whole, listed in
 * its
 * namespace alone (a store-wide kind's across the store), written again over itself, and removed, saying whether one was there. And the
 * door's refusals, and `check`, which makes every refusal of a write and writes nothing:
 * a name that is no factory's or no object's, and a spec the model refuses (`Invalid`), nothing written.
 */
import type { RoleSpec } from 'objects';
import type { AsyncDoorWalk } from './door-walks.ts';
import { acted, settled } from './door-walks.ts';
import type { RoleDoorShape, RoleRecord } from '../src/role/role.store.ts';

type Walk = AsyncDoorWalk<RoleDoorShape>;

const RULES: RoleSpec = { rules: [{ resources: ['runs'], resourceNames: [], verbs: ['get', 'list'] }] };

/** A role named `name` in `namespace` (null for a store-wide one), granting `spec`. */
const aRole = (name: string, namespace: string | null = 'acme', spec: RoleSpec = RULES) =>
  ({ namespace, name, since: '2026-11-01T00:00:00.000Z', spec, origin: 'user' }) satisfies RoleRecord<RoleSpec>;

/** A role the template keeps, as the factory's pass writes it. */
const aTemplateRole = (name: string, spec: RoleSpec = RULES) =>
  ({ ...aRole(name, 'acme', spec), origin: 'template' }) satisfies RoleRecord<RoleSpec>;

export const ROLE_WALKS: Readonly<Record<string, readonly Walk[]>> = {
  'roles.list': [
    { name: 'a factory with none lists none', walk: async ({ door }) => await settled(door.roles.list('acme')), says: [] },
    {
      name: "a factory's own, by name",
      walk: async ({ door }) => {
        await settled(door.roles.write(aRole('reader')));
        await settled(door.roles.write(aRole('writer')));
        await settled(door.roles.write(aRole('other', 'elsewhere')));
        return (await settled(door.roles.list('acme'))).map((r) => r.name);
      },
      says: ['reader', 'writer'],
    },
    {
      name: 'REFUSED: a name that is no factory is Invalid',
      walk: async ({ door }) => await acted(door.roles.list('No Factory')),
      says: { refused: 'Invalid' },
    },
  ],
  'roles.read': [
    { name: 'none where none is written', walk: async ({ door }) => await settled(door.roles.read('acme', 'reader')), says: undefined },
    {
      name: 'the role written, whole',
      walk: async ({ door }) => {
        await settled(door.roles.write(aRole('reader')));
        return await settled(door.roles.read('acme', 'reader'));
      },
      says: aRole('reader'),
    },
  ],
  'roles.write': [
    {
      name: 'REFUSED: a rule of a resource the api does not serve is Invalid, and nothing is written',
      walk: async ({ door }) => {
        const broken = { rules: [{ resources: ['frobnicate'], resourceNames: [], verbs: ['get'] }] } as unknown as RoleSpec;
        return [await acted(door.roles.write(aRole('reader', 'acme', broken))), await settled(door.roles.read('acme', 'reader'))];
      },
      says: [{ refused: 'Invalid' }, undefined],
    },
  ],
  'roles.check': [
    {
      name: 'REFUSED: a name the door refuses is Invalid, and nothing is written',
      walk: async ({ door }) => [await acted(door.roles.check(aRole('reader.md'))), await settled(door.roles.read('acme', 'reader'))],
      says: [{ refused: 'Invalid' }, undefined],
    },
    {
      name: 'REFUSED: a rule of a resource the api does not serve is Invalid, and nothing is written',
      walk: async ({ door }) => {
        const broken = { rules: [{ resources: ['frobnicate'], resourceNames: [], verbs: ['get'] }] } as unknown as RoleSpec;
        return [await acted(door.roles.check(aRole('reader', 'acme', broken))), await settled(door.roles.read('acme', 'reader'))];
      },
      says: [{ refused: 'Invalid' }, undefined],
    },
    {
      name: "REFUSED: a person's check over a template record is Conflict, and the record stands",
      walk: async ({ door }) => {
        await settled(door.roles.write(aTemplateRole('reader')));
        const other: RoleSpec = { rules: [{ resources: ['cards'], resourceNames: [], verbs: ['get'] }] };
        return [await acted(door.roles.check(aRole('reader', 'acme', other))), await settled(door.roles.read('acme', 'reader'))];
      },
      says: [{ refused: 'Conflict' }, aTemplateRole('reader')],
    },
    {
      name: 'a good record is answered whole, and none is written',
      walk: async ({ door }) => [await settled(door.roles.check(aRole('reader'))), await settled(door.roles.read('acme', 'reader'))],
      says: [aRole('reader'), undefined],
    },
    {
      name: 'over a record written, the record stands',
      walk: async ({ door }) => {
        await settled(door.roles.write(aRole('reader')));
        const other: RoleSpec = { rules: [{ resources: ['cards'], resourceNames: [], verbs: ['get'] }] };
        await settled(door.roles.check(aRole('reader', 'acme', other)));
        return await settled(door.roles.read('acme', 'reader'));
      },
      says: aRole('reader'),
    },
  ],
  'clusterRoles.check': [
    {
      name: 'a store-wide role is answered whole, and none is written',
      walk: async ({ door }) => [
        await settled(door.clusterRoles.check(aRole('auditor', null))),
        await settled(door.clusterRoles.read(null, 'auditor')),
      ],
      says: [aRole('auditor', null), undefined],
    },
  ],
  'clusterBindings.check': [
    {
      name: 'REFUSED: a cluster binding to a Role is Invalid, and nothing is written',
      walk: async ({ door }) => {
        const broken = { roleRef: { kind: 'Role', name: 'x' }, subjects: [] } as never;
        return [
          await acted(door.clusterBindings.check({ namespace: null, name: 'b', since: 'then', spec: broken })),
          await settled(door.clusterBindings.read(null, 'b')),
        ];
      },
      says: [{ refused: 'Invalid' }, undefined],
    },
  ],
  'bindings.check': [
    {
      name: 'a good binding is answered, and no binding names its subject',
      walk: async ({ door }) => {
        const spec = { roleRef: { kind: 'Role', name: 'reader' }, subjects: [{ kind: 'User', name: 'dry-ops' }] } as const;
        const kept = await settled(door.bindings.check({ namespace: 'acme', name: 'b', since: 'then', spec }));
        return [kept.spec, await settled(door.bindings.read('acme', 'b')), await settled(door.subjects.naming('User', 'dry-ops'))];
      },
      says: [
        { roleRef: { kind: 'Role', name: 'reader' }, subjects: [{ kind: 'User', name: 'dry-ops' }] },
        undefined,
        { bindings: [], clusterBindings: [] },
      ],
    },
  ],
  'roles.remove': [
    { name: 'none there: false', walk: async ({ door }) => await settled(door.roles.remove('acme', 'reader')), says: false },
    {
      name: 'one there: true, and it is gone',
      walk: async ({ door }) => {
        await settled(door.roles.write(aRole('reader')));
        return [await settled(door.roles.remove('acme', 'reader')), await settled(door.roles.read('acme', 'reader'))];
      },
      says: [true, undefined],
    },
  ],
  'roles.kept by the template': [
    {
      name: 'REFUSED: a person writes over a template record, Conflict, and the record stands',
      walk: async ({ door }) => {
        await settled(door.roles.write(aTemplateRole('reader')));
        const other: RoleSpec = { rules: [{ resources: ['cards'], resourceNames: [], verbs: ['get'] }] };
        return [await acted(door.roles.write(aRole('reader', 'acme', other))), await settled(door.roles.read('acme', 'reader'))];
      },
      says: [{ refused: 'Conflict' }, aTemplateRole('reader')],
    },
    {
      name: 'REFUSED: a person removes a template record, Conflict, and the record stands',
      walk: async ({ door }) => {
        await settled(door.roles.write(aTemplateRole('reader')));
        return [await acted(door.roles.remove('acme', 'reader', 'user')), await settled(door.roles.read('acme', 'reader'))];
      },
      says: [{ refused: 'Conflict' }, aTemplateRole('reader')],
    },
    {
      name: 'the template writes over and removes its own record',
      walk: async ({ door }) => {
        await settled(door.roles.write(aTemplateRole('reader')));
        const other: RoleSpec = { rules: [{ resources: ['cards'], resourceNames: [], verbs: ['get'] }] };
        await settled(door.roles.write(aTemplateRole('reader', other)));
        const changed = (await settled(door.roles.read('acme', 'reader')))?.spec;
        return [changed, await settled(door.roles.remove('acme', 'reader', 'template')), await settled(door.roles.read('acme', 'reader'))];
      },
      says: [{ rules: [{ resources: ['cards'], resourceNames: [], verbs: ['get'] }] }, true, undefined],
    },
  ],
  'roles.every': [
    { name: 'none written lists none', walk: async ({ door }) => await settled(door.roles.every()), says: [] },
    {
      name: 'every record of every namespace, a template record too',
      walk: async ({ door }) => {
        await settled(door.roles.write(aRole('mine')));
        await settled(door.roles.write({ ...aTemplateRole('other'), namespace: 'elsewhere' }));
        return (await settled(door.roles.every())).map((r) => `${r.namespace}/${r.name}`).sort((a, b) => a.localeCompare(b));
      },
      says: ['acme/mine', 'elsewhere/other'],
    },
  ],
  'clusterRoles.every': [{ name: 'none written lists none', walk: async ({ door }) => await settled(door.clusterRoles.every()), says: [] }],
  'bindings.every': [
    { name: 'none written lists none', walk: async ({ door }) => await settled(door.bindings.every()), says: [] },
    {
      name: 'every binding of every namespace',
      walk: async ({ door }) => {
        const spec = { roleRef: { kind: 'Role', name: 'reader' }, subjects: [{ kind: 'User', name: 'operator' }] } as const;
        await settled(door.bindings.write({ namespace: 'acme', name: 'one', since: 'then', spec }));
        await settled(door.bindings.write({ namespace: 'elsewhere', name: 'two', since: 'then', spec }));
        return (await settled(door.bindings.every())).map((r) => `${r.namespace}/${r.name}`).sort((a, b) => a.localeCompare(b));
      },
      says: ['acme/one', 'elsewhere/two'],
    },
  ],
  'clusterBindings.every': [
    { name: 'none written lists none', walk: async ({ door }) => await settled(door.clusterBindings.every()), says: [] },
    {
      name: 'a store-wide binding is listed',
      walk: async ({ door }) => {
        const spec = { roleRef: { kind: 'ClusterRole', name: 'view' }, subjects: [{ kind: 'User', name: 'operator' }] } as const;
        await settled(door.clusterBindings.write({ namespace: null, name: 'mine', since: 'then', spec }));
        return (await settled(door.clusterBindings.every())).map((r) => r.name);
      },
      says: ['mine'],
    },
  ],
  'roles.templated': [
    { name: 'none written lists none', walk: async ({ door }) => await settled(door.roles.templated()), says: [] },
    {
      name: "the template's own records of every namespace, and no person's",
      walk: async ({ door }) => {
        await settled(door.roles.write(aRole('mine')));
        await settled(door.roles.write(aTemplateRole('kept')));
        await settled(door.roles.write({ ...aTemplateRole('other'), namespace: 'elsewhere' }));
        return (await settled(door.roles.templated())).map((r) => `${r.namespace}/${r.name}`).sort();
      },
      says: ['acme/kept', 'elsewhere/other'],
    },
  ],
  'clusterRoles.templated': [
    { name: 'none written lists none', walk: async ({ door }) => await settled(door.clusterRoles.templated()), says: [] },
  ],
  'bindings.templated': [{ name: 'none written lists none', walk: async ({ door }) => await settled(door.bindings.templated()), says: [] }],
  'clusterBindings.templated': [
    { name: 'none written lists none', walk: async ({ door }) => await settled(door.clusterBindings.templated()), says: [] },
    {
      name: 'a store-wide template record is listed with the factory it remembers',
      walk: async ({ door }) => {
        const spec = { roleRef: { kind: 'ClusterRole', name: 'view' }, subjects: [] } as const;
        await settled(door.clusterBindings.write({ namespace: null, name: 'mine', since: 'then', spec }));
        await settled(
          door.clusterBindings.write({ namespace: null, name: 'sdlc-readers', since: 'then', spec, origin: 'template', factory: 'sdlc' }),
        );
        return (await settled(door.clusterBindings.templated())).map((r) => [r.name, r.factory]);
      },
      says: [['sdlc-readers', 'sdlc']],
    },
  ],
  'clusterRoles.list': [
    { name: 'none written lists none', walk: async ({ door }) => await settled(door.clusterRoles.list(null)), says: [] },
  ],
  'clusterRoles.read': [
    {
      name: 'none where none is written',
      walk: async ({ door }) => await settled(door.clusterRoles.read(null, 'auditor')),
      says: undefined,
    },
  ],
  'clusterRoles.remove': [
    {
      name: 'one there: true, and it is gone',
      walk: async ({ door }) => {
        await settled(door.clusterRoles.write(aRole('auditor', null)));
        return [await settled(door.clusterRoles.remove(null, 'auditor')), await settled(door.clusterRoles.read(null, 'auditor'))];
      },
      says: [true, undefined],
    },
  ],
  'bindings.list': [{ name: 'none written lists none', walk: async ({ door }) => await settled(door.bindings.list('acme')), says: [] }],
  'bindings.read': [
    { name: 'none where none is written', walk: async ({ door }) => await settled(door.bindings.read('acme', 'b')), says: undefined },
  ],
  'bindings.remove': [
    { name: 'none there: false', walk: async ({ door }) => await settled(door.bindings.remove('acme', 'b')), says: false },
  ],
  'clusterBindings.list': [
    { name: 'none written lists none', walk: async ({ door }) => await settled(door.clusterBindings.list(null)), says: [] },
  ],
  'clusterBindings.read': [
    { name: 'none where none is written', walk: async ({ door }) => await settled(door.clusterBindings.read(null, 'b')), says: undefined },
  ],
  'clusterBindings.remove': [
    { name: 'none there: false', walk: async ({ door }) => await settled(door.clusterBindings.remove(null, 'b')), says: false },
  ],
  'clusterRoles.write': [
    {
      name: 'a store-wide role is written, read and listed with no namespace',
      walk: async ({ door }) => {
        await settled(door.clusterRoles.write(aRole('auditor', null)));
        return [await settled(door.clusterRoles.read(null, 'auditor')), (await settled(door.clusterRoles.list(null))).map((r) => r.name)];
      },
      says: [aRole('auditor', null), ['auditor']],
    },
  ],
  'bindings.write': [
    {
      name: 'a binding is written and read, and one whose role reference is no kind is Invalid',
      walk: async ({ door }) => {
        const spec = { roleRef: { kind: 'Role', name: 'reader' }, subjects: [{ kind: 'Agent', name: 'reviewer' }] } as const;
        await settled(door.bindings.write({ namespace: 'acme', name: 'b', since: 'then', spec }));
        const broken = { roleRef: { kind: 'User', name: 'x' }, subjects: [] } as never;
        return [
          (await settled(door.bindings.read('acme', 'b')))?.spec,
          await acted(door.bindings.write({ namespace: 'acme', name: 'c', since: 'then', spec: broken })),
        ];
      },
      says: [{ roleRef: { kind: 'Role', name: 'reader' }, subjects: [{ kind: 'Agent', name: 'reviewer' }] }, { refused: 'Invalid' }],
    },
  ],
  'clusterBindings.write': [
    {
      name: 'REFUSED: a cluster binding to a Role is Invalid',
      walk: async ({ door }) => {
        const broken = { roleRef: { kind: 'Role', name: 'x' }, subjects: [] } as never;
        return await acted(door.clusterBindings.write({ namespace: null, name: 'b', since: 'then', spec: broken }));
      },
      says: { refused: 'Invalid' },
    },
  ],
  'subjects.naming': [
    {
      name: 'none written names none',
      walk: async ({ door }) => await settled(door.subjects.naming('User', 'ops')),
      says: { bindings: [], clusterBindings: [] },
    },
    {
      name: 'the bindings that name the subject, a factory’s and the store’s, and no other',
      walk: async ({ door }) => {
        const roleRef = { kind: 'Role', name: 'reader' } as const;
        const viewRef = { kind: 'ClusterRole', name: 'view' } as const;
        await settled(
          door.bindings.write({
            namespace: 'acme',
            name: 'b',
            since: 'then',
            spec: {
              roleRef,
              subjects: [
                { kind: 'User', name: 'ops' },
                { kind: 'Agent', name: 'reviewer' },
              ],
            },
          }),
        );
        await settled(
          door.bindings.write({
            namespace: 'acme',
            name: 'c',
            since: 'then',
            spec: { roleRef, subjects: [{ kind: 'Agent', name: 'reviewer' }] },
          }),
        );
        await settled(
          door.clusterBindings.write({
            namespace: null,
            name: 'd',
            since: 'then',
            spec: { roleRef: viewRef, subjects: [{ kind: 'User', name: 'ops' }] },
          }),
        );
        const ops = await settled(door.subjects.naming('User', 'ops'));
        const anyone = await settled(door.subjects.naming('User', null));
        const agent = await settled(door.subjects.naming('Agent', 'reviewer'));
        return [
          [ops.bindings.map((r) => r.name), ops.clusterBindings.map((r) => r.name)],
          [anyone.bindings.map((r) => r.name), anyone.clusterBindings.map((r) => r.name)],
          [agent.bindings.map((r) => r.name), agent.clusterBindings.map((r) => r.name)],
          (await settled(door.subjects.naming('User', 'nobody'))).bindings.length,
        ];
      },
      says: [[['b'], ['d']], [['b'], ['d']], [['b', 'c'], []], 0],
    },
    {
      name: 'a binding rewritten with fewer subjects no longer names the one left out, and one removed names none',
      walk: async ({ door }) => {
        const roleRef = { kind: 'Role', name: 'reader' } as const;
        const two = {
          roleRef,
          subjects: [
            { kind: 'User', name: 'ops' },
            { kind: 'User', name: 'dev' },
          ],
        } as const;
        await settled(door.bindings.write({ namespace: 'acme', name: 'b', since: 'then', spec: two }));
        const before = (await settled(door.subjects.naming('User', 'dev'))).bindings.length;
        await settled(
          door.bindings.write({
            namespace: 'acme',
            name: 'b',
            since: 'then',
            spec: { roleRef, subjects: [{ kind: 'User', name: 'ops' }] },
          }),
        );
        const rewritten = [
          (await settled(door.subjects.naming('User', 'dev'))).bindings.length,
          (await settled(door.subjects.naming('User', 'ops'))).bindings.length,
        ];
        await settled(door.bindings.remove('acme', 'b'));
        return [before, rewritten, (await settled(door.subjects.naming('User', 'ops'))).bindings.length];
      },
      says: [1, [0, 1], 0],
    },
  ],
};
