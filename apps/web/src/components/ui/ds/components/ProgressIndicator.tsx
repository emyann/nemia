"use client";

import { type ReactNode } from "react";
import {
  Label,
  ProgressBar as AriaProgressBar,
  type ProgressBarProps as AriaProgressBarProps,
} from "react-aria-components";

import { composeTailwindRenderProps } from "../render-props";
import { tv } from "../utils";

const styles = tv({
  slots: {
    base: "flex w-full flex-col gap-2",
    header: "flex items-baseline justify-between gap-2",
    label: "text-label-large font-label-large text-on-surface",
    value: "text-label-medium font-label-medium text-on-surface-variant tabular-nums",
    // Mirrored whole in a right-to-left page, as the guidelines ask of the
    // line and not of the circle: everything inside is placed from the left.
    track: "relative w-full rtl:-scale-x-100",
    activeIndicator:
      "absolute inset-y-0 left-0 rounded-shape-full bg-primary transition-[width] motion-reduce:transition-none duration-medium-2 ease-standard",
    remainingTrack:
      "absolute inset-y-0 rounded-shape-full bg-secondary-container",
    stopIndicator:
      "absolute top-1/2 right-0 -translate-y-1/2 rounded-shape-full bg-primary",
    circle: "shrink-0",
  },
  variants: {
    variant: {
      linear: {},
      circular: { base: "inline-flex w-auto flex-col items-center" },
    },
    shape: {
      flat: { track: "overflow-hidden rounded-shape-full" },
      // The wave is taller than the track, so each part clips itself.
      wavy: {
        activeIndicator: "overflow-hidden rounded-none bg-transparent",
      },
    },
  },
  defaultVariants: { variant: "linear", shape: "flat" },
});

/** The one keyframe the kit cannot express in Tailwind's own utilities.
    Rendered with `href` + `precedence` so React hoists it into `<head>` and
    emits it once however many indicators are on the page. */
const SWEEP_STYLE = `
@keyframes md3-progress-linear-sweep {
  from { transform: translateX(-100%); }
  to   { transform: translateX(400%); }
}
.md3-progress-linear-sweep {
  animation: md3-progress-linear-sweep 1500ms
    var(--md-sys-motion-easing-standard, cubic-bezier(0.2, 0, 0, 1)) infinite;
}
@media (prefers-reduced-motion: reduce) {
  .md3-progress-linear-sweep { animation: none; width: 100%; }
}
`;

/** MD3 baseline: 4dp track and active-indicator thickness. */
const THICKNESS = 4;
/** MD3 baseline: 4dp between the active indicator and the track. */
const GAP = 4;
/** MD3 baseline: a 40dp circle. */
const CIRCLE_SIZE = 40;
/** The share of the circumference the indeterminate arc occupies. */
const ARC = 0.25;
/** The share of the track the indeterminate linear segment occupies. */
const SEGMENT = 0.25;

/** Material's measures of the wavy form, in dp, in this one place. A wave's
    amplitude is from its middle to its peak, and its wavelength from one peak
    to the next. */
const WAVE = {
  linear: {
    amplitude: 3,
    wavelength: 40,
    indeterminateWavelength: 20,
  },
  /** At the default `size`; the wave scales with the circle. */
  circular: { size: 48, amplitude: 1.6, wavelength: 15 },
};
/** How far the line's wave is drawn, in px: past any bar's width. */
const WAVE_REACH = 5120;
/** The straight pieces one wave is drawn with, on the line and on the circle:
    enough to look round. Not curves: a browser measures a dash along a curve
    by a few chords of its own, and the error adds up over a long line until
    the round end is cut off. Along straight pieces the length is exact. */
const PIECES = 16;

/** The line's wave, piece by piece, and its length over its width. */
function lineWave(wavelength: number, reach: number) {
  const dx = wavelength / PIECES;
  // Up first, in steps from one height to the next.
  const y = (i: number) =>
    -WAVE.linear.amplitude * Math.sin((2 * Math.PI * i) / PIECES);
  const steps = Array.from({ length: PIECES }, (_, i) =>
    Number((y(i + 1) - y(i)).toFixed(2)),
  );
  return {
    path: steps
      .map((dy) => `${dx} ${dy} `)
      .join("")
      .repeat(Math.ceil(reach / wavelength)),
    perWidth:
      steps.reduce((sum, dy) => sum + Math.hypot(dx, dy), 0) / wavelength,
  };
}
const LINE_WAVE = lineWave(WAVE.linear.wavelength, WAVE_REACH);
/** Only as long as the segment that sweeps. */
const SWEEPING_WAVE = lineWave(
  WAVE.linear.indeterminateWavelength,
  WAVE_REACH * SEGMENT,
);

export type ProgressIndicatorProps = Omit<AriaProgressBarProps, "children"> & {
  /** `linear` (default) fills the width it is given; `circular` is a ring. */
  variant?: "linear" | "circular";
  /** The active indicator's shape: `flat` (default), or `wavy`, Material 3
      Expressive's wave. */
  shape?: "flat" | "wavy";
  /** A visible label. Prefer it over `aria-label` where there is room — the
      spec asks the label to name what is loading. */
  label?: ReactNode;
  /** Show the formatted value beside the label (determinate linear only). */
  showValue?: boolean;
  /** Circle diameter in px. Spec range 24–240; default 40, or 48 when
      `wavy`. Circular only. */
  size?: number;
  /** Track and active-indicator thickness in px; default 4. */
  thickness?: number;
  className?: string;
};

/**
 * Progress indicators — the linear bar and the circular ring, each determinate
 * or indeterminate, on React Aria's `ProgressBar` so the `progressbar` role,
 * `aria-valuenow` / `aria-valuetext` and the locale-formatted value label come
 * from the behaviour layer.
 *
 *   <ProgressIndicator label="Uploading menu" value={62} showValue />
 *   <ProgressIndicator label="Loading activity" isIndeterminate />
 *   <ProgressIndicator variant="circular" label="Saving" value={40} />
 *   <ProgressIndicator variant="circular" aria-label="Loading" isIndeterminate size={24} />
 *   <ProgressIndicator shape="wavy" label="Uploading menu" value={62} />
 *
 * Spec: https://m3.material.io/components/progress-indicators/overview ·
 * .../specs · .../guidelines · .../accessibility
 *
 * Anatomy is the spec's three parts — active indicator, track, stop indicator.
 * The active indicator and the stop indicator are `primary`
 * (`md.comp.progress-indicator.active-indicator.color`,
 * `…stop-indicator.color`), the track is `secondary-container`
 * (`…track.color`), and every end is `rounded-shape-full`
 * (`…active-indicator.shape` = circular). Defaults are the baseline tokens:
 * 4dp thickness (`…linear.track.thickness`, `…circular.active-indicator.
 * thickness`), a 4dp gap between the active indicator and the track
 * (`…track-active-indicator-space`), a 4dp stop indicator flush with the
 * trailing end (`…linear.stop-indicator.size`, trailing space 0dp), and a 40dp
 * circle (`…circular.size`). `size` and `thickness` are props because the spec
 * makes both configurable — circles range 24–240dp — so a 20dp spinner fits
 * inside a button and a 240dp one fits a desktop empty state.
 *
 * The **stop indicator** is drawn on the determinate linear indicator only, as
 * the spec requires: it marks the end of the track, and it is not used for
 * indeterminate or circular indicators.
 *
 * Accessibility: this is a visual cue, so it needs a name that says what is
 * loading — "Loading news article", not "Loading". Pass `label` for a visible
 * one (a React Aria `Label`, wired through `aria-labelledby`) or `aria-label`
 * when the surrounding copy already says it. Without either, the role has no
 * accessible name and axe fails the story.
 *
 * **Wavy** (`shape="wavy"`) is the expressive form of all four, with Material's
 * measures: on the line an amplitude of 3dp and a wavelength of 40dp, or 20dp
 * with no known value (`…linear.active-indicator.wave.amplitude`,
 * `.wavelength`, `…linear.indeterminate.active-indicator.wave.wavelength`), so
 * the line is 10dp high at 4dp thick and 14dp at 8dp
 * (`…linear.with-wave.height`); on the circle 1.6dp and 15dp at its default of
 * 48dp (`…circular.with-wave.size`), and in proportion at any other `size`.
 * The track stays flat. Keep a very small circle, as in a button, `flat`: the
 * guidelines note the wave is hard to see there.
 *
 * Right to left, the line fills from the right; the circle is not mirrored.
 *
 * Deviations from the spec. The first keeps the kit's motion rule, the second
 * keeps the wave one still shape, and the last two keep the component one file
 * that carries its own motion:
 *
 * - **With a known value the wave stands still**, where Material's Compose
 *   moves it by one wavelength a second: only an indicator with no value may
 *   repeat.
 * - **The wave keeps its height at every value**, where Compose flattens it at
 *   10 % and under and at 95 % and over.
 * - **The indeterminate circle rotates at a constant sweep angle** instead of
 *   growing and shrinking as it turns. The grow/shrink cycle needs keyframes
 *   parameterised by each instance's circumference; a constant arc on
 *   Tailwind's own `animate-spin` reads the same and costs no CSS.
 * - **The indeterminate linear sweep is one segment**, not the spec's two, and
 *   it is the one thing here that needs a keyframe. It ships as a `<style>`
 *   element inside this file rather than a token or a dependency, so a copied
 *   component carries its own motion; React de-duplicates it by `href`, so a
 *   page with twenty progress bars still emits one rule. Both animations
 *   respect `prefers-reduced-motion`.
 */
export function ProgressIndicator({
  variant = "linear",
  shape = "flat",
  label,
  showValue = false,
  size = shape === "wavy" ? WAVE.circular.size : CIRCLE_SIZE,
  thickness = THICKNESS,
  className,
  ...props
}: ProgressIndicatorProps) {
  const s = styles({ variant, shape });
  const Ring = shape === "wavy" ? WavyCircle : Circle;
  const Line = shape === "wavy" ? WavyBar : Bar;

  return (
    <AriaProgressBar
      data-slot="progress-indicator"
      data-variant={variant}
      data-shape={shape}
      {...props}
      className={composeTailwindRenderProps(className, s.base())}
    >
      {({ percentage, valueText, isIndeterminate }) => (
        <>
          <style href="md3-progress-indicator" precedence="medium">
            {SWEEP_STYLE}
          </style>
          {variant === "circular" ? (
            <>
              <Ring
                size={size}
                thickness={thickness}
                percentage={isIndeterminate ? undefined : (percentage ?? 0)}
              />
              {label ? <Label className={s.label()}>{label}</Label> : null}
            </>
          ) : (
            <>
              {(label || (showValue && !isIndeterminate)) && (
                <div className={s.header()}>
                  {label ? (
                    <Label className={s.label()}>{label}</Label>
                  ) : (
                    <span />
                  )}
                  {showValue && !isIndeterminate && (
                    <span className={s.value()}>{valueText}</span>
                  )}
                </div>
              )}
              <Line
                classes={s}
                thickness={thickness}
                percentage={isIndeterminate ? undefined : (percentage ?? 0)}
              />
            </>
          )}
        </>
      )}
    </AriaProgressBar>
  );
}

/** The linear track: active indicator, a 4dp gap, the remaining track, and —
    determinate only — the stop indicator flush with the trailing end. */
function Bar({
  classes,
  thickness,
  percentage,
}: {
  classes: ReturnType<typeof styles>;
  thickness: number;
  percentage: number | undefined;
}) {
  const indeterminate = percentage === undefined;

  return (
    <div
      data-slot="progress-track"
      className={classes.track({
        className: indeterminate ? "bg-secondary-container" : undefined,
      })}
      style={{ height: thickness }}
    >
      {indeterminate ? (
        <div
          data-slot="progress-active-indicator"
          className={classes.activeIndicator({
            className: "md3-progress-linear-sweep transition-none",
          })}
          style={{ width: `${SEGMENT * 100}%` }}
        />
      ) : (
        <>
          <div
            data-slot="progress-active-indicator"
            className={classes.activeIndicator()}
            style={{ width: `${percentage}%` }}
          />
          <div
            data-slot="progress-remaining-track"
            className={classes.remainingTrack()}
            // The 4dp gap only exists once there is an active indicator to be
            // separated from; at 0 % the track runs edge to edge.
            style={{
              left: percentage > 0 ? `calc(${percentage}% + ${GAP}px)` : 0,
              right: 0,
            }}
          />
          <div
            data-slot="progress-stop-indicator"
            className={classes.stopIndicator()}
            style={{ height: thickness, width: thickness }}
          />
        </>
      )}
    </div>
  );
}

/** The wavy line: the flat line's parts, with the active indicator a box that
    is as wide as the value and shows the wave inside it. */
function WavyBar({
  classes,
  thickness,
  percentage,
}: {
  classes: ReturnType<typeof styles>;
  thickness: number;
  percentage: number | undefined;
}) {
  const height = thickness + WAVE.linear.amplitude * 2;

  if (percentage === undefined) {
    // The track and the wave are clipped apart, the one to its own height and
    // round ends, so each has a box on the same sweep: they keep step.
    const sweeping = { width: `${SEGMENT * 100}%` };
    const sweep = "md3-progress-linear-sweep absolute inset-y-0 left-0";
    return (
      <div
        data-slot="progress-track"
        className={classes.track()}
        style={{ height }}
      >
        <div
          className="absolute inset-x-0 top-1/2 -translate-y-1/2 overflow-hidden rounded-shape-full"
          style={{ height: thickness }}
        >
          <div className={sweep} style={sweeping}>
            {/* Each piece is longer than the whole track, whose ends cut it. */}
            <div
              data-slot="progress-remaining-track"
              className={classes.remainingTrack()}
              style={{ right: `calc(100% + ${GAP}px)`, width: "500%" }}
            />
            <div
              data-slot="progress-remaining-track"
              className={classes.remainingTrack()}
              style={{ left: `calc(100% + ${GAP}px)`, width: "500%" }}
            />
          </div>
        </div>
        <div className="absolute inset-0 overflow-hidden">
          <div
            data-slot="progress-active-indicator"
            className={sweep}
            style={sweeping}
          >
            <LineWave thickness={thickness} wave={SWEEPING_WAVE} />
          </div>
        </div>
      </div>
    );
  }

  // Never narrower than a dot, so the first percent shows.
  const width = percentage > 0 ? `max(${percentage}%, ${thickness}px)` : "0%";
  return (
    <div
      data-slot="progress-track"
      className={classes.track()}
      style={{ height }}
    >
      <div
        data-slot="progress-active-indicator"
        className={classes.activeIndicator()}
        style={{ width }}
      >
        <LineWave thickness={thickness} wave={LINE_WAVE} />
      </div>
      <div
        data-slot="progress-remaining-track"
        className={classes.remainingTrack({
          className:
            "inset-y-auto top-1/2 -translate-y-1/2 overflow-hidden",
        })}
        style={{
          height: thickness,
          left: percentage > 0 ? `calc(${width} + ${GAP}px)` : 0,
          right: 0,
        }}
      >
        {/* Inside the track, so it is cut away as the track runs out. */}
        <div
          data-slot="progress-stop-indicator"
          className={classes.stopIndicator()}
          style={{ height: thickness, width: thickness }}
        />
      </div>
    </div>
  );
}

/** A wave as wide as the box it is in, with round ends, at any width and with
    no measuring: its path is longer than any bar, and a dash cuts it. */
function LineWave({
  thickness,
  wave: { path, perWidth },
}: {
  thickness: number;
  wave: ReturnType<typeof lineWave>;
}) {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      className="absolute top-1/2 left-0 h-px w-full overflow-visible"
    >
      <path
        d={`M${thickness / 2} 0l${path}`}
        className="stroke-primary"
        strokeWidth={thickness}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          // A percentage of a dash is of the viewport's diagonal over √2,
          // which in a box 1px high is its width over √2. The dash leaves the
          // two round ends their room, and half a pixel more keeps the last
          // one inside the box. A browser that takes no percentage here draws
          // the wave whole, and the box cuts it straight at the same value.
          strokeDasharray: `calc(${(100 * Math.SQRT2 * perWidth).toFixed(3)}% - ${(thickness * perWidth + 0.5).toFixed(3)}px) 99999px`,
        }}
      />
    </svg>
  );
}

/** The circular ring. The `-90°` turn lives on a `<g>` rather than the `<svg>`
    so `animate-spin` owns the element's own transform. */
function Circle({
  size,
  thickness,
  percentage,
}: {
  size: number;
  thickness: number;
  percentage: number | undefined;
}) {
  const indeterminate = percentage === undefined;
  const center = size / 2;
  const radius = Math.max((size - thickness) / 2, 0);
  const circumference = 2 * Math.PI * radius;

  const activeLength = indeterminate
    ? circumference * ARC
    : (circumference * percentage) / 100;
  // The same 4dp track/active-indicator space as the linear bar, taken off
  // both ends of the remaining arc.
  const trackLength = Math.max(circumference - activeLength - GAP * 2, 0);

  return (
    <svg
      data-slot="progress-circle"
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      fill="none"
      aria-hidden="true"
      className={
        indeterminate ? "shrink-0 animate-spin motion-reduce:animate-none" : "shrink-0"
      }
    >
      <g transform={`rotate(-90 ${center} ${center})`}>
        {!indeterminate && (
          <circle
            data-slot="progress-remaining-track"
            cx={center}
            cy={center}
            r={radius}
            className="stroke-secondary-container"
            strokeWidth={thickness}
            strokeLinecap="round"
            strokeDasharray={`${trackLength} ${Math.max(circumference - trackLength, 0)}`}
            strokeDashoffset={-(activeLength + GAP)}
          />
        )}
        <circle
          data-slot="progress-active-indicator"
          cx={center}
          cy={center}
          r={radius}
          className="stroke-primary"
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={`${activeLength} ${Math.max(circumference - activeLength, 0)}`}
        />
      </g>
    </svg>
  );
}

/** How many waves go round the circle: Material's wavelength at its default
    size, and the same number at every size, so the proportions hold. */
const CIRCLE_WAVES = Math.round(
  (2 *
    Math.PI *
    (WAVE.circular.size / 2 - THICKNESS / 2 - WAVE.circular.amplitude)) /
    WAVE.circular.wavelength,
);

/** The wavy ring: the wave closes on itself, and a dash cuts it at the value.
    Lengths along both rings are in percent (`pathLength`). */
function WavyCircle({
  size,
  thickness,
  percentage,
}: {
  size: number;
  thickness: number;
  percentage: number | undefined;
}) {
  const indeterminate = percentage === undefined;
  const center = size / 2;
  const amplitude = (WAVE.circular.amplitude * size) / WAVE.circular.size;
  const radius = Math.max(center - thickness / 2 - amplitude, 0);

  // Clockwise from the top.
  const points = Array.from({ length: CIRCLE_WAVES * PIECES }, (_, i) => {
    const angle = (2 * Math.PI * i) / (CIRCLE_WAVES * PIECES);
    const r = radius + amplitude * Math.cos(CIRCLE_WAVES * angle);
    return `${(center + r * Math.sin(angle)).toFixed(2)} ${(center - r * Math.cos(angle)).toFixed(2)}`;
  });

  const active = indeterminate ? ARC * 100 : percentage;
  // Between the round ends, which each reach half a thickness further.
  const gap =
    active > 0 && radius > 0
      ? ((GAP + thickness) / (2 * Math.PI * radius)) * 100
      : 0;
  const track = 100 - active - gap * 2;

  return (
    <svg
      data-slot="progress-circle"
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      fill="none"
      aria-hidden="true"
      className={
        indeterminate ? "shrink-0 animate-spin motion-reduce:animate-none" : "shrink-0"
      }
    >
      {!indeterminate && track > 0 && (
        <circle
          data-slot="progress-remaining-track"
          cx={center}
          cy={center}
          r={radius}
          pathLength={100}
          transform={`rotate(-90 ${center} ${center})`}
          className="stroke-secondary-container"
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={`${track} 100`}
          strokeDashoffset={-(active + gap)}
        />
      )}
      {active > 0 && (
        <path
          data-slot="progress-active-indicator"
          d={`M${points.join("L")}Z`}
          pathLength={100}
          className="stroke-primary"
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={`${active} 100`}
        />
      )}
    </svg>
  );
}

export default ProgressIndicator;
