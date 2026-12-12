/**
 * What the stories of the Template tab's parts draw and assert with: the page's column, the tab over a seeded client, and what a play
 * function reads of the tab's address and inspector.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { expect } from 'storybook/test';
import { TemplateTab } from '@/components/factory/template/TemplateTab';
import { factoriesQuery, type Factory } from '@/lib/api/factories';
import type { appliedSeeded } from './fixtures/applied';

/** What each story of the tab's parts is given: the column's width in pixels. */
export type Width = { width: number };

/**
 * The page's column at `width` pixels, as the frame's main is: the tab lays out by the room it has.
 * @param width The column's width in pixels.
 * @param children What it holds.
 */
export const column = (width: number, children: ReactNode) => (
  <div className="@container/page" style={{ width }}>
    {children}
  </div>
);

/**
 * The tab over `client`, `width` pixels wide, with `node` picked.
 * @param client The seeded client (`appliedSeeded`).
 * @param width The column's width in pixels.
 * @param node The node picked, as the address holds it.
 */
export const shaped = (client: ReturnType<typeof appliedSeeded>, width: number, node?: string) => {
  const factory = client.getQueryData<Factory[]>(factoriesQuery.queryKey)?.[0];
  if (factory === undefined) throw new Error('the story seeds no factory');
  return <QueryClientProvider client={client}>{column(width, <TemplateTab factory={factory} node={node} />)}</QueryClientProvider>;
};

/** The page has no sideways scroll. */
export const noSideways = () => expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(document.documentElement.clientWidth);

/**
 * Where the story's router stands, as its ground says it.
 * @param root The story's canvas.
 */
export const standing = (root: HTMLElement) => root.querySelector('[data-at]')?.getAttribute('data-at') ?? '';

/**
 * The view the inspector draws, by its mark.
 * @param root The story's canvas.
 */
export const viewOf = (root: HTMLElement) => root.querySelector('[data-template-view]')?.getAttribute('data-template-view');
