/**
 * The Volume: a folder of the person's machine a factory mounts for every local step of its runs, served as an object in the factory's
 * namespace by its stored name; written by a PUT on it (`nemia apply`) and taken off by a DELETE (`nemia delete`). Its `spec` is its
 * path, the git URL it was cloned from where it was given by one, and whether steps only
 * read it; its `status` whether the folder is there, why a run would refuse it, and the runs in play that mount it.
 */
import { Schema } from 'effect';
import { API_VERSION, ObjectMeta, listOf } from './meta.ts';
import { FactoryWritten } from './written.ts';

/** The folder, by its absolute path, and whether steps only read it (`:ro`) or write it too (`:rw`). */
export const VolumeSpec = Schema.Struct({
  path: Schema.String.annotate({ description: "The folder's absolute path on the machine." }),
  readOnly: Schema.Boolean.annotate({ description: 'Whether steps only read the folder (:ro) rather than write it too (:rw).' }),
  origin: Schema.optionalKey(
    Schema.String.annotate({ description: 'The git URL the folder was cloned from; absent where it was given by its path.' }),
  ),
  claudeMd: Schema.optionalKey(
    Schema.Boolean.annotate({ description: "Whether the volume's CLAUDE.md files reach the factory's sessions; absent is off." }),
  ),
  skills: Schema.optionalKey(
    Schema.Boolean.annotate({
      description:
        "Whether the skills of the volume's .claude/skills are offered to runs: a repository's to the runs that work in it, a read-only volume's to every run; absent is on.",
    }),
  ),
  dependencySkills: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({
      description:
        "Paths from the volume's folder, `*` within one name, under which its dependencies ship skills; absent or empty declares none.",
    }),
  ),
}).annotate({
  description: "The folder, by its absolute path, whether steps only read it, and what it gives the factory's sessions.",
});
export type VolumeSpec = typeof VolumeSpec.Type;

/**
 * Whether the folder is there now (`present`), why a run's start would refuse it (`refused`, absent where none would), and the runs not
 * ended whose record mounts it (`runs`).
 */
export const VolumeStatus = Schema.Struct({
  present: Schema.Boolean.annotate({ description: 'Whether the folder is there now.' }),
  refused: Schema.optionalKey(Schema.String.annotate({ description: "Why a run's start would refuse it; absent where none would." })),
  runs: Schema.Array(Schema.String).annotate({ description: 'The ids of the runs not ended whose record mounts it.' }),
}).annotate({ description: 'Whether the folder is there now, why a run would refuse it, and the runs not ended that mount it.' });
export type VolumeStatus = typeof VolumeStatus.Type;

/** A factory's volume, as an object; a write's answer says what it wrote (`written`). */
export const Volume = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: 'The version the object is served under, nemia/v1.' }),
  kind: Schema.Literal('Volume').annotate({
    description: "What the object is: a Volume, a folder of the person's machine a factory mounts for every local step.",
  }),
  metadata: ObjectMeta,
  spec: VolumeSpec,
  status: VolumeStatus,
  written: Schema.optionalKey(FactoryWritten),
});
export type Volume = typeof Volume.Type;

/** A page of a factory's volumes. */
export const VolumeList = listOf('Volume', Volume);
export type VolumeList = typeof VolumeList.Type;

/**
 * A volume written (`PUT /api/namespaces/:namespace/volumes/:name`, what `nemia apply` sends): its spec as it is to be. A volume the
 * factory does not have is mounted, `path` a folder of the machine the api runs on by its whole path or a git URL that machine clones;
 * one it has is given its mark and its switches, and refused a `path` other than the one it mounts. Writable new ones are trusted for
 * the harnesses that keep a trust, unless `noTrust` says not to.
 */
export const VolumeApply = Schema.Struct({
  spec: VolumeSpec.annotate({
    description: 'The volume as it is to be: a new one by its path or git URL, an existing one by its mark and switches.',
  }),
}).annotate({ description: 'A volume written whole.' });
export type VolumeApply = typeof VolumeApply.Type;
