import { Body } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';
import type { Factory } from '@/lib/api/factories';
import { NodeLink, ViewHead } from './parts';

/** One row of a branch's list: the node it opens, its name and what it says of itself. */
type BranchRow = { id: string; name: string; detail: string | null };

/**
 * The inspector's view of a branch of the tree (Agents, Skills, Programs, Triggers, Access, MCP servers, Workflows, Files, a folder): a
 * list of what it holds, each a link to its node. A leaf picked in the tree opens its branch's view with its row marked. An empty
 * branch says so.
 * @param props.factory The factory's name and tree.
 * @param props.branch The branch's id, which marks the view.
 * @param props.title What the branch is called.
 * @param props.template The template's name, which heads the trail.
 * @param props.rows What the branch holds.
 * @param props.marked The id of the row picked, if any.
 * @param props.about One short line under the title, where the branch has a concept to say once.
 * @param props.read Whether the branch's read has answered; where not, an empty list says so, not that the template brings none.
 */
export function BranchView({
  factory,
  branch,
  title,
  template,
  rows,
  marked,
  about,
  read,
}: {
  factory: Factory;
  branch: string;
  title: string;
  template: string;
  rows: readonly BranchRow[];
  marked: string | null;
  about?: string;
  read: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-4" data-template-view={branch}>
      <ViewHead factory={factory.name} label="Branch" trail={[{ node: 'template', name: template }]} title={title} />
      {about !== undefined && (
        <Body size="medium" component="p" className="text-on-surface-variant">
          {about}
        </Body>
      )}
      {rows.length === 0 ? (
        <Body size="medium" component="p" className="text-on-surface-variant">
          {read ? 'None' : 'Not read yet.'}
        </Body>
      ) : (
        <ul className="flex flex-col divide-y divide-outline-variant border border-outline-variant">
          {rows.map((r) => (
            <li
              key={r.id}
              data-branch-row={r.id}
              aria-current={marked === r.id ? 'true' : undefined}
              className={cn(
                'flex min-w-0 flex-col gap-0.5 px-3 py-2 @lg/page:flex-row @lg/page:items-baseline @lg/page:gap-4',
                marked === r.id && 'bg-secondary-container',
              )}
            >
              <Body size="medium" component="span" className="font-mono wrap-anywhere @lg/page:w-56 @lg/page:shrink-0">
                <NodeLink factory={factory.name} node={r.id}>
                  {r.name}
                </NodeLink>
              </Body>
              {r.detail !== null && (
                <Body size="small" component="span" className="min-w-0 text-on-surface-variant wrap-anywhere">
                  {r.detail}
                </Body>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
