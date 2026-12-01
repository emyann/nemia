/**
 * The long help of `nemia factory --help`: every form of the factory's verbs, what a factory is, and what each verb does and refuses. Pure.
 */

/** `nemia factory --help`. */
export const FACTORY_MANUAL = `nemia factory [ls]
nemia factory add <name> [--volume <path|url>:ro|:rw ...] [--no-trust]
nemia factory apply <name> --template <name|folder|archive> [--volume <path|url>:ro|:rw ...] [--set <key>=<value> ...] [--no-trust]
nemia factory adopt <name> --template <name|folder|archive> [--set <key>=<value> ...] --plan <digest>
nemia factory diff <name> --to <x.y.z> [--template <name|folder|archive>]
nemia factory diff <name> --template <name|folder|archive> [--set <key>=<value> ...]
nemia factory upgrade <name> --to <x.y.z> [--template <name|folder|archive>] [--downgrade]
nemia factory resolve <name> <conflict> --ours|--theirs|--file <path>
nemia get mcpservers -n <factory>
nemia get factories <name> -o yaml            (a factory, whole; change it with nemia apply -f, take it back with nemia delete factories/<name>)
nemia get volumes|hires|schedules|triggers|mcpservers -n <factory>   (its parts; write each with nemia apply -f, take it back with nemia delete)
nemia factory rules <name> [--file <path>|- | --clear]
nemia factory instruction <name> [--path <path> | --store | --clear]
nemia factory instruct <name> --file <path>|- | --clear
nemia factory trust <name>

A factory is a named grouping in the store: \${WF_ROOT:-~/.agent-workflows}/factories/, one <name>.json per
factory, naming its volumes — the folders and repositories it reaches, its writable ones those its work is
on — the workflows it offers and the agents it hires into their steps:

    { "volumes": [{ "path": "/home/me/code/app", "readOnly": false }, { "path": "/home/me/notes", "readOnly": true }],
      "workflows": ["build"], "hires": { "build/implement": "implementer" }, "instruction": { "path": "docs/NEMIA.md" } }

  nemia factory     lists the default factory first — every run and card that names no factory; it is no file,
                 and is read, never written — then each factory by name with its volumes. A file that
                 does not read as a factory is listed with why, and a place a harness does not trust with
                 what is withheld there and the line that trusts it.
  nemia factory add files a factory: its name a lowercase slug (letters, digits, dashes; 40 at most), and its
                 volumes, none or several, --volume <path|url>:ro|:rw each, a directory written as an
                 absolute path or a git URL Nemia clones, named once: a writable one is a git repository the
                 factory works on. Volumes are added and removed after too (nemia apply -f volume.yaml). Each
                 writable volume is then trusted for every harness that keeps a trust of a folder, so the
                 place's own settings apply to the sessions of its steps: the place, what the
                 trust grants and how to take it back are printed, and nothing for a place already trusted.
                 --no-trust files the factory and trusts nothing. A trust that could not be given never
                 refuses the add: the line says why, and what repairs it.
  nemia factory apply files a factory made from a template that passes its check (nemia template lint), its
                 parameters given with --set, typed as nemia.yaml declares them, a default filling one not
                 given. Its record names the template; the daemon renders the template into
                 factories/<name>/applied/, read-only, and seeds factories/<name>/tree/ from it once — the
                 workflows, agents, skills, wiring (factory.json) and NEMIA.md the factory runs from, yours to
                 change after — and writes the factory's status, a record (/registry/applied/<name>): the version, the digest and the
                 conditions Applied and ConflictsPending. Its instruct writes the
                 tree, and nemia apply writes a workflow, an agent or a skill into it with -n <name>. Its places
                 are trusted as nemia factory add trusts them, unless --no-trust.
  nemia factory adopt takes a factory you made by hand over by a template, in place (nemia factory adopt --help). On
                 such a factory, nemia factory diff previews the takeover and prints the digest --plan takes.
  nemia factory diff previews an upgrade of a templated factory to --to: the template, at its place or at --template,
                 rendered at that version with the factory's parameters and merged three ways — the base, your
                 tree, the render — each file whole first, factory.json by key, a step's frontmatter by key and
                 its body by line; what merges cleanly, and each conflict with its sides. It writes nothing.
  nemia factory upgrade writes --to, and --template and --set where given, into the factory's file, and nothing else:
                 the daemon merges on its next pass once each conflict has a choice (ConflictsPending in its status); a
                 run in flight keeps its frozen folders. With --to the version applied, a --set changes parameters alone.
                 Refused: a template at another version than --to, the version applied with nothing to change or its
                 template changed under it, a lower one without --downgrade, a --set without diff's --plan for it.
  nemia factory resolve writes your choice for one conflict, by the address nemia factory diff names: --ours keeps
                 your tree's side, --theirs the template's, --file <path> the text of a file; kept for the merge
                 under way in factories/<name>/resolutions.json. A conflict in a text file directly in a workflow's
                 folder is resolved by a proposal of that workflow: once each of its conflicts has a choice, the
                 folder they compose is proposed, and the daemon merges it once you approve it
                 (nemia proposals approve <p> -n <name>); decline it to choose again.
  nemia factory rules prints the factory's rules and policies, writes them (--file <path>, - for stdin) or
                 removes them (--clear): words told to every agent hired into it, after its custom
                 instructions and before the step's own note, kept by the store in factories/<name>/RULES.md
                 beside its file (in its tree, for a factory made from a template), never in a repository.
                 Words only: a frontmatter block is refused. Read once at nemia start and frozen with the
                 run's steps, so a run in flight keeps the rules it was started with. A step on a remote
                 agent is not told them.
  nemia factory instruction says where the factory's instruction is kept, and prints it: what Nemia, who operates
                 the factory, is to know of it, read by her and told to no step. NEMIA.md in its first
                 folder — its first writable volume — unless its record names another path there
                 (--path <path>, relative, never climbing out), or the store (--store), in
                 factories/<name>/NEMIA.md beside its folder. --clear goes back to NEMIA.md.
  nemia factory instruct writes the instruction the store keeps (--file <path>, - for stdin), or removes it
                 (--clear): only while the factory keeps its instruction in the store. A file in a
                 folder is edited there.
  nemia factory trust trusts a factory's places again, as nemia factory add does: for a factory filed before
                 places were trusted, one filed with --no-trust, or a trust taken back since.

nemia start --factory <name> starts a run in a factory, of a workflow attached to it: each step its hires fill runs
as its agent, and the start is refused while a step names no agent and is hired none, or names its own agent
and is hired one too. Every run is started in a factory: with no --factory, in the one whose writable volume
holds --repo or the directory nemia start is typed in, and refused where none or two do, and in a factory with
no writable volume (nemia apply a volume with a :rw path); a card names its own, by its
factory: line or --factory. The default factory holds the history of runs and cards that named none, and an
agent's try; no start names it.

Refused by name, and nothing written: a name that is not a slug, the name default, an add with a --repo, or a
--volume with no mark or that is neither a directory nor a git URL Nemia clones, an add of a name already filed, a trust of a
name with no factory, rules or an instruction of the default factory, rules that are blank or open with a
frontmatter block, two of --path, --store and --clear, a --path that is empty, absolute or climbs out of the folder, and an instruct
of an instruction kept in a folder or of blank words. An apply of a factory that is not filed is refused, naming nemia factory add, and
so is an apply of a factory whose hires or volumes differ from the served ones, naming the apply of a Hire or a Volume. A start in a
factory of a workflow it has not attached is refused, naming the apply of the factory.`;
