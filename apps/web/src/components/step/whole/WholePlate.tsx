/**
 * The plate of a step's page: what it takes (In) and what it hands out (Out), a chip a thing. One is shown at a time, across both, and a
 * press puts it in the address in place of the one before, the page where it was scrolled. In stands over Out where the page is narrow.
 */
import { useNavigate } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import { Dash } from '@/components/catalog';
import { Choice, ChoiceGroup, CutFrame } from '@/components/look';
import { Body, Label } from '@/components/ui/ds';
import { setChip } from '@/lib/chipAddress';
import { cn } from '@/lib/utils';

/** A chip of the plate: its key, its name, how many it counts, null for none, and who made it where another chip has its name. */
export type PlateChip = { readonly key: string; readonly name: string; readonly count: number | null; readonly from?: string | null };

/** One side of the plate: its name, and its chips as one choice, a dash where it has none. */
function Side({
  name,
  chips,
  shown,
  onShow,
  className,
}: {
  name: string;
  chips: readonly PlateChip[];
  shown: string | null;
  onShow: (chip: string) => void;
  className: string;
}) {
  return (
    <section aria-label={name} data-plate-side={name.toLowerCase()} className={className}>
      <Label size="large" component="h2" colorRole="on-surface-variant" className="uppercase">
        {name}
      </Label>
      {chips.length === 0 ? (
        <Body size="medium" component="div">
          <Dash />
        </Body>
      ) : (
        <ChoiceGroup
          aria-label={name}
          value={chips.some((chip) => chip.key === shown) ? shown : null}
          onChange={onShow}
          className="gap-x-2 gap-y-2"
        >
          {chips.map((chip) => (
            <Choice key={chip.key} id={chip.key} data-chip={chip.key}>
              <Word name={chip.name} /> {chip.from && <Word name={chip.from} dim />}{' '}
              {chip.count !== null && <span className="opacity-70">{chip.count}</span>}
            </Choice>
          ))}
        </ChoiceGroup>
      )}
    </section>
  );
}

/** A chip's name, or, `dim`, its maker's: one too long for its place ends in an ellipsis, whole on hover and over its view. */
const Word = ({ name, dim = false }: { name: string; dim?: boolean }) => (
  <span
    title={name}
    className={cn('inline-block max-w-48 truncate align-bottom font-mono normal-case @3xl/page:max-w-72', dim && 'max-w-32 opacity-70')}
  >
    {name}
  </span>
);

/**
 * The plate.
 * @param props.ins What the step takes.
 * @param props.outs What it hands out.
 * @param props.shown The key of the chip shown; null for none, or for a view of the page's own.
 */
export function WholePlate({ ins, outs, shown }: { ins: readonly PlateChip[]; outs: readonly PlateChip[]; shown: string | null }) {
  const navigate = useNavigate();
  const show = (chip: string) =>
    void navigate({
      to: '.',
      search: (prev: { chip?: string }) => setChip(prev, chip),
      replace: true,
      resetScroll: false,
    });
  return (
    <CutFrame lines className="min-w-0">
      <div data-step-plate className="grid min-w-0 grid-cols-1 @3xl/page:grid-cols-[minmax(0,2fr)_auto_minmax(0,3fr)]">
        <Side name="In" chips={ins} shown={shown} onShow={show} className="min-w-0 space-y-3 px-5 pt-4 pb-5" />
        <div aria-hidden="true" className="hidden items-center border-x border-outline-variant px-3 text-on-surface-variant @3xl/page:flex">
          <ArrowRight className="size-5" />
        </div>
        <Side
          name="Out"
          chips={outs}
          shown={shown}
          onShow={show}
          className="min-w-0 space-y-3 border-t border-outline-variant px-5 pt-4 pb-5 @3xl/page:border-t-0"
        />
      </div>
    </CutFrame>
  );
}
