/**
 * A factory's programs through the objects' client: read, again every few seconds while one is to start, and started again.
 */
import { queryOptions } from '@tanstack/react-query';
import { Effect } from 'effect';
import { Program, ProgramList, type ResourceAttributes } from 'objects';
import { call, listed, read, write } from './objects.ts';
import { everyPage } from './read.ts';

/** A factory's programs: the long-lived commands its template keeps running, each with where its task runs now. */
const programs = {
  /** Every program of the factory `namespace`, every page. */
  list: (namespace: string) =>
    everyPage((asked) =>
      call((c) => c.programs.list({ params: { namespace }, query: asked }).pipe(Effect.flatMap(listed)), read(ProgramList)),
    ).then((l) => [...l.items]),
  /** The program `name` started again: answers it as it then reads. */
  restart: (namespace: string, name: string) =>
    call((c) => c.programs.restart({ params: { namespace, name } }), write(Program, "Read the factory's programs again.")),
};

/** How often the programs are read again while one is to start. */
const STARTING_EVERY_MS = 5_000;

/** Whether `program` is to start: filed next, or waiting for its turn, a value or its last process's end. */
const starts = ({ status }: Program) => status?.phase === 'Pending' || status?.phase === 'Waiting';

/**
 * The programs of the factory `name`, each with its phase, its restarts and since when, read again every few seconds while one is to start.
 * @param name The factory's name.
 */
export const factoryProgramsQuery = (name: string) =>
  queryOptions({
    queryKey: ['factory-programs', name],
    queryFn: () => programs.list(name),
    refetchInterval: ({ state }) => (state.data?.some(starts) === true ? STARTING_EVERY_MS : false),
  });

/**
 * The call a restart of `program` makes, as the roles are asked of it: in its factory, or in every one where factories share it.
 * @param program The program.
 */
export const restartAsked = (program: Program) =>
  ({
    verb: 'create',
    resource: 'programs',
    subresource: 'restart',
    name: program.metadata.name,
    ...(program.spec.shared === true ? {} : { namespace: program.metadata.namespace }),
  }) satisfies ResourceAttributes;

/**
 * The program `name` of `factory` started again. Rejects with a `WriteRefusal` in the package's words.
 * @param factory The factory's name.
 * @param name The program's name.
 */
export const restartProgram = (factory: string, name: string) => programs.restart(factory, name);
