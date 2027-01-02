/**
 * The scan of what is beside the store, on the Storage page: where it stands and the presses that start and stop it (`useScan`), the dashed
 * block that stands where nothing was found yet (`ScanBlock`), the line that says when the last one ran (`ScanLine`), and what is in no sum
 * (`NotCountedList`). The api holds the scan, so leaving the page changes nothing of it. A press changes the block or the line over once,
 * in place; a count that ticks and a scan that ends by itself move nothing.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ScanResult, StorageScan } from 'objects';
import { type FocusEvent, type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { CutPress, PendingButton } from '@/components/look';
import { scanQuery, startScan, stopScan } from '@/lib/api/storage';
import { WriteRefusal } from '@/lib/api/read';
import { spelledDuration } from '@/lib/duration';
import { isScanning, type NotCounted, readWords, scanShown, unreadWords } from '@/lib/storageScan';
import { Body, Label, Title } from 'ui/ds';
import { FileName, Instant, Moving, MovingGroup, Pending, Refusal } from 'ui/parts';

/** How long between two reads of a scan that runs, and of one that does not, since no event says that one was started elsewhere. */
const READ_MS = { running: 1_000, still: 60_000 } as const;

/** What the page draws and offers of a scan. */
type Shown = ReturnType<typeof scanShown>;

/** Whether a stop was refused because the scan had ended by itself: no failure, its result is there to read. */
const isOver = (error: Error) => error instanceof WriteRefusal && error.reason === 'NotFound';

/** Whether a scan stands where it stood: the same one, in the same phase. */
const isStill = (was: StorageScan | undefined, now: StorageScan | undefined) =>
  was?.phase === now?.phase && was?.startedAt === now?.startedAt;

/** A press of the scan's, and where the scan stood as it was made. */
type Asked = { readonly press: Shown['press']; readonly of: StorageScan | undefined };

/**
 * The scan as the api serves it, and the press that starts or stops it. A refusal is of its own press, and goes once the scan has moved
 * on from where it was refused. The answer of a press is the scan as it then stands, so it is put
 * in place of the read, whose asks still out, begun before the press was heard, are let go.
 */
export function useScan() {
  const client = useQueryClient();
  const { data, error } = useQuery({
    ...scanQuery,
    refetchInterval: ({ state }) => (isScanning(state.data?.phase) ? READ_MS.running : READ_MS.still),
  });
  const [answered, setAnswered] = useState<StorageScan>();
  const settle = () => client.cancelQueries({ queryKey: scanQuery.queryKey });
  const ask = useMutation({
    mutationFn: ({ press }: Asked) => (press === 'Stop' ? stopScan() : startScan()),
    onMutate: settle,
    onSuccess: async (scan) => {
      await settle();
      setAnswered(scan);
      client.setQueryData(scanQuery.queryKey, scan);
    },
    onError: (refused) => (isOver(refused) ? client.invalidateQueries({ queryKey: scanQuery.queryKey }) : undefined),
  });
  return {
    scan: data,
    error,
    /** Whether the page's own press brought the scan where it stands. */
    isPressed: data !== undefined && isStill(answered, data),
    isAsking: ask.isPending,
    refused:
      ask.error !== null && !isOver(ask.error) && isStill(ask.variables.of, data) ? { press: ask.variables.press, error: ask.error } : null,
    press: (press: Shown['press']) => ask.mutate({ press, of: data }),
  };
}

/** What `useScan` answers. */
type Scanner = ReturnType<typeof useScan>;

/** A scanner whose scan has been read. */
type Read = Scanner & { readonly scan: StorageScan };

/** The scan's press, wherever it stands. */
const PRESS = '[data-scan-press]';

/**
 * Keeps the focus on the scan's press as one takes the place of another, in the block or at the head of the page.
 * @param press The press there is now, undefined while there is none.
 * @returns What the element that holds them all is given.
 */
export function useFocusOnPress(press: Shown['press'] | undefined) {
  const page = useRef<HTMLElement>(null);
  const held = useRef(false);
  useLayoutEffect(() => {
    if (!held.current) return;
    const presses = [...(page.current?.querySelectorAll<HTMLElement>(PRESS) ?? [])];
    presses.find((one) => one.dataset.scanPress === press && one.closest('[data-leaving]') === null)?.focus();
  }, [press]);
  return {
    ref: page,
    onFocus: ({ target }: FocusEvent) => {
      held.current = target.closest(PRESS) !== null;
    },
    onBlur: () => {
      held.current = false;
    },
  };
}

/** The press there is: the first scan filled, another one and the stop outlined; and why the api refused it, under it. */
function ScanPress({ scanner: { press, isAsking, refused }, shown }: { scanner: Scanner; shown: Shown }) {
  return (
    <>
      {shown.press === 'Scan' ? (
        <CutPress data-scan-press={shown.press} pending={isAsking} onPress={() => press(shown.press)}>
          Scan
        </CutPress>
      ) : (
        <PendingButton variant="outlined" size="small" data-scan-press={shown.press} pending={isAsking} onPress={() => press(shown.press)}>
          {shown.press === 'Stop' ? 'Stop' : 'Scan again'}
        </PendingButton>
      )}
      {refused && (
        <div role="alert" className="min-w-0 basis-full">
          <Refusal error={refused.error} not={refused.press === 'Stop' ? 'Not stopped' : 'Not started'} />
        </div>
      )}
    </>
  );
}

/**
 * What changes over in one place as a press moves the scan on: keyed by what it `says`. A change no press of this page made alters the
 * group's view, so it is drawn at once.
 */
function ChangesOver({
  says,
  isPressed,
  className,
  children,
}: {
  says: string;
  isPressed: boolean;
  className: string;
  children: ReactNode;
}) {
  const [seen, setSeen] = useState({ says, view: 0 });
  if (seen.says !== says) setSeen({ says, view: isPressed ? seen.view : seen.view + 1 });
  return (
    <div className="grid min-w-0 grow">
      <MovingGroup view={String(seen.view)}>
        <Moving key={says} moved="row" folds={false} className={`min-w-0 [grid-area:1/1] ${className}`}>
          {children}
        </Moving>
      </MovingGroup>
    </div>
  );
}

/** A quiet line of the scan. */
const Quiet = ({ children }: { children: ReactNode }) => (
  <Body size="medium" component="p" colorRole="on-surface-variant" className="m-0 min-w-0 wrap-anywhere">
    {children}
  </Body>
);

/** How far a scan that runs is: what it has read, for how long, and the folders it is done with once it knows how many there are. */
const farWords = ({ names, elapsedMs, folders }: StorageScan) =>
  [
    readWords(names ?? 0),
    spelledDuration(elapsedMs ?? 0),
    ...(folders !== null && folders.total > 0 ? [`${folders.read} of ${folders.total} folders read`] : []),
  ] as const;

/** That a scan runs, beside the wait's glyph. */
const Scanning = () => (
  <span className="flex items-center gap-2">
    <Pending size={16} />
    <Label size="large" component="span" className="uppercase">
      Scanning
    </Label>
  </span>
);

/** That the last scan did not end whole, and why where it failed. */
const Ended = ({ scan, says }: { scan: StorageScan; says: Shown['says'] }) =>
  says === 'Failed' ? (
    <Body size="medium" component="p" className="m-0 min-w-0 wrap-anywhere text-failure">
      Scan failed{scan.message === undefined ? '' : `: ${scan.message}`}
    </Body>
  ) : says === 'Stopped' ? (
    <Body size="medium" component="p" className="m-0">
      Stopped
    </Body>
  ) : null;

/** A scan that runs, in the block: how far it is, a line each. */
const BlockRunning = ({ scan }: { scan: StorageScan }) => {
  const [read, time, folders] = farWords(scan);
  return (
    <>
      <Scanning />
      <Quiet>{`${read}, ${time}`}</Quiet>
      {folders !== undefined && <Quiet>{folders}</Quiet>}
      <Quiet>You can leave this page.</Quiet>
    </>
  );
};

/** What a scan reads, before one has found anything. */
const BlockAsks = ({ scan, says }: { scan: StorageScan; says: Shown['says'] }) => (
  <>
    <Ended scan={scan} says={says} />
    <Body size="medium" component="p" className="m-0">
      Sizes what Nemia’s work fills outside the store: factories’ volumes and the command line’s cache.
    </Body>
    <Quiet>Names and sizes only, in the background.</Quiet>
  </>
);

/**
 * The dashed block in the place of a map nobody has scanned: what a scan reads and the press that starts one, or how far the one that runs
 * is and the press that stops it.
 * @param props.scanner The scan and its presses.
 * @param props.shown What is drawn of it.
 */
export const ScanBlock = ({ scanner, shown }: { scanner: Read; shown: Shown }) => (
  <div data-scan-block={shown.says} className="flex min-w-0 flex-col border border-dashed border-outline p-4">
    <ChangesOver says={shown.says} isPressed={scanner.isPressed} className="flex flex-col items-start justify-center gap-3">
      {shown.says === 'Running' ? <BlockRunning scan={scanner.scan} /> : <BlockAsks scan={scanner.scan} says={shown.says} />}
      <ScanPress scanner={scanner} shown={shown} />
    </ChangesOver>
  </div>
);

/**
 * What stands in the place of a map where the last whole scan sized nothing.
 * @param props.last What it found.
 */
export const NothingBeside = ({ last }: { last: ScanResult }) => (
  <Body size="large" component="p" className="m-0">
    {last.folders.length === 0 ? 'Nothing is beside the store.' : 'Nothing beside the store is counted.'}
  </Body>
);

/** When the last whole scan ran, how long it took, and how many names it could not read. */
const LastScan = ({ last }: { last: ScanResult }) => (
  <Quiet>
    Scanned <Instant at={last.startedAt} />
    {` · took ${spelledDuration(last.elapsedMs)}`}
    {last.unread > 0 && ` · ${unreadWords(last.unread)}`}
  </Quiet>
);

/**
 * The scan's line at the head of the page, once one has found something: when it ran and the press for another, or how far the one that
 * runs now is and its stop, or that the one after it was stopped or failed.
 * @param props.scanner The scan and its presses.
 * @param props.shown What is drawn of it.
 * @param props.last What the last whole scan found.
 */
export const ScanLine = ({ scanner, shown, last }: { scanner: Read; shown: Shown; last: ScanResult }) => (
  <div data-scan-line={shown.says} className="min-w-0">
    <ChangesOver
      says={shown.says}
      isPressed={scanner.isPressed}
      className="flex flex-wrap items-center gap-x-4 gap-y-2 @3xl/page:justify-end"
    >
      {shown.says === 'Running' ? (
        <>
          <Scanning />
          <Quiet>{farWords(scanner.scan).join(' · ')}</Quiet>
        </>
      ) : (
        <>
          <Ended scan={scanner.scan} says={shown.says} />
          <LastScan last={last} />
        </>
      )}
      <ScanPress scanner={scanner} shown={shown} />
    </ChangesOver>
  </div>
);

/**
 * What is in no sum of the page, each with why; nothing where all of it was sized.
 * @param props.items What is not counted.
 */
export const NotCountedList = ({ items }: { items: readonly NotCounted[] }) =>
  items.length === 0 ? null : (
    <section data-storage-uncounted className="flex min-w-0 flex-col gap-1 pt-4">
      <Label size="large" component="h2" className="m-0 uppercase">
        Not counted
      </Label>
      <ul className="m-0 list-none p-0">
        {items.map(({ id, name, why }) => (
          <li key={id} className="flex min-w-0 flex-col border-b border-outline-variant py-2.5">
            <Title size="small" component="span" className="min-w-0">
              <FileName name={name} />
            </Title>
            <Body size="medium" component="span" colorRole="on-surface-variant" className="wrap-anywhere">
              {why}
            </Body>
          </li>
        ))}
      </ul>
    </section>
  );
