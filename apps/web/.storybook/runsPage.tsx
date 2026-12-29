/**
 * What the Runs page's stories share: the page held as its route holds it (`RunsAtPlace`), and what their plays read of it.
 */
import { Component, Suspense, useState, type ComponentProps, type ReactNode } from 'react';
import { expect, waitFor } from 'storybook/test';
import { RunsFailed, RunsLoading, RunsPage } from '../src/components/run/RunsPage';

/** What holds the page as its route does: the loading page while its reads are out, the failed page when one is refused. */
class Routed extends Component<{ children: ReactNode }, { error: unknown }> {
  override state = { error: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  override render() {
    if (this.state.error !== null) return <RunsFailed error={this.state.error} />;
    return <Suspense fallback={<RunsLoading />}>{this.props.children}</Suspense>;
  }
}

/**
 * The runs page at the place `at` says, which a press on it moves as the address would, `onMove` told too; in a column of `width` px
 * where given.
 */
export function RunsAtPlace({ at, onMove, width }: ComponentProps<typeof RunsPage> & { width?: number }) {
  const [place, setPlace] = useState(at);
  const page = (
    <Routed>
      <RunsPage
        at={place}
        onMove={(next) => {
          onMove(next);
          setPlace({ ...next, factory: at.factory });
        }}
      />
    </Routed>
  );
  return width === undefined ? (
    page
  ) : (
    <div className="@container/page" style={{ width, maxWidth: '100%' }}>
      {page}
    </div>
  );
}

/**
 * The page drawn in `canvas` once its reads are in.
 * @param canvas The story's own element.
 */
export const loaded = async (canvas: HTMLElement) => {
  await waitFor(() => expect(canvas.querySelector('[data-runs-page="loaded"]')).not.toBeNull(), { timeout: 5000 });
  return canvas.querySelector<HTMLElement>('[data-runs-page="loaded"]')!;
};

/**
 * Each count chip of the page, in order: its word, its count and its tone.
 * @param page The page.
 */
export const chipsOf = (page: HTMLElement) =>
  [...page.querySelectorAll('[data-count-chip]')].map((chip) => {
    const word = /[A-Z][a-z ]+/.exec(chip.textContent ?? '')?.[0];
    return `${word}: ${chip.getAttribute('data-count-chip')} ${chip.getAttribute('data-count-tone')}`;
  });

/**
 * The headings of the table named `label`.
 * @param page The page.
 * @param label The table's name.
 */
export const headsOf = (page: HTMLElement, label: string) =>
  [...page.querySelectorAll(`[aria-label="${label}"] [role="columnheader"]`)].map((head) => head.textContent?.trim().toUpperCase());
