/** What the stories of a wait's conditions share, wide and narrow: the part in a view of its width, and what each state's play reads. */
import { expect, within } from 'storybook/test';
import { Conditions } from '@/components/catalog';
import { conditionsTold, type ConditionName } from './fixtures/nodes';
import { contextOf } from './fixtures/viewContext';

/** What a story draws: the conditions waited on, by their names, and the width of their view. */
export type ConditionsArgs = { names: readonly ConditionName[]; width: number };

/** The part, in a view `width` pixels wide. */
export const ConditionsAt = ({ names, width }: ConditionsArgs) => (
  <div data-box className="@container/view" style={{ width }}>
    <Conditions context={contextOf({ data: conditionsTold(names) })} />
  </div>
);

type Play = (at: { canvasElement: HTMLElement }) => Promise<void>;

/** Refuses a list wider than its view. */
const fits = async (canvas: HTMLElement) => {
  const box = canvas.querySelector('[data-box]')!;
  await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
};

/** The tag of each condition, with its tone. */
const tagged = (canvas: HTMLElement) =>
  [...canvas.querySelectorAll<HTMLElement>('[data-condition-tag]')].map((tag) => `${tag.dataset.conditionTag} ${tag.dataset.tone}`);

/** Every condition met. */
const met: Play = async ({ canvasElement }) => {
  await expect(tagged(canvasElement)).toEqual(['Free good', 'Passed good', 'Released good']);
  await fits(canvasElement);
};

/** A condition nothing is written for: its tag, and neither words nor a time. */
const notWritten: Play = async ({ canvasElement }) => {
  const row = canvasElement.querySelector('[data-condition-row="announced"]')!;
  await expect(row.querySelector('[data-tone="unwritten"]')).not.toBeNull();
  await expect(row.querySelector('time, [data-condition-message]')).toBeNull();
  await fits(canvasElement);
};

/** A condition that failed: its fixes by name, and nothing to press. */
const failed: Play = async ({ canvasElement }) => {
  await expect(tagged(canvasElement)).toEqual(['Free good', 'Refused bad']);
  await expect(canvasElement.querySelector('[data-condition-fixes]')).toHaveTextContent('Check again, Set the label and check again');
  await expect(canvasElement.querySelector('button'), 'a fix is pressed where the page asks for it').toBeNull();
  await fits(canvasElement);
};

/** A condition with a subject: a link that opens a new tab, its address said once. */
const linksOut: Play = async ({ canvasElement }) => {
  const link = within(canvasElement).getByRole('link', { name: /build 142/ });
  await expect(link).toHaveAttribute('href', 'https://builds.example.com/acme/shop/builds/142');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(canvasElement.querySelector('[data-condition-message]'), 'the address is said once, by the link').not.toHaveTextContent(
    'https://',
  );
  await fits(canvasElement);
};

/** A condition its program does not write: the command that does. */
const byHand: Play = async ({ canvasElement }) => {
  await expect(canvasElement.querySelector('[data-condition-by-hand="Down"]')).toHaveTextContent('--status True');
  await fits(canvasElement);
};

/** A long message, whole. */
const long: Play = async ({ canvasElement }) => {
  await expect(canvasElement.querySelector('[data-condition-message="the-pages-of-every-storefront"]')).toHaveTextContent(
    /says nothing of how long it needs\.$/,
  );
  await fits(canvasElement);
};

/** What each state holds, wide and narrow alike. */
export const HOLDS = { met, notWritten, failed, linksOut, byHand, long };

/** The conditions each state is drawn on. */
export const NAMES = {
  met: ['turn', 'tests', 'released'],
  notWritten: ['turn', 'announced', 'tests'],
  failed: ['turn', 'signed'],
  linksOut: ['released'],
  byHand: ['turn', 'deployed'],
  long: ['turn', 'the-pages-of-every-storefront'],
} as const satisfies Record<keyof typeof HOLDS, readonly ConditionName[]>;
