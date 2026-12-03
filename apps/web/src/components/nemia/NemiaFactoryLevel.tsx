import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DEFAULT_NAMESPACE } from 'objects';
import { Body, Button, Select, SelectItem, Tag, Title } from '@/components/ui/ds';
import { Pending, Reading, ReadingLines, TextLink } from '@/components/look';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { levelQuery, putLevel, type FactoryLevel, type Level, type LevelAsk } from '../../lib/api/nemia.ts';
import { factoryWords, levelWord, RAISE_STRETCHES, raisesOver } from '../../lib/nemia';
import { useNow } from '../../lib/useNow';
import { LevelSelect } from './LevelSelect';

/**
 * Nemia's level in one factory, a section of that factory's settings: she works on a factory at Semi-auto, and at Auto gives unasked what
 * her rules allow; one at Manual is left alone. It shows its level with its default, picked among the three, a raise for a stretch,
 * which goes back to the default by itself, and the end of a raise in force. The default factory's level is the store's: its row is
 * read-only, with a link to her page. A refusal is shown in the api's words; nothing for a name the read does not list.
 *
 * @param name the factory's name
 */
export function NemiaFactoryLevel({ name }: { name: string }) {
  const queryClient = useQueryClient();
  const { data, error } = useQuery(levelQuery);
  const now = useNow(60_000);
  const write = useMutation({
    mutationFn: (ask: LevelAsk) => putLevel(ask),
    onSuccess: (next) => {
      queryClient.setQueryData(levelQuery.queryKey, next);
      void queryClient.invalidateQueries({ queryKey: levelQuery.queryKey, exact: true });
    },
  });
  const ask = (level: LevelAsk) => {
    write.reset();
    write.mutate(level);
  };
  const row = data?.factories.find((each) => each.factory === name);
  const out = write.isPending ? write.variables : undefined;
  return (
    <section aria-label="Nemia in this factory" data-nemia-factory-level className="flex flex-col gap-2">
      <Title size="medium" component="h2">
        Nemia in this factory
      </Title>
      <Body size="small" colorRole="on-surface-variant">
        She works on a factory at Semi-auto, and at Auto gives unasked what her rules allow; one at Manual is left alone, its runs and its
        news not hers. Raise it for a stretch: it goes back to its default by itself once the stretch ends. Her own level, her rules and her
        memory are on <TextLink to="/nemia">her page</TextLink>.
      </Body>
      {data ? (
        row && <FactoryRow row={row} now={new Date(now)} pending={write.isPending} out={out} onAsk={ask} />
      ) : error instanceof Error ? (
        <ReadTrouble what="her level" error={error} className="text-on-surface-variant" />
      ) : (
        <Reading label="Reading her level…">
          <ReadingLines widths={['w-full', 'w-2/3']} className="text-body-small" />
        </Reading>
      )}
      {write.error && (
        <div data-nemia-refused className="flex flex-col gap-1 rounded-lg border border-failure/40 bg-failure/5 px-3 py-2">
          <Body size="medium" className="font-medium text-failure">
            Not set:
          </Body>
          <Body size="small" className="font-mono break-words whitespace-pre-wrap text-failure">
            {write.error.message}
          </Body>
        </div>
      )}
    </section>
  );
}

/**
 * One factory's level, its words, and what a person sets of it: its default, picked among the three, a raise to a level over its default
 * for a chosen stretch, and the end of a raise in force. The default factory's level is the store's, set on her page. `out` is this
 * factory's ask still out, whose press draws the kit's small ProgressIndicator.
 */
function FactoryRow({
  row,
  now,
  pending,
  out,
  onAsk,
}: {
  row: FactoryLevel;
  now: Date;
  pending: boolean;
  out: LevelAsk | undefined;
  onAsk: (ask: LevelAsk) => void;
}) {
  const byDefault = row.factory === DEFAULT_NAMESPACE;
  return (
    <div data-factory-level={row.factory} data-level={row.level} className="flex flex-col gap-2 rounded-lg border px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <Body size="medium" component="span" className="font-mono">
          {row.factory}
        </Body>
        <Tag variant={row.level === 'manual' ? 'tonal' : 'filled'} color={row.level === 'manual' ? 'neutral' : 'primary'}>
          {levelWord(row.level)}
        </Tag>
        {row.raise !== null && (
          <Tag variant="outlined" data-factory-raised>
            Raised
          </Tag>
        )}
      </div>
      <Body size="small" colorRole="on-surface-variant" data-factory-words>
        {factoryWords(row, byDefault, now)}
      </Body>
      {!byDefault && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Body size="medium" component="span" className="flex items-center gap-2">
            By default
            <LevelSelect
              label={`${row.factory}'s level by default`}
              level={row.default}
              pending={pending}
              onPick={(level) => onAsk({ level, factory: row.factory })}
              marks={{ 'data-factory-default': true }}
            />
          </Body>
          {row.raise !== null ? (
            <Button
              variant="outlined"
              size="xsmall"
              data-factory-end
              icon={out?.end ? Pending : undefined}
              isDisabled={pending}
              onPress={() => onAsk({ factory: row.factory, end: true })}
            >
              End the raise
            </Button>
          ) : (
            <RaiseControls row={row} pending={pending} raising={out?.for === undefined ? undefined : out.level} onAsk={onAsk} />
          )}
        </div>
      )}
    </div>
  );
}

/** Where a raise to each level is pressed. */
const RAISE_MARKS: Record<Level, Record<`data-${string}`, boolean>> = {
  manual: {},
  'semi-auto': { 'data-factory-raise': true },
  auto: { 'data-factory-raise-auto': true },
};

/**
 * A factory's raise for a chosen stretch, a button for each level over its default; none at Auto by default. The one to the level
 * `raising`, its raise still out, draws the kit's small ProgressIndicator.
 */
function RaiseControls({
  row,
  pending,
  raising,
  onAsk,
}: {
  row: FactoryLevel;
  pending: boolean;
  raising: Level | undefined;
  onAsk: (ask: LevelAsk) => void;
}) {
  const [stretch, setStretch] = useState<string>(RAISE_STRETCHES[0]);
  const levels = raisesOver(row.default);
  if (!levels.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        aria-label="Raise for"
        value={stretch}
        onChange={(key) => setStretch(String(key))}
        isDisabled={pending}
        data-factory-stretch
        className="w-28"
      >
        {RAISE_STRETCHES.map((word) => (
          <SelectItem key={word} id={word} label={word} />
        ))}
      </Select>
      {levels.map((level) => (
        <Button
          key={level}
          variant="outlined"
          size="xsmall"
          {...RAISE_MARKS[level]}
          icon={raising === level ? Pending : undefined}
          isDisabled={pending}
          onPress={() => onAsk({ level, factory: row.factory, for: stretch })}
        >
          Raise to {levelWord(level)}
        </Button>
      ))}
    </div>
  );
}
