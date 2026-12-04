import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { folderTrust, trustFolder, trustedFolder, untrustFolder } from './trust.ts';
import { claudeTrust, claudeUntrust } from './claude/trust.ts';
import { claudeFolderPrepared } from './claude/folder.ts';
import { scratch } from 'test-kit/scratch';

/** A `.claude.json` in a scratch folder holding `projects`, and its path. */
const configWith = (projects: unknown) => {
  const file = path.join(scratch('ae-trust-'), '.claude.json');
  fs.writeFileSync(file, JSON.stringify({ projects }));
  return file;
};

/** `body` run with `CLAUDE_CONFIG_DIR` set to `dir`, and the variable put back as it was. */
const inConfigDir = <T>(dir: string, body: () => T) => {
  const before = process.env.CLAUDE_CONFIG_DIR;
  process.env.CLAUDE_CONFIG_DIR = dir;
  try {
    return body();
  } finally {
    if (before === undefined) delete process.env.CLAUDE_CONFIG_DIR;
    else process.env.CLAUDE_CONFIG_DIR = before;
  }
};

/** The file of the trustedFolder rows: one folder trusted, one refused. */
const TRUSTED = () => configWith({ '/srv/home': { hasTrustDialogAccepted: true }, '/srv/home/no': { hasTrustDialogAccepted: false } });

describe('trustedFolder: a folder is trusted only by its own entry with the prompt accepted, in the file its harness reads', () => {
  const rows: { name: string; check: () => void }[] = [
    { name: 'its own entry, the prompt accepted', check: () => assert.equal(trustedFolder('claude', '/srv/home', TRUSTED()), true) },
    { name: 'a path that comes back to it', check: () => assert.equal(trustedFolder('claude', '/srv/home/x/..', TRUSTED()), true) },
    { name: 'never by a parent', check: () => assert.equal(trustedFolder('claude', '/srv/home/nemia', TRUSTED()), false) },
    { name: 'never by a refusal', check: () => assert.equal(trustedFolder('claude', '/srv/home/no', TRUSTED()), false) },
    {
      name: 'never by a file that is not there',
      check: () => assert.equal(trustedFolder('claude', '/srv/home', path.join(path.dirname(TRUSTED()), 'none.json')), false),
    },
    {
      name: 'never by a file that does not read',
      check: () => {
        const bad = TRUSTED();
        fs.writeFileSync(bad, '{');
        assert.equal(trustedFolder('claude', '/srv/home', bad), false);
      },
    },
    {
      name: 'the file read is in CLAUDE_CONFIG_DIR when it is set',
      check: () => {
        const file = configWith({ '/srv/home': { hasTrustDialogAccepted: true } });
        assert.equal(
          inConfigDir(path.dirname(file), () => trustedFolder('claude', '/srv/home')),
          true,
        );
      },
    },
    {
      name: 'a harness that keeps no trust answers undefined',
      check: () => assert.equal(trustedFolder('codex', '/srv/home', TRUSTED()), undefined),
    },
  ];
  for (const row of rows) test(row.name, row.check);
});

/** What `file` holds, parsed. */
const held = (file: string) => JSON.parse(fs.readFileSync(file, 'utf8'));

/** The names beside `file`, itself included. */
const beside = (file: string) => fs.readdirSync(path.dirname(file)).sort();

test('a folder nobody trusted is given the one key under its own path, and under its repository where one is named', () => {
  const file = configWith({});
  const given = trustFolder('claude', '/srv/plain/x/..', file);
  assert.equal(held(file).projects['/srv/plain'].hasTrustDialogAccepted, true);
  assert.deepEqual([given?.wrote, given?.trusted, given?.refused, given?.folder], [true, true, null, '/srv/plain']);
  assert.equal(given?.harness, 'Claude Code');
  assert.match(given?.back ?? '', /projects\["\/srv\/plain"\]\.hasTrustDialogAccepted to false in /);
  assert.ok(given?.back.endsWith(file));
  assert.match(given?.grants ?? '', /\/srv\/plain\/\.claude\/settings\.json/);

  const inside = trustFolder('claude', '/srv/repo/.worktrees/one', file, '/srv/repo');
  assert.equal(inside?.folder, '/srv/repo');
  assert.equal(held(file).projects['/srv/repo'].hasTrustDialogAccepted, true);
  assert.equal(held(file).projects['/srv/repo/.worktrees/one'], undefined);
  assert.equal(trustedFolder('claude', '/srv/repo/.worktrees/one', file, '/srv/repo'), true);
  assert.equal(trustedFolder('claude', '/srv/repo/.worktrees/one', file), false);
  assert.deepEqual(beside(file), ['.claude.json']);
});

test("only the one key changes: other projects, the entry's other keys and the top-level keys read back equal", () => {
  const file = path.join(scratch('ae-trust-'), '.claude.json');
  const before = {
    numStartups: 12,
    oauthAccount: { emailAddress: 'a@b.c' },
    projects: {
      '/srv/other': { hasTrustDialogAccepted: true, allowedTools: ['Bash(ls)'] },
      '/srv/mine': { hasTrustDialogAccepted: false, lastCost: 1.5, history: [{ display: 'hi' }] },
    },
    tipsHistory: { a: 1 },
  };
  fs.writeFileSync(file, `${JSON.stringify(before, null, 2)}\n`, { mode: 0o600 });
  assert.equal(trustFolder('claude', '/srv/mine', file)?.wrote, true);
  const after = held(file);
  assert.equal(after.projects['/srv/mine'].hasTrustDialogAccepted, true);
  after.projects['/srv/mine'].hasTrustDialogAccepted = false;
  assert.deepEqual(after, before);
  assert.ok(fs.readFileSync(file, 'utf8').endsWith('}\n'));
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.deepEqual(beside(file), ['.claude.json']);
});

describe('trustFolder: what a folder is given, what a file that cannot take the key is left as, and what is never given', () => {
  const rows: { name: string; check: () => void }[] = [
    {
      name: 'a folder already trusted leaves the file byte for byte, and nothing beside it',
      check: () => {
        const file = configWith({ '/srv/home': { hasTrustDialogAccepted: true, x: 1 } });
        const bytes = fs.readFileSync(file);
        const given = trustFolder('claude', '/srv/home', file);
        assert.deepEqual([given?.wrote, given?.trusted, given?.refused], [false, true, null]);
        assert.ok(fs.readFileSync(file).equals(bytes));
        assert.deepEqual(beside(file), ['.claude.json']);
      },
    },
    ...['{', '[]', '{"projects":[]}', '{"projects":{"/srv/mine":"yes"}}'].map((text) => ({
      name: `REFUSED: a file that does not read is left byte for byte: ${text}`,
      check: () => {
        const file = configWith({});
        fs.writeFileSync(file, text);
        const given = trustFolder('claude', '/srv/mine', file);
        assert.deepEqual([given?.wrote, given?.trusted], [false, false]);
        assert.match(given?.refused ?? '', /was left as it is/);
        assert.match(given?.refused ?? '', /run Claude Code in \/srv\/mine once/);
        assert.equal(fs.readFileSync(file, 'utf8'), text);
        assert.deepEqual(beside(file), ['.claude.json']);
      },
    })),
    {
      name: 'a file that is not there is made holding the key alone',
      check: () => {
        const none = path.join(scratch('ae-trust-'), 'deeper', '.claude.json');
        assert.equal(trustFolder('claude', '/srv/mine', none)?.wrote, true);
        assert.deepEqual(held(none), { projects: { '/srv/mine': { hasTrustDialogAccepted: true } } });
      },
    },
    {
      name: 'the home directory is never given a trust, and the answer says why',
      check: () => {
        const file = path.join(scratch('ae-trust-'), '.claude.json');
        const home = trustFolder('claude', os.homedir(), file);
        assert.deepEqual([home?.wrote, home?.trusted], [false, false]);
        assert.match(home?.never ?? '', /home directory/);
        assert.match(home?.never ?? '', /name a folder inside/);
        assert.equal(home?.refused, home?.never);
        assert.equal(folderTrust('claude', '/srv/mine', file)?.never, null);
        assert.equal(fs.existsSync(file), false);
      },
    },
    {
      name: 'a harness that keeps no trust is given nothing',
      check: () => {
        const file = path.join(scratch('ae-trust-'), '.claude.json');
        assert.equal(trustFolder('codex', '/srv/mine', file), undefined);
        assert.equal(folderTrust('codex', '/srv/mine', file), undefined);
        assert.equal(fs.existsSync(file), false);
      },
    },
    {
      name: 'with no file named, the one written is in CLAUDE_CONFIG_DIR',
      check: () => {
        const dir = scratch('ae-trust-');
        inConfigDir(dir, () => {
          assert.equal(trustFolder('claude', '/srv/mine')?.file, path.join(dir, '.claude.json'));
          assert.equal(trustedFolder('claude', '/srv/mine'), true);
        });
        assert.equal(held(path.join(dir, '.claude.json')).projects['/srv/mine'].hasTrustDialogAccepted, true);
      },
    },
  ];
  for (const row of rows) test(row.name, row.check);
});

test('a write that lands between the read and the replace is not lost', () => {
  const file = configWith({ '/srv/a': { hasTrustDialogAccepted: true } });
  let reads = 0;
  const read = (at: string) => {
    const bytes = fs.readFileSync(at);
    reads += 1;
    if (reads === 1) fs.writeFileSync(at, JSON.stringify({ projects: { ...held(at).projects, '/srv/session': { lastCost: 2 } } }));
    return bytes;
  };
  assert.deepEqual(claudeTrust('/srv/mine', file, read), { wrote: true, refused: null });
  assert.deepEqual(held(file).projects, {
    '/srv/a': { hasTrustDialogAccepted: true },
    '/srv/session': { lastCost: 2 },
    '/srv/mine': { hasTrustDialogAccepted: true },
  });
  assert.deepEqual(beside(file), ['.claude.json']);
});

test('REFUSED: a file that changes under every write is left as its other writer last wrote it, and the answer says what to do', () => {
  const file = configWith({});
  let reads = 0;
  const read = (at: string) => {
    const bytes = fs.readFileSync(at);
    reads += 1;
    fs.writeFileSync(at, JSON.stringify({ projects: {}, n: reads }));
    return bytes;
  };
  const answer = claudeTrust('/srv/mine', file, read);
  assert.equal(answer.wrote, false);
  assert.match(answer.refused ?? '', /changed under each of 5 writes/);
  assert.match(answer.refused ?? '', /run Claude Code in \/srv\/mine once/);
  assert.deepEqual(held(file), { projects: {}, n: reads });
  assert.deepEqual(beside(file), ['.claude.json']);
});

test('a link to the file is followed, never replaced', () => {
  const file = configWith({});
  const link = path.join(scratch('ae-trust-'), '.claude.json');
  fs.symlinkSync(file, link);
  assert.equal(trustFolder('claude', '/srv/mine', link)?.wrote, true);
  assert.ok(fs.lstatSync(link).isSymbolicLink());
  assert.equal(held(file).projects['/srv/mine'].hasTrustDialogAccepted, true);
});

describe('untrustFolder: the records of a folder and of every folder inside it are taken back, and no other', () => {
  const HOME = '/srv/store/runs/r-1/home';
  const BESIDE = {
    '/srv/store/runs/r-10/home/abc': { hasTrustDialogAccepted: true },
    '/srv/store/runs/r-1/homes': { hasTrustDialogAccepted: true },
    '/srv/store/runs/r-1': { hasTrustDialogAccepted: true },
  };
  const rows: { name: string; check: () => void }[] = [
    {
      name: "the folder's record and an inner folder's are removed, every other key of the file kept",
      check: () => {
        const file = configWith({ [HOME]: { hasTrustDialogAccepted: true }, [`${HOME}/abc`]: { lastCost: 1 }, ...BESIDE });
        const before = held(file);
        const taken = untrustFolder('claude', `${HOME}/x/..`, file);
        assert.deepEqual([[...(taken?.took ?? [])].sort(), taken?.refused], [[HOME, `${HOME}/abc`], null]);
        assert.deepEqual(held(file), { ...before, projects: BESIDE });
        assert.deepEqual(beside(file), ['.claude.json']);
      },
    },
    {
      name: 'a file with no record under the folder is left byte for byte',
      check: () => {
        const file = configWith(BESIDE);
        const bytes = fs.readFileSync(file);
        const taken = untrustFolder('claude', HOME, file);
        assert.deepEqual([taken?.took, taken?.refused, taken?.file], [[], null, file]);
        assert.ok(fs.readFileSync(file).equals(bytes));
      },
    },
    {
      name: 'a file that is not there is left not there',
      check: () => {
        const none = path.join(scratch('ae-trust-'), '.claude.json');
        const taken = untrustFolder('claude', HOME, none);
        assert.deepEqual([taken?.took, taken?.refused, taken?.file], [[], null, none]);
        assert.equal(fs.existsSync(none), false);
      },
    },
    ...['{', '[]', '{"projects":[]}'].map((text) => ({
      name: `REFUSED: a file that does not read is left byte for byte: ${text}`,
      check: () => {
        const file = configWith({});
        fs.writeFileSync(file, text);
        const taken = untrustFolder('claude', HOME, file);
        assert.deepEqual(taken?.took, []);
        assert.ok((taken?.refused ?? '').includes(file));
        assert.equal(fs.readFileSync(file, 'utf8'), text);
      },
    })),
    {
      name: 'REFUSED: the home directory, and a folder holding it, are never taken back, and nothing is written',
      check: () => {
        for (const dir of [os.homedir(), path.dirname(os.homedir())]) {
          const file = configWith({ [path.join(os.homedir(), 'x')]: { hasTrustDialogAccepted: true } });
          const bytes = fs.readFileSync(file);
          const taken = untrustFolder('claude', dir, file);
          assert.deepEqual(taken?.took, []);
          assert.notEqual(taken?.refused, null);
          assert.ok(fs.readFileSync(file).equals(bytes));
        }
      },
    },
    {
      name: 'a harness that keeps no trust is asked nothing',
      check: () => {
        const file = configWith({ [HOME]: { hasTrustDialogAccepted: true } });
        assert.equal(untrustFolder('codex', HOME, file), undefined);
        assert.equal(held(file).projects[HOME].hasTrustDialogAccepted, true);
      },
    },
    {
      name: 'a link to the file is followed, never replaced',
      check: () => {
        const file = configWith({ [HOME]: { hasTrustDialogAccepted: true } });
        const link = path.join(scratch('ae-trust-'), '.claude.json');
        fs.symlinkSync(file, link);
        assert.deepEqual(untrustFolder('claude', HOME, link)?.took, [HOME]);
        assert.ok(fs.lstatSync(link).isSymbolicLink());
        assert.deepEqual(held(file).projects, {});
      },
    },
  ];
  for (const row of rows) test(row.name, row.check);
});

test('a write that lands between the read and the removal is not lost', () => {
  const file = configWith({ '/srv/home/r': { hasTrustDialogAccepted: true } });
  let reads = 0;
  const read = (at: string) => {
    const bytes = fs.readFileSync(at);
    reads += 1;
    if (reads === 1) fs.writeFileSync(at, JSON.stringify({ projects: { ...held(at).projects, '/srv/session': { lastCost: 2 } } }));
    return bytes;
  };
  assert.deepEqual(claudeUntrust('/srv/home', file, read), { took: ['/srv/home/r'], refused: null });
  assert.deepEqual(held(file).projects, { '/srv/session': { lastCost: 2 } });
  assert.deepEqual(beside(file), ['.claude.json']);
});

describe("a harness folder: the trust of a factory's sessions is kept in the folder's own `.claude.json`", () => {
  test("trustFolder writes the record into the folder and leaves the engine's own file as it was; trustedFolder and untrustFolder read and take it back there", () => {
    const engine = scratch('ae-trust-engine-');
    const folder = scratch('ae-trust-folder-');
    const dir = scratch('ae-trust-dir-');
    const own = path.join(engine, '.claude.json');
    fs.writeFileSync(own, JSON.stringify({ projects: {} }));
    inConfigDir(engine, () => {
      assert.equal(trustedFolder('claude', dir, undefined, undefined, folder), false);
      const given = trustFolder('claude', dir, undefined, undefined, folder);
      assert.equal(given?.wrote, true);
      assert.equal(given?.file, path.join(folder, '.claude.json'));
      assert.equal(trustedFolder('claude', dir, undefined, undefined, folder), true);
      assert.equal(trustedFolder('claude', dir), false, "the engine's own file does not hold it");
      assert.deepEqual(JSON.parse(fs.readFileSync(own, 'utf8')), { projects: {} });
      assert.deepEqual(untrustFolder('claude', dir, undefined, folder)?.took, [path.resolve(dir)]);
      assert.equal(trustedFolder('claude', dir, undefined, undefined, folder), false);
    });
  });
  test("a folder's first file starts with the folders the engine's own file trusts, so the trust a factory had survives its folder", () => {
    const engine = scratch('ae-trust-engine-');
    const folder = scratch('ae-trust-folder-');
    fs.writeFileSync(
      path.join(engine, '.claude.json'),
      JSON.stringify({
        oauthAccount: { secret: 1 },
        projects: { '/srv/a': { hasTrustDialogAccepted: true }, '/srv/b': { hasTrustDialogAccepted: false } },
      }),
    );
    inConfigDir(engine, () => {
      assert.equal(trustFolder('claude', '/srv/new', undefined, undefined, folder)?.wrote, true);
      const made = JSON.parse(fs.readFileSync(path.join(folder, '.claude.json'), 'utf8'));
      assert.deepEqual(Object.keys(made), ['projects'], "only the trust is carried over, nothing else of the engine's file");
      assert.deepEqual(Object.keys(made.projects).sort(), ['/srv/a', '/srv/new']);
    });
  });
});

describe("the pass before a factory's session: the factory's folder keeps the trust the machine gives a place, and never more", () => {
  const CLONE = '/srv/clones/repo';
  const engineTrusting = (projects: unknown) => {
    const engine = scratch('ae-trust-engine-');
    fs.writeFileSync(path.join(engine, '.claude.json'), JSON.stringify({ projects }));
    return engine;
  };
  const folderHolding = (projects: unknown) => {
    const folder = scratch('ae-trust-folder-');
    fs.writeFileSync(path.join(folder, '.claude.json'), `${JSON.stringify({ userID: 'u', projects }, null, 2)}\n`);
    return folder;
  };
  const rows = [
    {
      name: 'a place the machine trusts, absent from a factory folder made before, reads trusted and is written there by the pass',
      check: () => {
        const engine = engineTrusting({ [CLONE]: { hasTrustDialogAccepted: true, allowedTools: ['Bash(ls)'] } });
        const folder = folderHolding({ '/srv/engine': { hasTrustDialogAccepted: true }, [`${CLONE}/sub`]: { lastCost: 1 } });
        inConfigDir(engine, () => {
          assert.equal(trustedFolder('claude', CLONE, undefined, undefined, folder), true, 'the read agrees with the pass to come');
          claudeFolderPrepared(folder, []);
          const after = held(path.join(folder, '.claude.json'));
          assert.equal(after.userID, 'u');
          assert.deepEqual(after.projects, {
            '/srv/engine': { hasTrustDialogAccepted: true },
            [`${CLONE}/sub`]: { lastCost: 1 },
            [CLONE]: { hasTrustDialogAccepted: true },
          });
          assert.equal(trustedFolder('claude', `${CLONE}/.worktrees/one`, undefined, CLONE, folder), true);
        });
      },
    },
    {
      name: 'an entry that says nothing of the trust is given it, its other keys kept',
      check: () => {
        const engine = engineTrusting({ [CLONE]: { hasTrustDialogAccepted: true } });
        const folder = folderHolding({ [CLONE]: { lastCost: 2 } });
        inConfigDir(engine, () => claudeFolderPrepared(folder, []));
        assert.deepEqual(held(path.join(folder, '.claude.json')).projects[CLONE], { lastCost: 2, hasTrustDialogAccepted: true });
      },
    },
    {
      name: 'a fresh factory folder reads the place trusted after the pass',
      check: () => {
        const engine = engineTrusting({ [CLONE]: { hasTrustDialogAccepted: true } });
        const folder = scratch('ae-trust-folder-');
        inConfigDir(engine, () => {
          claudeFolderPrepared(folder, []);
          assert.equal(held(path.join(folder, '.claude.json')).projects[CLONE].hasTrustDialogAccepted, true);
          assert.equal(trustedFolder('claude', CLONE, undefined, undefined, folder), true);
        });
      },
    },
    {
      name: 'a place the machine does not trust stays untrusted, and the file is left as it was',
      check: () => {
        const engine = engineTrusting({ [CLONE]: { hasTrustDialogAccepted: false }, '/srv/engine': { hasTrustDialogAccepted: true } });
        const folder = folderHolding({ '/srv/engine': { hasTrustDialogAccepted: true } });
        const before = fs.readFileSync(path.join(folder, '.claude.json'), 'utf8');
        inConfigDir(engine, () => {
          claudeFolderPrepared(folder, []);
          assert.equal(trustedFolder('claude', CLONE, undefined, undefined, folder), false);
        });
        assert.equal(fs.readFileSync(path.join(folder, '.claude.json'), 'utf8'), before);
      },
    },
    {
      name: "a place the factory's folder says false of keeps it, though the machine trusts it",
      check: () => {
        const engine = engineTrusting({ [CLONE]: { hasTrustDialogAccepted: true } });
        const folder = folderHolding({ [CLONE]: { hasTrustDialogAccepted: false } });
        const before = fs.readFileSync(path.join(folder, '.claude.json'), 'utf8');
        inConfigDir(engine, () => {
          claudeFolderPrepared(folder, []);
          assert.equal(trustedFolder('claude', CLONE, undefined, undefined, folder), false);
        });
        assert.equal(fs.readFileSync(path.join(folder, '.claude.json'), 'utf8'), before);
      },
    },
    {
      name: 'a factory file that does not read is left as it is, and reads nothing trusted',
      check: () => {
        const engine = engineTrusting({ [CLONE]: { hasTrustDialogAccepted: true } });
        const folder = scratch('ae-trust-folder-');
        fs.writeFileSync(path.join(folder, '.claude.json'), '{ not json');
        inConfigDir(engine, () => {
          claudeFolderPrepared(folder, []);
          assert.equal(trustedFolder('claude', CLONE, undefined, undefined, folder), false);
        });
        assert.equal(fs.readFileSync(path.join(folder, '.claude.json'), 'utf8'), '{ not json');
      },
    },
  ];
  for (const row of rows) test(row.name, row.check);
});
