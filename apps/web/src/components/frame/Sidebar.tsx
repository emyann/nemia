import { useQuery } from '@tanstack/react-query';
import { PlusIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { AtWorkSign, CountBadge, FactoryMark } from '@/components/look';
import { Glyph, RollingCount } from 'ui/parts';
import { Avatar, Body, Button, IconButton, Label, Link, ListItem, Menu, NavigationDrawer, Title, Tooltip, TooltipTrigger } from 'ui/ds';
import { factoryInboxQuery } from '@/lib/api/inbox';
import { nemiaQuery } from '@/lib/api/nemia';
import { waitingProposalsQuery } from '@/lib/api/proposals';
import { herLine } from '@/lib/nemia';
import { useFactoryLines } from '@/lib/useFactoryLines';
import { cn } from '@/lib/utils';
import { FACTORY_PLACES, placeHref, seatFactory, seatOf, STORE_LINES, storeLitOf, type FactoryPlace } from '../nav/nav';
import { NemiaRailFace } from '../nemia/NemiaRailFace';
import { useNemiaPresence } from '../nemia/useNemiaPresence';
import { useFrameFold, useFrameSidebar, useHerSheet, useOwnsChat } from './HerSheet';

/** What a sidebar line's ink and fill are: the lit line on a neutral fill (never yellow, which is only what waits on the person). */
const inkOf = (lit: boolean) => (lit ? 'text-on-surface' : 'text-on-surface-variant');

/** The account menu's items, in the order the person reaches them: where each leads, its glyph, its name. */
const ACCOUNT_ITEMS = [
  { id: 'settings', label: 'Settings', href: '/settings', glyph: 'settings' },
  { id: 'setup', label: 'Setup', href: '/setup', glyph: 'setup' },
  { id: 'tokens', label: 'Tokens', href: '/tokens', glyph: 'tokens' },
  { id: 'roles', label: 'Roles', href: '/roles', glyph: 'roles' },
  { id: 'audit', label: 'Audit log', href: '/audit', glyph: 'audit' },
] as const;

/** The fold button's glyph, the drawing's own: a window with its sidebar marked. */
function FoldIcon({ size = 24, className }: { size?: number; className?: string }) {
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
      className={className}
    >
      <path d="M4 5h16v14H4z M9 5v14" />
    </svg>
  );
}

/**
 * The button that folds and unfolds the sidebar, or on a narrow screen opens the drawer: named for what a press does. The sidebar the
 * sheet folds under 1600 is said closed, and a press there folds it as the person keeps it, which the sheet closing then shows.
 */
export function MenuButton() {
  const { narrow, drawerOpen, open, toggle } = useFrameSidebar();
  const fold = useFrameFold();
  const shown = narrow ? drawerOpen : fold.sidebar === 'docked';
  const name = narrow ? (shown ? 'Close the menu' : 'Open the menu') : open ? 'Fold the sidebar' : 'Unfold the sidebar';
  return <IconButton data-menu-button variant="standard" icon={FoldIcon} aria-label={name} aria-expanded={shown} onPress={toggle} />;
}

/**
 * Nemia's face at the page at `path`, which shows her chat in the frame's side sheet, in place of what the address's `?bar=` names, or
 * closes it where the sheet shows her; it says open only while the sheet shows her (`FrameFold.shows`).
 */
export function HerFace({ path }: { path: string }) {
  const sheet = useHerSheet();
  const fold = useFrameFold();
  const presence = useNemiaPresence(path);
  const ownsChat = useOwnsChat();
  return <NemiaRailFace presence={presence} open={fold.shows === 'her'} ownsChat={ownsChat} onToggle={sheet.toggle} />;
}

/** One line of the sidebar: the kit's link over the kit's list item, lit on a neutral fill, `height` tall, its ink by whether it is lit. */
function Line({
  href,
  lit,
  height,
  label,
  children,
  ...rest
}: {
  href: string;
  lit: boolean;
  height: string;
  label?: string;
  children: ReactNode;
  [data: `data-${string}`]: string | undefined;
}) {
  return (
    <Link
      href={href}
      aria-current={lit ? 'page' : undefined}
      aria-label={label}
      color="inherit"
      underline="hover"
      className="block min-w-0 flex-1 data-focus-visible:no-underline data-hovered:no-underline"
      {...rest}
    >
      <ListItem
        isSelected={lit}
        headline={<span className={cn('flex items-center gap-3', inkOf(lit))}>{children}</span>}
        className={cn(height, ' px-2.5 py-0', !lit && 'hover:bg-surface-container-high')}
      />
    </Link>
  );
}

/** The sizes of a line in the sidebar's body: 36 and 32 pixels, and 48 in the drawer (DESIGN.md, *The sidebar*). */
const HEIGHTS = {
  line: { docked: 'min-h-9', drawer: 'min-h-12' },
  place: { docked: 'min-h-8', drawer: 'min-h-12' },
} as const;

/**
 * What the sidebar's body is drawn for: the docked sidebar, or the narrow screen's drawer, whose lines are taller and a press of
 * which closes it.
 */
type Where = { inDrawer: boolean; onGo?: () => void };

/**
 * A store line of the sidebar: Home, Waiting, Library, Files, Storage or Stats, its glyph, its name and, for Waiting, the count of what
 * waits on you.
 */
function StoreLine({ line, lit, count, where }: { line: (typeof STORE_LINES)['top'][number]; lit: boolean; count?: number; where: Where }) {
  return (
    <div className="flex items-center" onClickCapture={where.onGo}>
      <Line
        href={line.href}
        lit={lit}
        height={HEIGHTS.line[where.inDrawer ? 'drawer' : 'docked']}
        label={count ? `${line.label}, ${count}` : undefined}
        data-sidebar-line={line.id}
      >
        <Glyph name={line.glyph} size={20} />
        <Label component="span" size="large" className="min-w-0 flex-1 truncate">
          {line.label}
        </Label>
        {count ? <CountBadge value={count} /> : null}
      </Line>
    </div>
  );
}

/** The places of the open factory: its Inbox's cards not started in plain ink, its Runs' and Proposals' waiting counts on their badges. */
function Places({
  factory,
  isDefault,
  runs,
  lit,
  where,
}: {
  factory: string;
  isDefault: boolean;
  runs: number;
  lit: FactoryPlace;
  where: Where;
}) {
  const inbox = useQuery(factoryInboxQuery(factory)).data?.counts.notStarted;
  const proposals = useQuery({ ...waitingProposalsQuery(factory), enabled: !isDefault }).data?.length;
  const counts: Partial<Record<FactoryPlace, ReactNode>> = {
    inbox: inbox ? (
      <Body component="span" size="medium" colorRole="on-surface-variant" className="font-mono">
        <RollingCount value={inbox} />
      </Body>
    ) : undefined,
    runs: runs > 0 ? <CountBadge value={runs} /> : undefined,
    proposals: proposals ? <CountBadge value={proposals} /> : undefined,
  };
  return (
    <nav
      aria-label={`${factory}'s places`}
      className="mt-0.5 mb-1.5 ml-[21px] flex flex-col gap-0.5 border-l border-outline-variant pl-2.5"
      onClickCapture={where.onGo}
    >
      {FACTORY_PLACES.map((place) => (
        <div key={place.id} className="flex items-center">
          <Line
            href={placeHref(place.id, factory)}
            lit={place.id === lit}
            height={HEIGHTS.place[where.inDrawer ? 'drawer' : 'docked']}
            data-sidebar-place={place.id}
          >
            <Glyph name={place.glyph} size={18} />
            <Body component="span" size="medium" className="min-w-0 flex-1 truncate">
              {place.label}
            </Body>
            {counts[place.id]}
          </Line>
        </div>
      ))}
    </nav>
  );
}

/** What a factory's line says to a screen reader: its name, what waits on you in it, and that it opens its runs. */
const factoryWords = (name: string, waiting: number) =>
  `The factory ${name}${waiting > 0 ? `, ${waiting} waiting on you` : ''}: open its runs`;

/**
 * A factory's line: its mark, its name, the at-work sign and its waiting count, a press opening its Runs; the open factory's
 * Settings at its end.
 */
function FactoryLine({
  line,
  open,
  settingsLit,
  where,
}: {
  line: ReturnType<typeof useFactoryLines>['lines'][number];
  open: boolean;
  settingsLit: boolean;
  where: Where;
}) {
  const { factory, signs, names } = line;
  return (
    <div className="flex items-center" onClickCapture={where.onGo}>
      <Line
        href={placeHref('runs', factory.name)}
        lit={false}
        height={HEIGHTS.line[where.inDrawer ? 'drawer' : 'docked']}
        label={factoryWords(factory.name, signs.waiting)}
        data-sidebar-factory={factory.name}
      >
        <FactoryMark name={factory.name} among={names} open={open} />
        <Label component="span" size="large" className={cn('min-w-0 flex-1 truncate', inkOf(open))}>
          {factory.name}
        </Label>
        {signs.alive && <AtWorkSign />}
        {signs.waiting > 0 && !open && <CountBadge value={signs.waiting} />}
      </Line>
      {open && (
        <Link
          href={placeHref('settings', factory.name)}
          aria-label={`Settings of the factory ${factory.name}`}
          aria-current={settingsLit ? 'page' : undefined}
          color="inherit"
          underline="hover"
          data-sidebar-settings
          className={cn(
            'grid shrink-0 place-items-center text-on-surface-variant data-focus-visible:no-underline data-hovered:no-underline',
            where.inDrawer ? 'size-12' : 'size-8',
            settingsLit ? 'bg-secondary-container text-on-secondary-container' : 'hover:bg-surface-container-high',
          )}
        >
          <Glyph name="settings" size={16} />
        </Link>
      )}
    </div>
  );
}

/** Where the sidebar's + leads, and its name. */
const NEW_FACTORY = { href: '/new-factory', name: 'New factory' } as const;

/** The + at the end of the Factories caption, which opens the form that creates a factory: 32 pixels docked, 48 in the drawer. */
function NewFactoryLink({ lit, where }: { lit: boolean; where: Where }) {
  return (
    <TooltipTrigger>
      <Link
        href={NEW_FACTORY.href}
        aria-label={NEW_FACTORY.name}
        aria-current={lit ? 'page' : undefined}
        color="inherit"
        underline="hover"
        data-sidebar-new-factory
        onClickCapture={where.onGo}
        className={cn(
          'grid shrink-0 place-items-center text-on-surface-variant data-focus-visible:no-underline data-hovered:no-underline',
          where.inDrawer ? 'size-12' : 'size-8',
          lit ? 'bg-secondary-container text-on-secondary-container' : 'hover:bg-surface-container-high',
        )}
      >
        <PlusIcon aria-hidden="true" className="size-4.5" />
      </Link>
      <Tooltip placement="right">{NEW_FACTORY.name}</Tooltip>
    </TooltipTrigger>
  );
}

/** The account block's menu: Settings, Setup, Tokens, Roles and Audit log, each a link with its glyph, under Account. */
function AccountMenu({ lit, folded }: { lit: boolean; folded: boolean }) {
  return (
    <Menu
      placement="top start"
      offset={8}
      className="w-64"
      items={ACCOUNT_ITEMS.map((item) => ({
        id: item.id,
        label: item.label,
        href: item.href,
        leadingIcon: <Glyph name={item.glyph} size={18} />,
      }))}
      triggerButton={
        <Button
          variant="text"
          data-sidebar-account={lit ? 'lit' : 'rest'}
          aria-label={folded ? 'Account' : undefined}
          className={cn(
            'h-12 border-t border-outline-variant text-on-surface',
            folded ? 'mx-auto size-10 border-t-0 px-0' : 'mt-2 w-full justify-start gap-3 px-2',
            lit ? 'bg-secondary-container text-on-secondary-container' : 'hover:bg-surface-container-high',
          )}
        >
          <Avatar fallback="Y" size={32} className="bg-surface-container-highest text-on-surface" />
          {!folded && (
            <Label component="span" size="large" className="ml-3">
              Account
            </Label>
          )}
        </Button>
      }
    />
  );
}

/** Her role line under her name, a link to her page, lit on it: `line` is her words, and a press calls `onGo`, which closes the drawer. */
function HerRoleLine({ line, lit, onGo }: { line: string; lit: boolean; onGo?: () => void }) {
  return (
    <Link
      href="/nemia"
      aria-label={`Nemia's page: ${line}`}
      aria-current={lit ? 'page' : undefined}
      color="inherit"
      underline="hover"
      onClickCapture={onGo}
      className={cn(
        '-mx-1 px-1 data-focus-visible:no-underline data-hovered:no-underline',
        lit ? 'bg-secondary-container text-on-secondary-container' : 'hover:bg-surface-container-high',
      )}
    >
      <Body
        component="span"
        size="medium"
        colorRole={lit ? undefined : 'on-surface-variant'}
        data-sidebar-role
        className="font-mono leading-tight break-words uppercase"
      >
        {line}
      </Body>
    </Link>
  );
}

/**
 * The sidebar's body, top to bottom: Nemia's face with her name and her role line (a link to her page; her face opens her chat), and the
 * fold button; Home and Waiting; the caption Factories, the + that creates one at its end, over the list of every factory, which scrolls,
 * the open one showing its places on a hairline and its Settings at the end of its line; Library, Files, Storage and Stats at the foot,
 * over the account block. `inDrawer` draws the lines 48 tall for a finger, and a press of a line calls `onGo`, which closes the drawer.
 */
function SidebarBody({
  path,
  inDrawer,
  onGo,
  withAccount = true,
}: {
  path: string;
  inDrawer: boolean;
  onGo?: () => void;
  withAccount?: boolean;
}) {
  const seat = seatOf(path);
  const open = seatFactory(seat);
  const lit = storeLitOf(seat);
  const { waiting, lines } = useFactoryLines(open);
  const bindings = useQuery(nemiaQuery).data?.bindings;
  const presence = useNemiaPresence(path);
  const where: Where = { inDrawer, onGo };
  const placeLit = seat?.level === 'factory' ? seat.place : undefined;
  return (
    <div data-sidebar-body className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-3">
      <div className="flex items-center gap-2.5 px-1 pb-2">
        <HerFace path={path} />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <Title component="span" size="medium" className="font-brand leading-none">
            NEMIA
          </Title>
          {bindings !== undefined && <HerRoleLine line={herLine(bindings, presence)} lit={lit === 'nemia'} onGo={onGo} />}
        </span>
        {!inDrawer && <MenuButton />}
      </div>
      {STORE_LINES.top.map((line) => (
        <StoreLine key={line.id} line={line} lit={lit === line.id} count={line.id === 'waiting' ? waiting : undefined} where={where} />
      ))}
      <div className="mt-3 flex items-center justify-between">
        <Label component="span" size="large" colorRole="on-surface-variant" className="px-2.5 uppercase">
          Factories
        </Label>
        <NewFactoryLink lit={lit === 'newFactory'} where={where} />
      </div>
      <div data-sidebar-factories className="flex min-h-[72px] flex-1 flex-col gap-0.5 overflow-y-auto">
        {lines.map((line) => {
          const isOpen = line.factory.name === open;
          return (
            <div key={line.factory.name} className="flex flex-col gap-0.5">
              <FactoryLine line={line} open={isOpen} settingsLit={isOpen && placeLit === 'settings'} where={where} />
              {isOpen && (
                <Places
                  factory={line.factory.name}
                  isDefault={line.factory.default}
                  runs={line.signs.waiting}
                  lit={placeLit ?? 'runs'}
                  where={where}
                />
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex flex-col gap-0.5">
        {STORE_LINES.foot.map((line) => (
          <StoreLine key={line.id} line={line} lit={lit === line.id} where={where} />
        ))}
      </div>
      {withAccount && <AccountMenu lit={lit === 'account'} folded={false} />}
    </div>
  );
}

/** One mark of the folded rail: a square the width of a hand, its name in a tooltip and to a screen reader, a press going to `href`. */
function RailMark({
  href,
  name,
  lit,
  factory,
  line,
  count,
  children,
  ...rest
}: {
  href: string;
  name: string;
  lit: boolean;
  factory?: string;
  line?: string;
  count?: number;
  children: ReactNode;
  [data: `data-${string}`]: boolean | undefined;
}) {
  return (
    <TooltipTrigger>
      <Link
        {...rest}
        href={href}
        aria-label={name}
        aria-current={lit ? 'page' : undefined}
        data-sidebar-factory={factory}
        data-sidebar-line={line}
        color="inherit"
        underline="hover"
        className={cn(
          'relative mx-auto grid size-10 shrink-0 place-items-center data-focus-visible:no-underline data-hovered:no-underline',
          lit ? 'bg-secondary-container text-on-secondary-container' : 'text-on-surface-variant hover:bg-surface-container-high',
        )}
      >
        {children}
        {count ? (
          <span className="absolute top-0 right-0">
            <CountBadge value={count} />
          </span>
        ) : null}
      </Link>
      <Tooltip placement="right">{name}</Tooltip>
    </TooltipTrigger>
  );
}

/**
 * The folded sidebar: a narrow rail of marks, 64 wide — her face and the fold button; Home and Waiting; the + that creates a factory, over
 * each factory's mark, the open one turned over, the at-work sign on its corner and the count of what waits on you at its foot, said in
 * its name too; Library, Files, Storage and Stats; the account. The open factory's places are not drawn there.
 */
function FoldedBody({ path }: { path: string }) {
  const seat = seatOf(path);
  const open = seatFactory(seat);
  const lit = storeLitOf(seat);
  const { waiting, lines } = useFactoryLines(open);
  return (
    <div data-sidebar-body className="flex min-h-0 flex-1 flex-col items-stretch gap-1 px-2 py-3">
      <div className="mx-auto pb-1">
        <HerFace path={path} />
      </div>
      <div className="mx-auto pb-1">
        <MenuButton />
      </div>
      {STORE_LINES.top.map((line) => (
        <RailMark
          key={line.id}
          href={line.href}
          lit={lit === line.id}
          line={line.id}
          count={line.id === 'waiting' ? waiting : undefined}
          name={line.id === 'waiting' && waiting > 0 ? `Waiting, ${waiting}` : line.label}
        >
          <Glyph name={line.glyph} size={20} />
        </RailMark>
      ))}
      <div className="mt-2">
        <RailMark href={NEW_FACTORY.href} name={NEW_FACTORY.name} lit={lit === 'newFactory'} data-sidebar-new-factory>
          <PlusIcon aria-hidden="true" className="size-4.5" />
        </RailMark>
      </div>
      <div data-sidebar-factories className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
        {lines.map(({ factory, signs, names }) => (
          <RailMark
            key={factory.name}
            href={placeHref('runs', factory.name)}
            lit={false}
            factory={factory.name}
            name={factoryWords(factory.name, signs.waiting)}
          >
            <FactoryMark name={factory.name} among={names} open={factory.name === open} alive={signs.alive} waiting={signs.waiting} />
          </RailMark>
        ))}
      </div>
      {STORE_LINES.foot.map((line) => (
        <RailMark key={line.id} href={line.href} lit={lit === line.id} line={line.id} name={line.label}>
          <Glyph name={line.glyph} size={20} />
        </RailMark>
      ))}
      <AccountMenu lit={lit === 'account'} folded />
    </div>
  );
}

/**
 * The sidebar at `path`, the same on every page: the whole height of the window less the machine bar, at the left of the frame's row.
 * Docked it is 272 wide on `surface-container-low` (`SidebarBody`); folded, by the person or by the sheet under 1600, it is a 64-wide rail
 * of marks (`FoldedBody`); on a narrow screen it is the kit's modal drawer, which the menu button of the page's head opens and a press
 * of any line closes. How it stands is `frameFold`'s (`useFrameFold`).
 */
export function Sidebar({ path }: { path: string }) {
  const fold = useFrameFold();
  const { drawerOpen, setDrawerOpen } = useFrameSidebar();
  if (fold.sidebar === 'drawer')
    return (
      <NavigationDrawer
        variant="modal"
        aria-label="Places"
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        header={<SidebarBody path={path} inDrawer onGo={() => setDrawerOpen(false)} withAccount={false} />}
        footer={<AccountMenu lit={storeLitOf(seatOf(path)) === 'account'} folded={false} />}
      />
    );
  return (
    <aside
      data-sidebar
      data-sidebar-form={fold.sidebar}
      aria-label="Nemia"
      className={cn('z-30 flex shrink-0 flex-col bg-surface-container-low', fold.sidebar === 'docked' ? 'w-[272px]' : 'w-16')}
    >
      {fold.sidebar === 'docked' ? <SidebarBody path={path} inDrawer={false} /> : <FoldedBody path={path} />}
    </aside>
  );
}
