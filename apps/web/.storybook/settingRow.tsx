/**
 * What the stories of a factory's setting draw and assert with: the row of one setting over the stand-in api, opened, its field changed and
 * its press pressed.
 */
import { expect, waitFor, within } from 'storybook/test';
import type { FactorySettings } from 'objects';
import { SettingEdit } from '@/components/setting/SettingEdit';
import { SettingsGround } from './fixtures/factorySettings';

/** What each story of the row is given: the setting's name, the settings as the page read them and the column's width. */
export type RowArgs = { name: string; read?: FactorySettings; width?: number };

/** What of the user a play function is handed these drive. */
type User = {
  click: (element: Element) => Promise<void>;
  clear: (element: Element) => Promise<void>;
  type: (element: Element, text: string) => Promise<void>;
};

/**
 * The row of the setting `name`.
 * @param args The story's.
 */
export const row = ({ name, read, width }: RowArgs) => (
  <SettingsGround read={read} width={width}>
    {(now) => {
      const setting = now.settings.find((one) => one.name === name);
      return setting && <SettingEdit read={now} setting={setting} />;
    }}
  </SettingsGround>
);

/** The opened row's body. */
const bodyOf = (root: HTMLElement) => {
  const body = root.querySelector<HTMLElement>('[data-setting-body]');
  if (body === null) throw new Error('the row is not open yet');
  return body;
};

/**
 * Opens the row and answers its body.
 * @param user The user the play function is handed.
 * @param root The story's canvas.
 */
export async function opened(user: Pick<User, 'click'>, root: HTMLElement) {
  await user.click(await waitFor(() => within(root).getAllByRole('button')[0]));
  return within(await waitFor(() => bodyOf(root)));
}

/**
 * Opens the row and types `text` in its field in place of what it holds.
 * @param user The user the play function is handed.
 * @param root The story's canvas.
 * @param text What is typed.
 */
export async function typed(user: User, root: HTMLElement, text: string) {
  const body = await opened(user, root);
  const field = body.getByRole('textbox');
  await user.clear(field);
  await user.type(field, text);
  return body;
}

/**
 * The old and the new value, as the row draws them before a save.
 * @param root The story's canvas.
 */
export const change = (root: HTMLElement) =>
  [...(root.querySelector('[data-setting-change]')?.children ?? [])]
    .filter((part) => part.getAttribute('role') !== 'img')
    .map((part) => part.textContent);

/**
 * Presses `word` and waits for the row to say what it came to.
 * @param user The user the play function is handed.
 * @param root The story's canvas.
 * @param kind The outcome the row says.
 * @param word The press.
 */
export async function pressed(user: Pick<User, 'click'>, root: HTMLElement, kind: string, word = 'Save') {
  await user.click(within(root).getByRole('button', { name: word }));
  await waitFor(() => expect(root.querySelector('[data-setting-outcome]')?.getAttribute('data-setting-outcome')).toBe(kind));
}

/**
 * The value the closed line says.
 * @param root The story's canvas.
 */
export const valueSaid = (root: HTMLElement) => root.querySelector('[data-setting-value]')?.textContent;

/**
 * No sideways scroll: nothing runs past the column.
 * @param root The story's canvas.
 */
export const fits = (root: HTMLElement) => {
  const column = root.querySelector<HTMLElement>('[data-ground]')!;
  return expect(column.scrollWidth, 'nothing runs past the column').toBeLessThanOrEqual(column.clientWidth);
};
