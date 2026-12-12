import type { ReactNode } from 'react';
import { TextLink } from '@/components/look';
import { Body, Label, Title } from '@/components/ui/ds';

/**
 * A link to a node of the template's tree: the factory's settings, Template tab, with the node picked in the address.
 * @param props.factory The factory's name.
 * @param props.node The node's id.
 * @param props.children What the link says.
 */
export function NodeLink({ factory, node, children }: { factory: string; node: string; children: ReactNode }) {
  return (
    <TextLink
      to="/factories/$factory/settings"
      params={{ factory }}
      search={{ tab: 'template', ...(node === 'template' ? {} : { node }) }}
      resetScroll={false}
      data-node-link={node}
    >
      {children}
    </TextLink>
  );
}

/**
 * The head every view of the inspector opens with: what the picked node is (a label, with the nodes above it as links), its title and what
 * it says of itself.
 * @param props.factory The factory's name.
 * @param props.label What the node is: Template, Workflow, Agent.
 * @param props.trail The nodes above it, each a link, outermost first.
 * @param props.title The node's name.
 * @param props.children What the node says of itself, under the title.
 */
export function ViewHead({
  factory,
  label,
  trail,
  title,
  children,
}: {
  factory: string;
  label: string;
  trail: readonly { node: string; name: string }[];
  title: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="flex min-w-0 flex-col gap-1">
      <Label size="small" component="p" className="flex flex-wrap items-center gap-x-1.5 text-on-surface-variant">
        {label}
        {trail.map((t) => (
          <span key={t.node} className="inline-flex gap-1.5">
            <span aria-hidden>›</span>
            <NodeLink factory={factory} node={t.node}>
              {t.name}
            </NodeLink>
          </span>
        ))}
      </Label>
      <Title size="large" component="h2" className="wrap-anywhere">
        {title}
      </Title>
      {children !== undefined && (
        <Body size="medium" component="p" className="max-w-prose text-on-surface-variant">
          {children}
        </Body>
      )}
    </header>
  );
}

/** A section of a view: its small heading and what it holds. */
export function Section({ title, children, ...rest }: { title: string; children: ReactNode } & Record<`data-${string}`, string>) {
  return (
    <section className="flex min-w-0 flex-col gap-2" {...rest}>
      <Label size="medium" component="h3" className="text-on-surface-variant">
        {title}
      </Label>
      {children}
    </section>
  );
}
