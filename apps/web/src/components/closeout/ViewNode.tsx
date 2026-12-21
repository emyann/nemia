/**
 * The board's drawing of a part (`lib/viewParts.ts`): the component its registry holds for the part's name (`PARTS`), taken through
 * the catalog's door (`components/catalog`). A part the board has no component for is a quiet line saying so.
 */
import type { ReactNode } from 'react';
import type { ViewNode as Node, ViewPart, ViewParts } from '@/lib/viewParts';
import { Body, Tag } from '@/components/ui/ds';
import {
  Budgets,
  ChangeList,
  Changes,
  CopyId,
  Figure,
  Json,
  Link,
  List,
  Parts,
  Prose,
  Questions,
  Rows,
  Table,
  YesNo,
} from '@/components/catalog';

/**
 * The board's registry: its component for each part the catalog names. Typed by the catalog's names and props, so a part with no
 * component here, or one handed props its part does not take, does not compile.
 */
const PARTS: { [K in ViewPart]: (props: ViewParts[K]) => ReactNode } = {
  Prose: ({ text }) => <Prose>{text}</Prose>,
  Tag: ({ word }) => (
    <Tag color="neutral" variant="outlined" data-words className="font-mono">
      {word}
    </Tag>
  ),
  Figure: (props) => <Figure {...props} />,
  YesNo: (props) => <YesNo {...props} />,
  List: ({ items }) => <List items={items} />,
  Table: ({ rows }) => <Table rows={rows} />,
  Rows: ({ value }) => <Rows value={value} />,
  Link: (props) => <Link {...props} />,
  CopyId: ({ id }) => <CopyId id={id} />,
  Parts: (props) => <Parts {...props} />,
  ChangeList: (props) => <ChangeList {...props} />,
  Changes: ({ step, awaiting, changes }) => <Changes step={step} changes={changes} proposed={awaiting} />,
  Questions: ({ field, headed, questions }) => <Questions field={field} headed={headed} questions={questions} />,
  Budgets: ({ step, budgets }) => <Budgets step={step} budgets={budgets} />,
  Json: ({ value }) => <Json value={value} />,
};

/**
 * One part, drawn by the board's component for it; a line saying so where the board has none, as a part a newer Nemia names would be.
 * @param props.node The part and its props.
 */
export function ViewNode({ node }: { node: Node }) {
  if (!Object.hasOwn(PARTS, node.type))
    return (
      <Body size="small" component="p" colorRole="on-surface-variant" data-view-undrawn>
        The board draws no `{node.type}` yet.
      </Body>
    );
  const Part = PARTS[node.type] as (props: Node['props']) => ReactNode;
  return <Part {...node.props} />;
}
