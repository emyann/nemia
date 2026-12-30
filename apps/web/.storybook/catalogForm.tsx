/**
 * The form that creates a factory drawn on a template a catalog lists, and what a play reads of it: shared by the stories of its settings
 * (`Factory/CatalogSettings`) and of its plan (`Factory/CatalogPlan`).
 */
import { expect, waitFor, within } from 'storybook/test';
import { FactoryForm } from '../src/components/factory/FactoryForm';
import { catalogTemplates } from '../src/lib/catalogTemplates';
import type { FactoryMade } from '../src/lib/factoryStep';
import { OTHER_PACKAGES, PACKAGES } from './fixtures/catalogs';
import { MILL_SOURCE, SDLC } from './fixtures/templates';

/** What a story of the form draws: the template the address asks, its width, and what is told of a factory made. */
export type CatalogFormArgs = { asked?: string; width: number; onMade: (name: string, how: FactoryMade) => void };

/**
 * The form, offering the template Nemia builds in and those two catalogs list.
 * @param args The template asked, the width it is drawn at, and what is told of a factory made.
 */
export const catalogForm = ({ width, ...args }: CatalogFormArgs) => (
  <div style={{ width }}>
    <FactoryForm templates={[SDLC]} catalogs={catalogTemplates([PACKAGES, OTHER_PACKAGES])} {...args} />
  </div>
);

/**
 * The form's name field.
 * @param canvas Where the story is drawn.
 */
export const nameIn = (canvas: HTMLElement) => within(canvas).getByRole('textbox', { name: /^Name/ });

/**
 * The button named `name`, or null.
 * @param canvas Where the story is drawn.
 * @param name What the button says.
 */
export const pressIn = (canvas: HTMLElement, name: string) => within(canvas).queryByRole('button', { name });

/**
 * The plan, or null while none stands.
 * @param canvas Where the story is drawn.
 */
export const planIn = (canvas: HTMLElement) => canvas.querySelector<HTMLElement>('[data-factory-plan]');

/**
 * The tile of the catalog's template `mill`.
 * @param canvas Where the story is drawn.
 */
export const millTile = (canvas: HTMLElement) => canvas.querySelector<HTMLElement>(`[data-template-offer="${MILL_SOURCE}"]`)!;

/**
 * The field of the setting `region`, once `mill` is read.
 * @param canvas Where the story is drawn.
 */
export const regionIn = async (canvas: HTMLElement) => {
  await waitFor(() => expect(canvas.querySelector('[data-template-setting="region"]')).not.toBeNull());
  return within(canvas.querySelector<HTMLElement>('[data-template-setting="region"]')!).getByRole('textbox');
};

/**
 * The refusal in the plan's place, once its words are `words`.
 * @param canvas Where the story is drawn.
 * @param words What the api refused with.
 */
export const refusedFor = async (canvas: HTMLElement, words: string) => {
  await waitFor(() => expect(canvas.querySelector('[data-refused="factory"] [data-blocked-message]')?.textContent).toBe(words));
  return canvas.querySelector<HTMLElement>('[data-refused="factory"]')!;
};

/** Loads the ways out before the story draws, since a refusal draws them lazily (`LazyBlocked`). */
export const waysOutLoaded = async () => {
  await import('../src/components/remedy/Blocked');
  return {};
};

/**
 * The writes a make of my-app sends: its preview and its filing.
 * @param sets The settings sent, none where every field is left at its start.
 */
export const asks = (sets?: readonly string[]) => {
  const body = { name: 'my-app', template: { name: MILL_SOURCE }, ...(sets === undefined ? {} : { sets }) };
  return {
    preview: { route: 'POST /api/factories?dryRun=All', body },
    filing: { route: 'POST /api/factories', body: { ...body, plan: 'sha256-plan' } },
  };
};
