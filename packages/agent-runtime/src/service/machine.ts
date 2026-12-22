/**
 * The memory of the machine the engine runs on, as the kernel says it in `/proc/meminfo`: its total (`MemTotal`) and what it could
 * give a new process now without swapping (`MemAvailable`), each in bytes. Read once per pass by admission (`EngineOptions.machine`),
 * as kubelet reads a node's capacity; never by `decide`. It reads the host's memory, not a container's cgroup's, and, where the engine
 * makes its scopes in a slice, that slice's ceiling and working set from its cgroup files (`sliceFolderOf`, `sliceMemoryOf`).
 */
import fs from 'node:fs';
import type { SliceMemory } from '../../contracts/admission.contract.ts';
import { inUseOf } from '../harness/cgroup.ts';

/** The machine's memory in bytes, as one reading gave it, and the slice the engine's scopes are made in where one was read. */
export type MachineReading = { totalBytes: number; availableBytes: number; slice?: SliceMemory };

/** A line of `/proc/meminfo` in kibibytes, as the kernel writes each: `MemTotal:       16318412 kB`. */
const lineOf = (text: string, name: string) => {
  const found = new RegExp(`^${name}:\\s+(\\d+) kB$`, 'm').exec(text);
  return found?.[1] === undefined ? undefined : Number(found[1]) * 1024;
};

/**
 * The machine's total and available memory off the text of `/proc/meminfo`, or `undefined` where either line is missing: a kernel
 * older than 3.14 writes no `MemAvailable`, and a guess at it from free and cached memory is no reading.
 * @param text The text of `/proc/meminfo`.
 */
export const meminfoOf = (text: string) => {
  const totalBytes = lineOf(text, 'MemTotal');
  const availableBytes = lineOf(text, 'MemAvailable');
  return totalBytes === undefined || availableBytes === undefined ? undefined : { totalBytes, availableBytes };
};

/**
 * The folder of a systemd slice of the user manager, under the cgroup tree: a slice `a-b.slice` sits inside `a.slice`, as systemd
 * nests a slice by the dashes of its name, all under the user's `user@<uid>.service`.
 * @param uid The user the manager runs for.
 * @param slice The slice's unit name, ending `.slice`.
 */
export const sliceFolderOf = (uid: number, slice: string) => {
  const parts = slice.replace(/\.slice$/, '').split('-');
  const nested = parts.map((_, i) => `${parts.slice(0, i + 1).join('-')}.slice`);
  return ['/sys/fs/cgroup/user.slice', `user-${uid}.slice`, `user@${uid}.service`, ...nested].join('/');
};

/**
 * A slice's ceiling (`memory.max`) and working set (`memory.current` less the `inactive_file` of `memory.stat`, as the kubelet works out
 * `memory.available`) in bytes, or `undefined` where it has no ceiling (`max`) or its files cannot be read.
 * @param folder The slice's folder in the cgroup tree.
 */
export const sliceMemoryOf = (folder: string) => {
  try {
    const max = fs.readFileSync(`${folder}/memory.max`, 'utf8').trim();
    if (!/^\d+$/.test(max)) return undefined;
    const current = Number(fs.readFileSync(`${folder}/memory.current`, 'utf8').trim());
    const inactive = /^inactive_file (\d+)$/m.exec(fs.readFileSync(`${folder}/memory.stat`, 'utf8'));
    if (!Number.isFinite(current)) return undefined;
    return { maxBytes: Number(max), usedBytes: inUseOf(current, Number(inactive?.[1] ?? 0)) } satisfies SliceMemory;
  } catch {
    return undefined;
  }
};

/**
 * The machine's memory as `/proc/meminfo` says it now, or `undefined` where the file cannot be read (not Linux) or says too little:
 * the engine then admits by its ceiling alone, as before it read the machine.
 */
export const machineMemory = () => {
  try {
    return meminfoOf(fs.readFileSync('/proc/meminfo', 'utf8'));
  } catch {
    return undefined;
  }
};
