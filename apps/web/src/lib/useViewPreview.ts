/**
 * A view drawn before it is saved, as the forms and a proposal ask for it: `useViewPreview` asks one view's preview and keeps its last good
 * drawing, and `useFormPreviews` asks a form's two views, over the one sample a person may type.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ViewPreview, ViewPreviewAsked } from 'objects';
import { mayKey, mayQuery } from './api/roles';
import { PREVIEW_CALL, viewPreviewQuery } from './api/views';
import { useRested } from './useDraftCheck';
import { useTabShown } from './useTabShown';
import type { DraftCheck, ViewKey } from './viewCheck';
import { jsonRead, type JsonObject } from './api/viewJson';
import { previewStandOf, type PreviewAsked, type PreviewStand } from './viewPreview';

/** A view filled, as the api's preview answers it. */
export type PreviewDrawn = NonNullable<ViewPreview['drawn']>;

/** One thing the preview refuses. */
type PreviewRefusal = ViewPreview['refusals'][number];

/** What a view's drawing is drawn from. */
export type PreviewShown = {
  /** Which drawing stands. */
  readonly stand: PreviewStand;
  /** That drawing; null where there is none. */
  readonly drawn: PreviewDrawn | null;
  /** What the preview refuses of the view as it is now. */
  readonly refusals: readonly PreviewRefusal[];
  /** Why the preview did not answer; null where it did, or was not asked. */
  readonly error: Error | null;
  /** Whether the person may not preview a view, by the roles: it is then never asked. */
  readonly barred: boolean;
};

/** Whether the person may preview a view, by the roles: undefined while they are asked, and true where they do not answer. */
function useMayPreview(asks: boolean) {
  const { data, isPending } = useQuery({ ...mayQuery([PREVIEW_CALL]), enabled: asks });
  return isPending ? undefined : data?.[mayKey(PREVIEW_CALL)]?.may !== 'no';
}

/**
 * One view's preview: asked once `asked` is known to be worth it, the person may ask it and the tab is in view; an older ask aborted; and
 * the last good drawing held while the next is on its way, or once there is none.
 * @param of.written Whether there is a view to draw.
 * @param of.check Where what stands before the preview is: on its way, clean, or stopped.
 * @param of.asked What the preview is asked with; null where it cannot be asked.
 */
export function useViewPreview({
  written,
  check,
  asked,
}: {
  written: boolean;
  check: PreviewAsked['check'];
  asked: ViewPreviewAsked | null;
}) {
  const tabShown = useTabShown();
  const may = useMayPreview(written);
  const barred = written && may === false;
  const asks = written && check === 'clean' && may === true ? asked : null;
  const read = useQuery({ ...viewPreviewQuery(asks), enabled: asks !== null && tabShown });
  const now = read.data?.drawn ?? null;
  const [kept, setKept] = useState<PreviewDrawn | null>(null);
  if (now !== null && now !== kept) setKept(now);
  const stopped = asked === null || barred || read.isError || read.data !== undefined;
  const preview = now !== null ? 'drawn' : stopped ? 'stopped' : 'out';
  const stand = previewStandOf({ written, check, preview, kept: kept !== null });
  return {
    stand,
    drawn: stand === 'none' ? null : (now ?? kept),
    refusals: read.data?.refusals ?? [],
    error: read.error,
    barred,
  } satisfies PreviewShown as PreviewShown;
}

/** The one sample of a form's two views: its text, null while Nemia makes one, and what is wrong with it. */
export type PreviewSample = {
  /** The sample as typed; null while the views are filled with values Nemia makes. */
  readonly text: string | null;
  readonly onText: (text: string | null) => void;
  /** Where the text stops reading as a JSON object; null where it reads. */
  readonly trouble: string | null;
  /** What the preview refuses of the output the views are filled with, each once. */
  readonly refusals: readonly PreviewRefusal[];
  /** The output drawn, which a sample starts from; null while nothing is drawn. */
  readonly output: JsonObject | null;
  /** The view it stands under: the gate's where one is written, else the closeout's. */
  readonly under: ViewKey;
};

/** What a form's views are drawn from: each view's drawing, and their sample. */
export type FormPreviews = Readonly<Record<ViewKey, PreviewShown>> & { readonly sample: PreviewSample };

/** What each view of a form is drawn for. */
const USES = { view: 'closeout', gateView: 'gate' } as const satisfies Record<ViewKey, ViewPreviewAsked['use']>;

/** The refusals of the output among two previews' of the same one, each once. */
const ofOutput = (refusals: readonly PreviewRefusal[]) => [
  ...new Map(refusals.filter(({ of }) => of === 'output').map((one) => [`${one.node}:${one.message}`, one])).values(),
];

/** A view's drawing with its own refusals alone: those of the output are the sample's to say. */
const withoutOutput = (shown: PreviewShown) =>
  ({ ...shown, refusals: shown.refusals.filter(({ of }) => of !== 'output') }) satisfies PreviewShown as PreviewShown;

/**
 * The drawings of a form's two views, each asked once the dry run of the form's save finds the draft as it is now clean, since that answer
 * holds the fields they are filled from, and again as the sample rests. The sample is the page's, and is never stored.
 * @param form.name Whose output the views are of: the step's name, or the agent's.
 * @param form.check The dry run of the draft; null while none is asked.
 * @param form.texts The text of each view's box.
 */
export function useFormPreviews({
  name,
  check,
  texts,
}: {
  name: string;
  check: DraftCheck | null;
  texts: Readonly<Record<ViewKey, string>>;
}) {
  const [text, onText] = useState<string | null>(null);
  const rested = useRested(text ?? '');
  const settled = text === null || rested === text;
  const sample = text === null ? null : jsonRead(text);
  const answer = check?.fresh ? check.answer : null;
  const schema = answer?.kind === 'clean' ? answer.outputs[name] : undefined;
  const stage = (check !== null && answer === null) || !settled ? 'out' : schema === undefined ? 'stopped' : 'clean';
  const of = (key: ViewKey) => {
    const view = jsonRead(texts[key]);
    const filled = sample === null ? {} : 'value' in sample ? { output: sample.value } : null;
    const asks = schema !== undefined && 'value' in view && filled !== null;
    return {
      written: texts[key].trim() !== '',
      check: stage,
      asked: asks ? { schema, view: view.value, use: USES[key], ...filled } : null,
    } satisfies Parameters<typeof useViewPreview>[0];
  };
  const view = useViewPreview(of('view'));
  const gateView = useViewPreview(of('gateView'));
  return {
    view: withoutOutput(view),
    gateView: withoutOutput({ ...gateView, barred: gateView.barred && !view.barred }),
    sample: {
      text,
      onText,
      trouble: settled && sample !== null && 'trouble' in sample ? sample.trouble : null,
      refusals: ofOutput([...view.refusals, ...gateView.refusals]),
      output: (view.drawn ?? gateView.drawn)?.plain.data.output ?? null,
      under: texts.gateView.trim() === '' ? 'view' : 'gateView',
    },
  } satisfies FormPreviews as FormPreviews;
}
