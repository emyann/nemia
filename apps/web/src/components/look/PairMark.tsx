/** The mark of a pair, a before and an after: two small upright bars, the first quiet and the second in ink. Silent to a screen reader. */
export function PairMark() {
  return (
    <span aria-hidden="true" data-pair-mark className="inline-flex gap-px">
      <span className="h-2 w-[5px] bg-on-surface-variant" />
      <span className="h-2 w-[5px] bg-on-surface" />
    </span>
  );
}
