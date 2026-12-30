/**
 * The bubblewrap a Linux release carries, which walls its sessions where the machine has none of its own (`README.md` beside this file;
 * `bwrapOf`, `packages/agent-runtime/src/harness/wall-backend.ts`). Built from the sources `bwrap.json` pins, on the machine it is for: a
 * static binary on musl, with libcap and no SELinux, so it runs on any distribution of that architecture. The repository's own tool; it
 * imports nothing installed, and needs `musl-tools` (`musl-gcc`), `make`, `tar` with `xz`, and the kernel's headers (`linux-libc-dev`).
 *
 * `node tools/release/bwrap.ts --root <dir>` lays `<dir>/bwrap/`: with a checkout's root, that checkout's own sessions find it where a
 * release's do, which is how CI's `wall-carried` proves it. `archive.ts` hands the same folder to `pack`.
 *
 * Exit codes: 0 laid, 1 refused or failed (the line says what to do), 2 an argument it does not take.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetched, Refusal, run } from './pinned.ts';

/** A pinned source: its version, the address of its tarball and the tarball's sha256. */
type Source = { version: string; source: string; sha256: string };

/** The folder of an install that holds the binary, its source and its licences, from the install's root: the runtime's `CARRIED`. */
export const BWRAP_DIR = 'bwrap';

/** The file that pins the sources, beside this one. */
const PIN = 'bwrap.json';

/** The files bubblewrap's own build compiles into the program. */
const SOURCES = ['bubblewrap.c', 'bind-mount.c', 'network.c', 'utils.c', 'chroot_realpath.c', 'safe_openat.c'];

/** The folder of the kernel's headers of one architecture on Debian and Ubuntu, by `process.arch`. */
const TRIPLES: Partial<Record<NodeJS.Architecture, string>> = { x64: 'x86_64-linux-gnu', arm64: 'aarch64-linux-gnu' };

/** Where Debian and Ubuntu keep the licence of the musl the binary is linked with. */
const MUSL_COPYRIGHT = '/usr/share/doc/musl/copyright';

/** What `command` prints, or a refusal saying it did not run. */
const said = (command: string, args: string[]) => {
  const ran = spawnSync(command, args, { encoding: 'utf8', timeout: 60_000 });
  if (ran.status !== 0)
    throw new Refusal(`${command} ${args.join(' ')} failed (${ran.error?.message ?? ran.stderr.trim()}): fix it and run again`);
  return ran.stdout.trim();
};

/** The compiler's arguments that find the kernel's headers after musl's own, which hold none; refused off Linux or without `musl-gcc`. */
const kernelHeaders = () => {
  const triple = process.platform === 'linux' ? TRIPLES[process.arch] : undefined;
  if (triple === undefined)
    throw new Refusal(`no bubblewrap is built for ${process.platform}-${process.arch}: run this on Linux, x64 or arm64`);
  if (spawnSync('musl-gcc', ['--version'], { stdio: 'ignore' }).status !== 0)
    throw new Refusal('musl-gcc is not installed: sudo apt-get install musl-tools');
  return ['/usr/include', `/usr/include/${triple}`].flatMap((dir) => ['-idirafter', dir]);
};

/** The source `name`, fetched, held to its pin and unpacked into `work`: its tarball and its folder. */
const unpacked = async (name: string, { version, source, sha256 }: Source, work: string) => {
  const tarball = await fetched({ url: source, sha256, pin: PIN }, path.join(work, path.basename(source)));
  run('tar', ['-xJf', tarball, '-C', work], work);
  return { tarball, dir: path.join(work, `${name}-${version}`) };
};

/** Refuses a binary that is not the pinned version, or that needs a library of the machine it runs on. */
const checked = (binary: string, version: string) => {
  const answered = said(binary, ['--version']);
  if (answered !== version) throw new Refusal(`the bubblewrap built says ${answered}, not ${version}: move ${PIN} and its sums together`);
  if (said('readelf', ['-l', binary]).includes('INTERP'))
    throw new Refusal('the bubblewrap built is not static: it names an interpreter, so keep -static and musl-gcc in bwrap.ts');
};

/**
 * Builds the pinned bubblewrap and gathers what a release carries of it: the binary, its source tarball as fetched, its licence, and those
 * of what is linked into it. Returns the folder.
 * @param work A folder to fetch, unpack and build in, which the caller makes and removes.
 */
export const builtBwrap = async (work: string) => {
  const headers = kernelHeaders();
  const pin = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, PIN), 'utf8')) as { bubblewrap: Source; libcap: Source };
  const bubblewrap = await unpacked('bubblewrap', pin.bubblewrap, work);
  const libcap = await unpacked('libcap', pin.libcap, work);
  const caps = path.join(libcap.dir, 'libcap');
  run('make', ['-C', caps, `CC=${['musl-gcc', ...headers].join(' ')}`, 'libcap.a'], work);

  const laid = path.join(work, BWRAP_DIR);
  fs.mkdirSync(laid);
  const version = `bubblewrap ${pin.bubblewrap.version}`;
  fs.writeFileSync(path.join(bubblewrap.dir, 'config.h'), `#define PACKAGE_STRING "${version}"\n`);
  const binary = path.join(laid, 'bwrap');
  const includes = [path.join(caps, 'include'), path.join(caps, 'include', 'uapi')].flatMap((dir) => ['-I', dir]);
  run(
    'musl-gcc',
    ['-static', '-O2', '-D_GNU_SOURCE', ...includes, ...headers, '-o', binary, ...SOURCES, path.join(caps, 'libcap.a')],
    bubblewrap.dir,
  );
  checked(binary, version);

  fs.chmodSync(binary, 0o755);
  fs.copyFileSync(bubblewrap.tarball, path.join(laid, path.basename(bubblewrap.tarball)));
  fs.copyFileSync(path.join(bubblewrap.dir, 'COPYING'), path.join(laid, 'bubblewrap.COPYING'));
  fs.copyFileSync(path.join(libcap.dir, 'License'), path.join(laid, 'libcap.License'));
  fs.copyFileSync(MUSL_COPYRIGHT, path.join(laid, 'musl.copyright'));
  return laid;
};

/**
 * Lays a built folder in an install, replacing the one there.
 * @param built The folder `builtBwrap` returned.
 * @param root The install's root: a release's tree, or a checkout.
 */
export const layBwrap = (built: string, root: string) => {
  const at = path.join(root, BWRAP_DIR);
  fs.rmSync(at, { recursive: true, force: true });
  fs.cpSync(built, at, { recursive: true });
  return at;
};

const main = async (argv: string[]) => {
  const [flag, root, ...rest] = argv;
  if (flag !== '--root' || root === undefined || rest.length > 0) {
    console.log('usage: node tools/release/bwrap.ts --root <dir>');
    return 2;
  }
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'nemia-bwrap-'));
  try {
    console.log(`bwrap: laid ${layBwrap(await builtBwrap(work), path.resolve(root))}`);
    return 0;
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    console.log(error.message);
    return 1;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
};

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
