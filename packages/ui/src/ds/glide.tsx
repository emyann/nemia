"use client";

/**
 * How the kit uses Motion, and the only file that imports it.
 *
 * CSS animates what an element looks like, not a change of its place in the
 * layout: when a chip is removed, the others jump. What changes place glides
 * with Motion instead, in one of two kinds of set. In a **set whose children
 * make room** (chips), any change of a child's place glides:
 *
 *   <GlideSet className={glideBounce}>        the set's box
 *     <GlideChildren>{children}</GlideChildren>   a removed child leaves
 *   </GlideSet>
 *
 * and in each child, `useGliding` (a React Aria component's `render`) or
 * `<GlidePart>`. Outside a set both draw the plain element.
 *
 * In a **set of rows** (a list, a table, a tree), only another order of the
 * same rows glides, or a level that opens or closes:
 *
 *   <GlideRows tag="div" rows={keys} expanded={open} className={glideRows}>
 *
 * with `<GlideRow>` in each row, and `GlideChildren` around the rows of a set
 * where a closed level's leave. A chip in a row stays its own set's.
 *
 * - **Loading.** Motion's light form (`m`) comes with the page and its
 *   features after it (`glide-features.ts`). Until they are there, or if they
 *   never are, a child is at its place and one that is removed goes at once.
 * - **Timing.** It is the theme's, never a number here: four variables on the
 *   set's box (`--glide-time`, `--glide-ease`, `--leave-time`,
 *   `--leave-ease`), read as each move starts. A set brings its own as
 *   classes, like `glideBounce` or `glideRows`. A Motion spring would not
 *   follow a theme that writes a flat curve.
 * - **Reduced motion.** Those classes are under `motion-safe:`. With reduced
 *   motion the variables have no value, and no value is drawn at once: fades
 *   too, and from the next move when the setting changes on a drawn page.
 * - **Only the place moves.** `layout="position"`: a child that changes size
 *   has its new size at once, since scaling it would stretch its text.
 */
import {
  AnimatePresence,
  LazyMotion,
  MotionContext,
  type HTMLMotionProps,
  type Transition,
  useComposedRefs,
} from "motion/react";
import * as m from "motion/react-m";
import {
  Children,
  type ComponentProps,
  createContext,
  isValidElement,
  type JSX,
  type ReactNode,
  type SyntheticEvent,
  useContext,
  useMemo,
  useState,
} from "react";

/** A set whose children bounce as they make room, and fade as they leave. */
export const glideBounce = [
  "motion-safe:[--glide-time:var(--md3-duration-medium-3)]",
  "motion-safe:[--glide-ease:var(--md-sys-motion-easing-expressive-fast-spatial)]",
  "motion-safe:[--leave-time:var(--md3-duration-short-4)]",
  "motion-safe:[--leave-ease:var(--md-sys-motion-easing-emphasized-accelerate)]",
].join(" ");

/** A set of rows: they glide without a bounce, and a closed level's fade.
    `data-glides` is on the box only from a change that may move its rows to
    the next that may not, so every other change is drawn at once. */
export const glideRows = [
  "motion-safe:data-glides:[--glide-time:var(--md3-duration-medium-2)]",
  "motion-safe:data-glides:[--glide-ease:var(--md-sys-motion-easing-emphasized-decelerate)]",
  "motion-safe:data-glides:[--leave-time:var(--md3-duration-short-4)]",
  "motion-safe:data-glides:[--leave-ease:var(--md-sys-motion-easing-emphasized-accelerate)]",
].join(" ");

/** Above this many rows, before or after, a change is drawn at once:
    measuring them all would hold the page up (docs/design-decisions.md). */
const MOST_ROWS = 50;

const loadFeatures = () => import("./glide-features").then((f) => f.default);

const seconds = (time: string) =>
  (parseFloat(time) || 0) / (time.endsWith("ms") ? 1000 : 1);

/** Motion takes a bezier's four numbers. Any other curve is drawn linear. */
function easeOf(curve: string) {
  const [x1, y1, x2, y2, ...more] =
    /^cubic-bezier\((.*)\)$/.exec(curve)?.[1]?.split(",").map(Number) ?? [];
  return y2 === undefined || more.length
    ? ("linear" as const)
    : ([x1!, y1!, x2!, y2] as const);
}

/** Read from the set's box when Motion asks, which is as a move starts:
    never while React renders, and always the theme drawn now. */
function timing(box: () => Element | null, of: "glide" | "leave") {
  const read = (name: string) => {
    const el = box();
    return el
      ? getComputedStyle(el).getPropertyValue(`--${of}-${name}`).trim()
      : "";
  };
  return {
    get type() {
      return read("time") ? "tween" : false;
    },
    get duration() {
      return seconds(read("time"));
    },
    get ease() {
      return easeOf(read("ease"));
    },
  } as Transition;
}

type Timing = { glide: Transition; leave: Transition };

/** A set's timings, and the ref that gives them its box. */
function newTiming() {
  let box: Element | null = null;
  const boxOf = () => box;
  return {
    ref: (el: Element | null) => void (box = el),
    glide: timing(boxOf, "glide"),
    leave: timing(boxOf, "leave"),
  };
}

const SetTiming = createContext<Timing | null>(null);

/** The set of rows around a row. `change` is new at each change that may move
    the rows, and they are measured then only. It comes by context because
    React Aria keeps the rows it has drawn, and renders none again when their
    order alone changes. */
const RowsTiming = createContext<(Timing & { change: number }) | null>(null);

/** How often the rows around have changed, whether they glide or not. A chip
    set in a row reads it to be measured again with them: React Aria may draw
    the chips again and not their set, and they would glide after the row. */
const RowsMoved = createContext(0);

/** DOM events whose names Motion takes for its own: heard in the capture
    phase instead, they still reach whoever asked for them. */
const TAKEN = ["onAnimationStart", "onDrag", "onDragStart", "onDragEnd"] as const;

type Handler = (event: SyntheticEvent) => void;

function domProps<
  Tag extends "div" | "button" | "a" | "span" | "table" | "tr",
>(props: JSX.IntrinsicElements[Tag]) {
  const own: Record<string, unknown> = { ...props };
  for (const name of TAKEN) {
    const heard = own[name] as Handler | undefined;
    if (!heard) continue;
    // One that is there already is heard first, as it would be: React Aria
    // gives a row that is dragged both.
    const first = own[`${name}Capture`] as Handler | undefined;
    own[`${name}Capture`] = first
      ? (event: SyntheticEvent) => {
          first(event);
          heard(event);
        }
      : heard;
    delete own[name];
  }
  return own as HTMLMotionProps<Tag>;
}

/**
 * The box of a set. Its own place is laid out by Motion too, and changes at
 * once: a child then glides relative to the box, and stays still in it when
 * the page around it moves. (Motion's `layoutRoot` says the same, and makes a
 * child that renders again during its glide jump.)
 *
 * It must be positioned (`relative`), since a child that leaves is placed
 * against it.
 */
export function GlideSet({ ref, ...props }: ComponentProps<"div">) {
  const [set] = useState(newTiming);
  useContext(RowsMoved);
  const composed = useComposedRefs<HTMLDivElement>(set.ref, ref ?? null);
  return (
    <LazyMotion features={loadFeatures} strict>
      <SetTiming.Provider value={set}>
        <m.div
          {...domProps<"div">(props)}
          ref={composed}
          layout="position"
          transition={{ type: false }}
        />
      </SetTiming.Provider>
    </LazyMotion>
  );
}

/** Takes no ref, on purpose. Motion lifts out of the flow what a child's ref
    reaches, which may be a part inside it, and throws on a fragment. With no
    ref it lifts the child's outermost Motion element. */
const Kept = ({ children }: { children?: ReactNode }) => <>{children}</>;

/** A set's children, of either kind: one that is removed stays until it has
    faded, inert and out of the flow. Only a direct child can leave. */
export function GlideChildren({ children }: { children?: ReactNode }) {
  const inChips = useContext(SetTiming) !== null;
  const inRows = useContext(RowsTiming) !== null;
  if (!inChips && !inRows) return children;
  return (
    <AnimatePresence initial={false} mode="popLayout">
      {Children.toArray(children).map((child, i) => (
        <Kept key={isValidElement(child) ? child.key : i}>{child}</Kept>
      ))}
    </AnimatePresence>
  );
}

const parts = { button: m.button, a: m.a, span: m.span };
type PartTag = keyof typeof parts;

/** An element that glides to its new place in the set around it. */
export function GlidePart<Tag extends PartTag>({
  tag,
  ...props
}: { tag: Tag } & JSX.IntrinsicElements[Tag]) {
  const set = useContext(SetTiming);
  const dom = props as JSX.IntrinsicElements["button"];
  if (!set) {
    const Plain = tag as "button";
    return <Plain {...dom} />;
  }
  const Part = parts[tag] as typeof m.button;
  return (
    <Part
      {...domProps<"button">(dom)}
      layout="position"
      // `default` is the fade's: also of one put back while it leaves.
      transition={{ layout: set.glide, default: set.leave }}
      exit={{ opacity: 0, transition: set.leave }}
    />
  );
}

/**
 * The `render` of a React Aria component that glides in the set around it. A
 * `render` of the caller's own is kept, and that one does not glide.
 *
 *   <Button {...props} render={useGliding("button", props.render)} />
 */
export function useGliding<Tag extends PartTag, Render = undefined>(
  tag: Tag,
  own?: Render,
) {
  const inSet = useContext(SetTiming) !== null;
  if (own || !inSet) return own;
  return (props: JSX.IntrinsicElements[Tag]) => (
    <GlidePart {...props} tag={tag} />
  );
}

type RowKey = string | number;

const sameOrder = (a: readonly RowKey[], b: readonly RowKey[]) =>
  a.length === b.length && a.every((key, i) => key === b[i]);

/** Whether the rows may glide from what the set last drew to this, and how
    many times they could. Worked out as the set renders, since Motion measures
    the rows' old places in the commit that moves them. */
function useChange(rows: readonly RowKey[], expanded: string) {
  const [last, setLast] = useState({
    rows,
    expanded,
    moves: 0,
    change: 0,
    glides: false,
  });
  const opens = last.expanded !== expanded;
  if (!opens && sameOrder(last.rows, rows)) return last;
  const before = new Set(last.rows);
  const reordered =
    rows.length === last.rows.length && rows.every((key) => before.has(key));
  const glides =
    (opens || reordered) && Math.max(rows.length, last.rows.length) <= MOST_ROWS;
  const next = {
    rows,
    expanded,
    moves: last.moves + 1,
    change: last.change + (glides ? 1 : 0),
    glides,
  };
  setLast(next);
  return next;
}

const boxes = { div: m.div, table: m.table };

/**
 * The box of a set of rows, the collection's own element. `rows` is the keys
 * of the rows it draws, in order, and `expanded` says which levels are open,
 * the same string for the same levels. It is positioned where rows leave.
 */
export function GlideRows<Tag extends keyof typeof boxes>({
  tag,
  rows,
  expanded = "",
  ref,
  ...props
}: {
  tag: Tag;
  rows: readonly RowKey[];
  expanded?: string;
} & JSX.IntrinsicElements[Tag]) {
  const [timing] = useState(newTiming);
  const { moves, change, glides } = useChange(rows, expanded);
  const set = useMemo(() => ({ ...timing, change }), [timing, change]);
  const composed = useComposedRefs<HTMLDivElement>(
    timing.ref,
    (ref ?? null),
  );
  const Box = boxes[tag] as typeof m.div;
  return (
    <LazyMotion features={loadFeatures} strict>
      <RowsMoved.Provider value={moves}>
        <RowsTiming.Provider value={set}>
          <Box
            {...domProps<"div">(props)}
            ref={composed}
            data-glides={glides ? "" : undefined}
            layout="position"
            layoutScroll
            layoutDependency={change}
            transition={{ type: false }}
          />
        </RowsTiming.Provider>
      </RowsMoved.Provider>
    </LazyMotion>
  );
}

const rowParts = { div: m.div, tr: m.tr };

/** What a row holds is told of no Motion element around it. A chip in a row
    then goes where its row goes, as any content does: told of the row, Motion
    would hold it still on the page while the row glides. */
const NONE_AROUND = {};

/** A row's element, which glides in the set of rows around it. */
export function GlideRow<Tag extends keyof typeof rowParts>({
  tag,
  ...props
}: { tag: Tag } & JSX.IntrinsicElements[Tag]) {
  const set = useContext(RowsTiming);
  const dom = props as JSX.IntrinsicElements["div"];
  if (!set) {
    const Plain = tag as "div";
    return <Plain {...dom} />;
  }
  const Part = rowParts[tag] as typeof m.div;
  return (
    <Part
      {...domProps<"div">(dom)}
      layout="position"
      layoutDependency={set.change}
      transition={{ layout: set.glide, default: set.leave }}
      exit={{ opacity: 0, transition: set.leave }}
    >
      <MotionContext.Provider value={NONE_AROUND}>
        {dom.children}
      </MotionContext.Provider>
    </Part>
  );
}
