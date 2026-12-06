import { useQuery } from '@tanstack/react-query';
import { Body, Tag, Title } from '@/components/ui/ds';
import { Reading, ReadingLines, TextLink } from '@/components/look';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { nemiaQuery } from '../../lib/api/nemia.ts';
import { isTurnOnRole, roleLine, roleWord } from '../../lib/nemia';

/**
 * Nemia in one factory, a section of that factory's settings: the bindings that name her there, a RoleBinding of the factory or a
 * ClusterRoleBinding of every factory, as any agent's are shown. A factory with none is left alone. Bindings are written on her page
 * (Turn Nemia on) or with `nemia apply -f binding.yaml -n <factory>`. `name` is the factory's.
 */
export function NemiaFactoryBinding({ name }: { name: string }) {
  const { data, error } = useQuery(nemiaQuery);
  const here = data?.bindings.filter((b) => b.factory === null || b.factory === name) ?? [];
  return (
    <section aria-label="Nemia in this factory" data-nemia-factory-binding className="flex flex-col gap-2">
      <Title size="medium" component="h2">
        Nemia in this factory
      </Title>
      <Body size="small" colorRole="on-surface-variant">
        She works in a factory where a binding names her: Edit to act and ask you what waits on you, Admin to answer too under the rules you
        confirmed. A factory with none is left alone, its runs and its news not hers. Her bindings and her rules are on{' '}
        <TextLink to="/nemia">her page</TextLink>.
      </Body>
      {data ? (
        here.length ? (
          here.map((b) => (
            <div
              key={`${b.factory ?? 'every'}/${b.binding}`}
              data-nemia-binding={b.binding}
              data-role={b.role}
              className="flex flex-col gap-1 border px-3 py-2"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Body size="medium" component="span" className="font-mono">
                  {b.binding}
                </Body>
                <Tag variant="filled" color="primary">
                  {isTurnOnRole(b.role) ? roleWord(b.role) : b.role}
                </Tag>
                {b.factory === null && <Tag variant="outlined">Every factory</Tag>}
              </div>
              {isTurnOnRole(b.role) && (
                <Body size="small" colorRole="on-surface-variant">
                  {roleLine(b.role)}
                </Body>
              )}
            </div>
          ))
        ) : (
          <Body size="small" data-nemia-unbound colorRole="on-surface-variant">
            No binding names her here: she leaves this factory alone.
          </Body>
        )
      ) : error instanceof Error ? (
        <ReadTrouble what="her bindings" error={error} className="text-on-surface-variant" />
      ) : (
        <Reading label="Reading her bindings…">
          <ReadingLines widths={['w-full', 'w-2/3']} />
        </Reading>
      )}
    </section>
  );
}
