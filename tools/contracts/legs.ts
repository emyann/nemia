/**
 * The legs CI's `contracts` job proves the repository's contracts in, one runner each, side by side: `observe` and
 * `approval-refusal` each prove the file of one contract that once took minutes alone, the orchestrator's other files are spread over
 * `orchestrator-1` to `orchestrator-5`, and `rest` proves every other file a contract may be in.
 * A leg is a set of files, each proved whole by tsverify's CLI as it proves a folder's (`tsverify <file>... --cache`): `legOf` a file
 * is its one leg, so each contract is proved by exactly one leg, and one added later falls in a leg without a word here. A leg never
 * names one contract (`tsverify <file> <export>`): that form asks too which ends the result reaches, and took `observe`'s leg past
 * its 30 minutes on CI (run 41991408687).
 *
 * Measured on CI (run 41961131487, every verdict cold): `observe` 667.8 s, `approvalRefusal` 878.2 s, and every other contract
 * seconds. On tsverify 0.9.0, which finds a pure function's examples by running it, the `npm run contracts` step of each leg took, cold
 * (run 42137684319): `rest` 228 s, `observe` 73 s, `approval-refusal` 56 s. Grown to 257 files, `rest` then ran past
 * its 30 minutes on main (job 145073171906): the orchestrator's files took 1473 s of it, the other packages' about 250 s. So the
 * orchestrator's files are spread over legs of their own, each file by a hash of its path: a file keeps its leg, and its cached
 * verdict, when another is added, and a leg grows by about a fifth of what the orchestrator adds. Should one leg near its limit
 * again, raise `ORCHESTRATOR_LEGS`'s count, and the matrix and `tools/guards/due.ts` with it.
 *
 * Each leg is proved by tsverify's own CLI, the command a person types to prove one file (`npx tsverify <file>`), so a leg's verdict is
 * the one they read. Since tsverify 0.9 each contract gets a solver of its own, and the same code gets the same verdict on every run
 * (its `docs/verdicts.md`).
 *
 * Pure but for `contractFilesUnder`, which reads the files of a folder: `prove.ts` runs a leg's commands.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { API, ScriptKind } from 'tsrs/sync';
import {
  isCallExpression,
  isExportDeclaration,
  isExternalModuleReference,
  isIdentifier,
  isImportDeclaration,
  isImportEqualsDeclaration,
  isImportTypeNode,
  isLiteralTypeNode,
  isStringLiteralLikeNode,
  SyntaxKind,
} from 'tsrs/ast';
import type { Node } from 'tsrs/ast';

/** What `npm run contracts` proves, from the repository's root: each package's and app's code that a contract is written on. */
export const ROOTS = [
  'packages/agent-runtime/src',
  'packages/agent-orchestrator/src',
  'packages/agent-orchestrator/place',
  'packages/agent-orchestrator/workflows/stats-review/groom.ts',
  'packages/agent-orchestrator/workflows/stats-review/skill-cards.ts',
  'packages/objects/src',
  'apps/api/src/guard.ts',
  'apps/api/src/mcp',
  'apps/api/src/server/renewal.ts',
  'apps/cli/src',
  'apps/web/src/lib/api/read.ts',
  'apps/web/src/lib/askNemia.ts',
  'apps/web/src/lib/atWork.ts',
  'apps/web/src/lib/statsSteps.ts',
  'apps/web/src/lib/brought.ts',
  'apps/web/src/lib/chart.ts',
  'apps/web/src/lib/factoryStep.ts',
  'apps/web/src/lib/feedMove.ts',
  'apps/web/src/lib/fileForms.ts',
  'apps/web/src/lib/api/mounted.ts',
  'apps/web/src/lib/fieldWidget.ts',
  'apps/web/src/lib/frameFold.ts',
  'apps/web/src/lib/lifecyclePath.ts',
  'apps/web/src/lib/nowChip.ts',
  'apps/web/src/lib/ownRows.ts',
  'apps/web/src/lib/proposals.ts',
  'apps/web/src/lib/question-draft',
  'apps/web/src/lib/template-inspector',
  'apps/web/src/lib/runResult.ts',
  'apps/web/src/lib/roles.ts',
  'apps/web/src/lib/runSays.ts',
  'apps/web/src/lib/waitLine.ts',
  'apps/web/src/lib/agents.ts',
  'apps/web/src/lib/searchBar.ts',
  'apps/web/src/lib/serverAdd.ts',
  'apps/web/src/lib/setup.ts',
  'apps/web/src/lib/skills.ts',
  'apps/web/src/lib/stats.ts',
  'apps/web/src/lib/statsAgents.ts',
  'apps/web/src/lib/statsChecks.ts',
  'apps/web/src/lib/skillLoad.ts',
  'apps/web/src/lib/sidebar.ts',
  'apps/web/src/lib/startInputs.ts',
  'apps/web/src/lib/factoryMark.ts',
  'apps/web/src/lib/stepMark.ts',
  'apps/web/src/lib/tryAddress.ts',
  'apps/web/src/lib/upgrade.ts',
  'apps/web/src/lib/viewers.ts',
  'apps/web/src/lib/waitAction.ts',
  'apps/web/src/lib/workflowFiles.ts',
  'apps/web/src/lib/signsOff.ts',
  'apps/web/src/lib/welcome.ts',
  'apps/web/test/e2e/stories/touched.ts',
  'apps/web/test/e2e/pages.ts',
  'apps/web/.storybook/approved.ts',
  'apps/web/.storybook/filled.ts',
  'apps/web/.storybook/network.ts',
  'apps/web/.storybook/workers.ts',
  'apps/web/test/baseline.ts',
  'apps/web/test/stories.ts',
  'packages/templates/released.ts',
  'packages/templates/sdlc/carried/ci-log.ts',
  'packages/templates/sdlc/carried/pace.ts',
  'tools/design-system/src',
];

/** The legs that each prove the file of one contract. */
type AloneLeg = 'observe' | 'approval-refusal';

/** The legs the orchestrator's files are spread over, by `shardOf`, but the file a leg of `ALONE` proves. */
export const ORCHESTRATOR_LEGS = ['orchestrator-1', 'orchestrator-2', 'orchestrator-3', 'orchestrator-4', 'orchestrator-5'] as const;

/** Where the files `ORCHESTRATOR_LEGS` prove lie, from the repository's root. */
export const ORCHESTRATOR = 'packages/agent-orchestrator/';

/** A leg of the `contracts` job: one runner, its own verdict cache. */
export type Leg = AloneLeg | (typeof ORCHESTRATOR_LEGS)[number] | 'rest';

/** Every leg, in the order `npm run contracts` with no leg named proves them. */
export const LEGS: readonly Leg[] = ['rest', ...ORCHESTRATOR_LEGS, 'observe', 'approval-refusal'];

/** A file proved in a leg of its own, from the repository's root, and the contract it is there for. */
export interface Alone {
  readonly file: string;
  readonly contract: string;
}

/**
 * The files proved in a leg of their own, each by the leg that bears its contract's name. The file's other contracts come along,
 * seconds each: `decide` and `lifecycleOf` with `observe`; `holdsOpen`, proved beside `approvalRefusal` until it moved to a file of its own
 * (`src/gate/holds-open/holds-open.ts`), is proved in `rest`.
 */
export const ALONE: Readonly<Record<AloneLeg, Alone>> = {
  observe: { file: 'packages/agent-runtime/src/core/domain.ts', contract: 'observe' },
  'approval-refusal': { file: 'packages/agent-orchestrator/src/gate/gate.ts', contract: 'approvalRefusal' },
};

/**
 * The orchestrator's leg of the file at `file`, from the repository's root: the first four bytes of its path's SHA-256, modulo the
 * count of `ORCHESTRATOR_LEGS`, the same on every machine and run.
 */
export const shardOf = (file: string) =>
  ORCHESTRATOR_LEGS[createHash('sha256').update(file).digest().readUInt32BE(0) % ORCHESTRATOR_LEGS.length] ?? ORCHESTRATOR_LEGS[0];

/** The one leg that proves the file at `file`, from the repository's root. */
export const legOf = (file: string) =>
  (Object.entries(ALONE) as [AloneLeg, Alone][]).find(([, alone]) => alone.file === file)?.[0] ??
  (file.startsWith(ORCHESTRATOR) ? shardOf(file) : ('rest' satisfies Leg));

/** Whether `word` names a leg. */
export const isLeg = (word: string): word is Leg => (LEGS as readonly string[]).includes(word);

/**
 * The `tsverify` commands that prove `leg`, each its arguments, given `files`, every file a contract may be in, from the root: one per
 * root, naming each of its files the leg proves, sorted, as `tsverify <root> --cache` read them before there were legs. Throws when a
 * file `ALONE` names is not among `files` — moved, its leg would prove nothing and its time would land in `rest` again — whichever leg
 * is asked, so every leg refuses it alike.
 */
export const commandsOf = (files: readonly string[], leg: Leg) => {
  const lost = Object.entries(ALONE).filter(([, alone]) => !files.includes(alone.file));
  if (lost.length > 0)
    throw new Error(
      lost.map(([name, a]) => `the ${name} leg proves ${a.file}, which holds no contract`).join('; ') +
        ': point ALONE in tools/contracts/legs.ts at the file its contract is in now, or take its leg out of ALONE and of the contracts job in .github/workflows/ci.yml',
    );
  const ours = files.filter((f) => legOf(f) === leg);
  const under = (root: string, file: string) => file === root || file.startsWith(`${root}/`);
  return [...ROOTS.map((root) => ours.filter((f) => under(root, f))), ours.filter((f) => !ROOTS.some((root) => under(root, f)))]
    .filter((group) => group.length > 0)
    .map((group) => [...[...group].sort(), '--cache']);
};

/** An import of tsverify or one of its entries, as tsverify's own CLI reads it. */
const IMPORTS_TSVERIFY = /["']@emyann\/tsverify(?:\/[^"'\n]*)?["']/;

/** Every TypeScript file under `dir`, outside `node_modules` and dot folders, declaration files left out. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
const typeScriptUnder = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' || e.name.startsWith('.') ? [] : typeScriptUnder(p);
    return e.isFile() && /\.tsx?$/.test(e.name) && !e.name.endsWith('.d.ts') ? [p] : [];
  });

/**
 * The process's one tsrs child, started the first time a file's imports are read: this tool is no test, so it does not take the test
 * kit's.
 */
let api: API | undefined;

/**
 * The relative modules `file`, a TypeScript file, names, as its parsed tree gives them: an `import` or `export ... from`, an `import x =
 * require('...')`, an `import('...')` or `require('...')` call, and an `import('...')` type, each with a string for its module.
 * @param file The file's absolute path, whose ending says whether it is read as TSX.
 */
const relativeImports = (file: string) => {
  const lease = (api ??= new API()).createSourceFile(file, fs.readFileSync(file, 'utf8'), {
    scriptKind: file.endsWith('x') ? ScriptKind.TSX : ScriptKind.TS,
  });
  const { sourceFile } = lease;
  lease.dispose();
  const found: string[] = [];
  const take = (node: Node | undefined) => {
    if (node !== undefined && isStringLiteralLikeNode(node) && node.text.startsWith('.')) found.push(node.text);
  };
  const visit = (node: Node) => {
    if (isImportDeclaration(node) || isExportDeclaration(node)) take(node.moduleSpecifier);
    else if (isImportEqualsDeclaration(node) && isExternalModuleReference(node.moduleReference)) take(node.moduleReference.expression);
    else if (
      isCallExpression(node) &&
      (node.expression.kind === SyntaxKind.ImportKeyword || (isIdentifier(node.expression) && node.expression.text === 'require'))
    )
      take(node.arguments[0]);
    else if (isImportTypeNode(node) && isLiteralTypeNode(node.argument)) take(node.argument.literal);
    node.forEachChild(visit);
  };
  visit(sourceFile);
  return found satisfies string[];
};

/** The file a relative import names, as TypeScript finds it. */
const imported = (from: string, specifier: string) => {
  const base = path.resolve(path.dirname(from), specifier);
  const tried = [
    base,
    base.replace(/\.(c|m)?js$/, '.$1ts'),
    base.replace(/\.jsx$/, '.tsx'),
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, 'index.ts'),
  ];
  return tried.find((f) => /\.tsx?$/.test(f) && fs.existsSync(f) && fs.statSync(f).isFile());
};

/**
 * Every file under `root` (a folder, or a file taken as it is) that may hold a contract, by the rule tsverify's CLI applies to a
 * folder it is given (`contractFilesUnder` in its `cli.js`, 0.7.0): a TypeScript file that imports tsverify, or that imports, by a
 * relative path, a file that does. Absolute paths, sorted.
 */
export const contractFilesUnder = (root: string) => {
  const at = path.resolve(root);
  if (!fs.statSync(at).isDirectory()) return [at] satisfies string[];
  const known = new Map<string, boolean>();
  const importsTsverify = (f: string) => {
    let yes = known.get(f);
    if (yes === undefined) {
      yes = IMPORTS_TSVERIFY.test(fs.readFileSync(f, 'utf8'));
      known.set(f, yes);
    }
    return yes;
  };
  return typeScriptUnder(at)
    .filter(
      (f) =>
        importsTsverify(f) ||
        relativeImports(f).some((specifier) => {
          const target = imported(f, specifier);
          return target !== undefined && importsTsverify(target);
        }),
    )
    .sort() satisfies string[];
};
