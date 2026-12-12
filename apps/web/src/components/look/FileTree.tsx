import { useMemo, type ReactNode } from 'react';
import type { Key } from 'react-aria-components';
import { Body, Select, SelectItem, Tree, TreeItem } from '@/components/ui/ds';
import { FileName } from './FileName';
import { Glyph, type GlyphName } from './Glyph';

/**
 * One row of a folder's tree, handed whole by the page: a unique `id`, the file's `name`, its `glyph`, the one word it carries (null for
 * none) and how deep it sits, 0 at the top to 2.
 */
export type FileTreeRow = { id: string; name: string; glyph: GlyphName; word: string | null; depth: 0 | 1 | 2 };

/** A row with the rows under it. */
type Branch = { row: FileTreeRow; rows: Branch[] };

/** The rows nested by their depth: each under the nearest row above it that is shallower. */
const nested = (rows: readonly FileTreeRow[]) => {
  const top: Branch[] = [];
  const open: Branch[] = [];
  for (const row of rows) {
    const branch: Branch = { row, rows: [] };
    open.length = row.depth;
    (open.at(row.depth - 1)?.rows ?? top).push(branch);
    open[row.depth] = branch;
  }
  return top;
};

/** The ids of the rows that hold others, which the tree opens. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- a recursive function's type cannot be inferred
const parentsOf = (branches: readonly Branch[]): string[] =>
  branches.flatMap((branch) => (branch.rows.length > 0 ? [branch.row.id, ...parentsOf(branch.rows)] : []));

/** A row's name, with its glyph. */
function Name({ row }: { row: FileTreeRow }) {
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-2">
      <Glyph name={row.glyph} size={16} className="text-on-surface-variant" />
      <FileName name={row.name} className="font-mono" />
    </span>
  );
}

/** One row and the rows under it. */
function Item({ branch }: { branch: Branch }) {
  const { row } = branch;
  const word: ReactNode =
    row.word === null ? undefined : (
      <Body size="small" colorRole="on-surface-variant" component="span" data-file-word>
        {row.word}
      </Body>
    );
  return (
    <TreeItem id={row.id} data-file-row={row.id} title={<Name row={row} />} textValue={row.name} trailingElement={word}>
      {branch.rows.map((child) => (
        <Item key={child.row.id} branch={child} />
      ))}
    </TreeItem>
  );
}

/**
 * A folder's files as a tree, dense, every level open, the open file selected; folded into a File picker where the page is narrow (below
 * its `@3xl`). It knows no workflow: the page hands it the rows, in the order it wants them, and what a press opens.
 * @param props.label What the tree is, for a reader that cannot see it: the folder's name.
 * @param props.rows The files, in order, each with its depth and its word.
 * @param props.selected The id of the row that is open.
 * @param props.onOpen What a press on a row, or a choice in the picker, does with the row's id.
 * @param props.foot What stands under the tree, and under the picker where it is narrow: a drop zone for more files.
 */
export function FileTree({
  label,
  rows,
  selected,
  onOpen,
  foot,
}: {
  label: string;
  rows: readonly FileTreeRow[];
  selected: string;
  onOpen: (id: string) => void;
  foot?: ReactNode;
}) {
  const branches = useMemo(() => nested(rows), [rows]);
  const open = useMemo(() => parentsOf(branches), [branches]);
  const pick = (keys: 'all' | Set<Key>) => {
    const [first] = keys === 'all' ? [] : keys;
    if (typeof first === 'string' && first !== selected) onOpen(first);
  };
  return (
    <div className="min-w-0 space-y-3">
      <div data-file-picker className="@3xl/page:hidden">
        <Select
          label="File"
          items={rows}
          selectedKey={selected}
          onSelectionChange={(key) => {
            if (typeof key === 'string' && key !== selected) onOpen(key);
          }}
        >
          {(row) => <SelectItem id={row.id} label={row.name} supportingText={row.word ?? undefined} textValue={row.name} />}
        </Select>
      </div>
      <div data-file-tree className="hidden @3xl/page:block">
        <Tree
          aria-label={label}
          density="dense"
          selectionMode="single"
          disallowEmptySelection
          escapeKeyBehavior="none"
          selectedKeys={[selected]}
          onSelectionChange={pick}
          defaultExpandedKeys={open}
        >
          {branches.map((branch) => (
            <Item key={branch.row.id} branch={branch} />
          ))}
        </Tree>
      </div>
      {foot}
    </div>
  );
}
