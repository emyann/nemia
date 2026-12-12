import { useLayoutEffect, useRef, useState } from 'react';
import { Body as Text, Button } from '@/components/ui/ds';
import { Markdown } from '../markdown/Markdown';

/** How many lines of the body show while it is folded. */
const FOLDED_LINES = 3;

/**
 * How far down the box `el` the `lines`th line of its text ends, in pixels: the line boxes of its text, those that overlap one line, the
 * bottom of the last of the first `lines`. None where the text is shorter.
 */
const endOfLine = (el: HTMLElement, lines: number) => {
  const range = document.createRange();
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const top = el.getBoundingClientRect().top;
  const boxes: DOMRect[] = [];
  for (let text = walk.nextNode(); text; text = walk.nextNode()) {
    range.selectNodeContents(text);
    boxes.push(...range.getClientRects());
  }
  boxes.sort((a, b) => a.top - b.top);
  const rows: Array<{ top: number; bottom: number }> = [];
  for (const box of boxes) {
    const last = rows.at(-1);
    if (last && box.top < last.bottom - 2) last.bottom = Math.max(last.bottom, box.bottom);
    else rows.push({ top: box.top, bottom: box.bottom });
  }
  const row = rows.at(lines - 1);
  return row === undefined ? null : row.bottom - top;
};

/**
 * The body as the markdown it is written in, folded to whole lines (three) with Read more, which shows the whole and turns to Show less;
 * the press is there only where the body is longer than that. Nothing where the workflow has none.
 * @param props.text The body's markdown, none where the workflow has none.
 */
export function Body({ text }: { text: string | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [unfolded, setUnfolded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    let width = -1;
    const fold = () => {
      el.style.maxHeight = '';
      if (unfolded) return;
      const end = endOfLine(el, FOLDED_LINES);
      const cut = end !== null && el.scrollHeight > end + 1;
      if (cut) el.style.maxHeight = `${Math.ceil(end)}px`;
      setOverflows(cut);
    };
    fold();
    let height = -1;
    const watch = new ResizeObserver(() => {
      const inner = el.firstElementChild?.getBoundingClientRect().height ?? 0;
      if (el.clientWidth === width && inner === height) return;
      width = el.clientWidth;
      height = inner;
      fold();
    });
    watch.observe(el);
    if (el.firstElementChild) watch.observe(el.firstElementChild);
    return () => watch.disconnect();
  }, [text, unfolded]);
  if (!text?.trim()) return null;
  return (
    <section aria-label="About" className="space-y-1">
      <div ref={box} data-body className="overflow-hidden">
        <Text size="medium" component="div" className="contents">
          <Markdown>{text}</Markdown>
        </Text>
      </div>
      {(overflows || unfolded) && (
        <Button variant="text" size="xsmall" className="-ml-3" aria-expanded={unfolded} onPress={() => setUnfolded(!unfolded)}>
          {unfolded ? 'Show less' : 'Read more'}
        </Button>
      )}
    </section>
  );
}
