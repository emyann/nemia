/**
 * What an upgrade asked at the version a factory's base holds is, read from the factory and the template as they are now: its settings
 * alone, nothing, or a template changed under its version (`sameVersionOf`), whether a `--set` moves a setting (`setsMove`), and whether
 * it is a switch onto another template (`switchOf`). `nemia factory upgrade`, its preview and `nemia factory resolve` judge by it.
 */
import { Effect } from 'effect';
import { sameParams } from '../applied/applied.verb.ts';
import { recordedDigest, type RenderedAt } from '../applied/rendered.verb.ts';
import { templateDigestOf, type Entry, type Status } from '../applied/applied.store.ts';
import { sameAccepts, sameAddOns } from '../applied/packages.ts';
import type { Factory, FactoryAddOn, TemplateAt } from '../factory.ts';
import { mergeBaseOf, sameVersionChange, type Switched } from './index.ts';

/**
 * What wanting `render`, at the version the base `base` holds, of the same template, asks (`sameVersionChange`): judged against the
 * template rendered with the settings `status` recorded, read again only where they are not `render`'s; none where it is another
 * version, a switch, or no status names the version.
 * @param at The template asked: its source, its pin and the starts it takes up.
 * @param status The factory's status, by the version, settings and add-ons its base was rendered with.
 * @param base The files of the base.
 * @param render The template rendered as asked.
 * @param switched The switch onto another template the upgrade is, where it is one.
 * @param addOns The add-ons asked.
 * @param moved Whether a `--set` gives a setting another value than the factory holds (`setsMove`).
 */
export const sameVersionOf = Effect.fn('sameVersionOf')(function* (
  at: TemplateAt,
  status: Status | undefined,
  base: readonly Entry[],
  render: RenderedAt,
  switched: Switched | undefined,
  addOns: readonly FactoryAddOn[],
  moved: boolean,
) {
  if (status === undefined || status.version !== render.version || switched !== undefined) return undefined;
  const [held, wanted] = [templateDigestOf(base), templateDigestOf(render.entries)];
  if (sameParams(status.params, render.params) && sameAddOns(status.addOns, addOns) && sameAccepts(status.accepts, at.accepts))
    return sameVersionChange({ base: held, recorded: wanted, wanted, moved });
  return sameVersionChange({ base: held, recorded: yield* recordedDigest(at, status, base, render), wanted, moved });
});

/**
 * Whether a `--set` gives a setting another value than the factory holds.
 * @param sets The `--set` words given, each `<key>=<value>`.
 * @param params The settings the template rendered with, those given among them, typed.
 * @param held The factory's own settings.
 */
export const setsMove = (sets: readonly string[], params: RenderedAt['params'], held: Factory['settings']) =>
  sets.some((set) => {
    const key = set.slice(0, set.indexOf('='));
    return params[key] !== held?.[key];
  });

/**
 * The switch an upgrade is, from the template its base holds to another, both by name; none where it is no switch.
 * @param status The factory's status, which names the template its base holds.
 * @param render The template rendered as asked.
 */
export const switchOf = (status: Status | undefined, render: RenderedAt) =>
  status?.template !== undefined && mergeBaseOf(status.template, render.name) === 'none'
    ? { from: status.template, to: render.name }
    : undefined;
