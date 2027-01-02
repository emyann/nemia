import { cn } from '../ds/utils.ts';

/**
 * The navigation's glyphs, in the owner's drawing's order with Storage's before Stats, then the three the account menu
 * adds, then the step a proposal names, then the five a file reader's header, tree and links use: a folder, braces for a schema file, and a picture, a document and code for the
 * other files, then the two for what starts a workflow, wherever the board draws one: a bolt for a trigger, a clock for a schedule, then
 * the packet a run's graph carries along a handoff: a page with a folded corner.
 */
export const GLYPH_NAMES = [
  'home',
  'waiting',
  'jump-to',
  'factory',
  'runs',
  'inbox',
  'mcp',
  'proposals',
  'workflows',
  'agents',
  'skills',
  'library',
  'storage',
  'stats',
  'settings',
  'tokens',
  'setup',
  'roles',
  'audit',
  'step',
  'folder',
  'schema',
  'template',
  'program',
  'picture',
  'doc',
  'packet',
  'code',
  'trigger',
  'schedule',
] as const;

/** The name of one of the navigation's glyphs. */
export type GlyphName = (typeof GLYPH_NAMES)[number];

/** Each glyph's lines, on a grid of 24; Runs and Step add a filled box in the middle. */
const LINES: Record<GlyphName, string> = {
  home: 'M4 4h11l5 5v11H4z M4 12h16 M12 4v16',
  waiting: 'M6 4h12 M6 20h12 M7.5 4v3.5L12 12l4.5-4.5V4 M7.5 20v-3.5L12 12l4.5 4.5V20',
  'jump-to': 'M5 5h10v10H5z M15 15l5 5',
  factory: 'M4 20V11l5 3v-3l5 3V5h6v15z',
  runs: 'M3 10h4v4H3z M17 10h4v4h-4z M7 12h3 M14 12h3',
  inbox: 'M4 13l3-8h10l3 8v6H4z M4 13h5v3h6v-3h5',
  mcp: 'M9 3v5 M15 3v5 M6 8h12v4l-3 4v5H9v-5l-3-4z',
  proposals: 'M6 3h8l4 4v14H6z M12 10v6 M9 13h6',
  workflows: 'M4 4h5v5H4z M4 15h5v5H4z M15 9.5h5v5h-5z M9 6.5h3v11H9 M12 12h3',
  agents: 'M5 7h10l4 4v9H5z M12 7V3 M9.5 12.5v2 M14.5 12.5v2',
  skills: 'M7 7h10v10H7z M10 3v4 M14 3v4 M10 17v4 M14 17v4 M3 10h4 M3 14h4 M17 10h4 M17 14h4',
  library: 'M4 4h16v16H4z M4 12h16 M8 7v5 M11.5 7v5 M12.5 15v5 M16 15v5',
  storage: 'M4 4h16v7H4z M4 13h16v7H4z M7 7.5h2 M7 16.5h2',
  stats: 'M4 20h16 M7 20v-7 M12 20V6 M17 20V10',
  settings: 'M4 7h8 M16 7h4 M4 17h4 M12 17h8 M12 5h4v4h-4z M8 15h4v4H8z',
  tokens: 'M4 9h6v6H4z M10 12h10 M17 12v3 M20 12v3',
  setup: 'M4 6h3v3H4z M4 15h3v3H4z M10 7.5h10 M10 16.5h10',
  roles: 'M5 4h14v9l-7 7-7-7z M9 11l2 2 4-4',
  audit: 'M6 3h12v18H6z M9 8h6 M9 12h6 M9 16h4',
  step: 'M2 12h5 M7 7h10v10H7z M17 12h5',
  folder: 'M3 6h6l2 2h10v11H3z',
  template: 'M4 4h16v16H4z M4 9h16 M9 9v11',
  program: 'M4 5h16v14H4z M7 10l3 2-3 2 M12 15h5',
  schema:
    'M9 4.5c-2 0-2.5 1-2.5 2.5v2.5c0 1.2-.8 2-2 2.5c1.2 .5 2 1.3 2 2.5V17c0 1.5 .5 2.5 2.5 2.5 M15 4.5c2 0 2.5 1 2.5 2.5v2.5c0 1.2 .8 2 2 2.5c-1.2 .5-2 1.3-2 2.5V17c0 1.5-.5 2.5-2.5 2.5',
  picture: 'M4 5h16v14H4z M4 16l5-5 4 4 3-3 4 4 M15 9h.01',
  doc: 'M6 3h9l4 4v14H6z M15 3v4h4 M9 12h7 M9 16h7',
  packet: 'M6 3h9l4 4v14H6z M15 3v4h4',
  code: 'M9 7l-5 5 5 5 M15 7l5 5-5 5',
  trigger: 'M13.5 3L5.5 13.5h6L10.5 21l8-10.5h-6z',
  schedule: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16z M12 7.5V12h4',
};

/** The glyphs that are filled where the others are lines: Runs' and Step's middle boxes. */
const FILLED: Partial<Record<GlyphName, string>> = { runs: 'M10 10h4v4h-4z', step: 'M10.5 10.5h3v3h-3z' };

/**
 * One of the navigation's glyphs, drawn as the owner drew them: a grid of 24, a stroke of 1.5, square ends and mitred joins, in the
 * ink of the line it stands in. It says nothing aloud: the word beside it does.
 *
 * @param props.name which glyph
 * @param props.size its side in pixels
 * @param props.className what the caller adds to the svg
 */
export function Glyph({ name, size = 20, className }: { name: GlyphName; size?: number; className?: string }) {
  const filled = FILLED[name];
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="square"
      strokeLinejoin="miter"
      data-glyph={name}
      className={cn('shrink-0', className)}
    >
      <path d={LINES[name]} />
      {filled && <path d={filled} fill="currentColor" />}
    </svg>
  );
}
