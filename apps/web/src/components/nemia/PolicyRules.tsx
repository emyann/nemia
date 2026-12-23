import type { ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Tag } from '@/components/ui/ds';
import { policyQuery, confirmRule, dropRule, type PolicyList } from '../../lib/api/policy.ts';
import { clockWord } from '../../lib/quota';
import { useNow } from '../../lib/useNow';
import { CustomInstructions, SESSION } from '../step/CustomInstructions';
import { Reading, ReadingLines, PendingButton } from '@/components/look';
import { Skeleton } from '@/components/ui/ds';
import { ReadTrouble } from '@/components/frame/ReadTrouble';

/** A write of a rule: `confirm` puts it in force as its `words` read, `drop` takes it out. */
type RuleAsk = { verb: 'confirm'; id: string; words: string } | { verb: 'drop'; id: string };

/** The id of the builtin rule, which a person puts back after a drop. */
const DEFAULT_ID = 'default';

/**
 * An agent's rules for Auto on Nemia's page: the custom instruction they come from, written there, the rules in force with the
 * default marked and a Drop each, what the agent proposed with a Confirm each, sending the words read, and whether the instruction changed
 * since, and the words kept as guidance, which nothing enforces. Her rules for approving a factory's proposals (`approve-proposal`) are
 * listed apart in each, through the same Confirm and Drop. A write sets what the part shows from the api's answer and reads the
 * rules again; a refusal is shown in its words.
 */
export function PolicyRules({ agent }: { agent: string }) {
  const queryClient = useQueryClient();
  const query = policyQuery(agent);
  const { data, error } = useQuery(query);
  const write = useMutation({
    mutationFn: (rule: RuleAsk) => (rule.verb === 'confirm' ? confirmRule(agent, rule.id, rule.words) : dropRule(agent, rule.id)),
    onSuccess: (now) => {
      queryClient.setQueryData(query.queryKey, now);
      void queryClient.invalidateQueries({ queryKey: query.queryKey, exact: true });
    },
  });
  const ask = (rule: RuleAsk) => {
    write.reset();
    write.mutate(rule);
  };
  return (
    <div data-auto-rules className="flex flex-col gap-3 border-t pt-4">
      <h3 className="text-title-small" title="Under Admin, she answers what these rules allow.">
        Admin rules
      </h3>
      <CustomInstructions name={agent} reach={SESSION} />
      {data ? (
        <PolicyParts list={data} asked={write.isPending ? write.variables : null} onAsk={ask} />
      ) : error instanceof Error ? (
        <ReadTrouble what="her rules" error={error} className="text-on-surface-variant" />
      ) : (
        <Reading label="Reading rules…" className="flex flex-col gap-2">
          <Skeleton className="w-32 text-title-small" />
          <ReadingLines widths={['w-full', 'w-5/6', 'w-3/4']} className="gap-1.5 text-body-medium" />
        </Reading>
      )}
      {write.error && (
        <div data-auto-refused className="flex flex-col gap-1 border border-failure/40 bg-failure/5 px-3 py-2">
          <p className="text-body-medium font-medium text-failure">Not written:</p>
          <p className="font-mono text-body-small break-words whitespace-pre-wrap text-failure">{write.error.message}</p>
        </div>
      )}
    </div>
  );
}

/** The parts of an agent's rules, read. The press of the rule `asked` waits while its write is out, and every other is off. */
function PolicyParts({ list, asked, onAsk }: { list: PolicyList; asked: RuleAsk | null; onAsk: (rule: RuleAsk) => void }) {
  return (
    <>
      <InForce list={list} asked={asked} onAsk={onAsk} />
      {list.proposalRules.length > 0 && (
        <Sub heading="Proposal rules" data-auto-proposal-rules>
          <ul className="flex flex-col gap-1.5">
            {list.proposalRules.map((rule) => (
              <Rule key={rule.id} rule={rule}>
                <Drop id={rule.id} asked={asked} onAsk={onAsk} />
              </Rule>
            ))}
          </ul>
        </Sub>
      )}
      <Proposed list={list} asked={asked} onAsk={onAsk} />
    </>
  );
}

/** A heading over what follows it. */
function Sub({
  heading,
  hint,
  children,
  ...data
}: { heading: string; hint?: string; children: ReactNode } & Record<`data-${string}`, string | boolean>) {
  return (
    <div {...data} className="flex flex-col gap-1.5">
      <h4 className="text-label-medium text-on-surface-variant" title={hint}>
        {heading}
      </h4>
      {children}
    </div>
  );
}

/** One rule in its words, with what is said and offered beside it; a rule that approves proposals marked as one. */
function Rule({ rule, children }: { rule: { id: string; words: string; answer: string }; children?: ReactNode }) {
  return (
    <li
      data-auto-rule={rule.answer === 'approve-proposal' ? undefined : rule.id}
      data-auto-proposal-rule={rule.answer === 'approve-proposal' ? rule.id : undefined}
      className="flex flex-wrap items-start justify-between gap-2 border px-3 py-2"
    >
      <span data-auto-words className="min-w-0 flex-1 text-body-medium">
        {rule.words}
      </span>
      <span className="flex items-center gap-2">{children}</span>
    </li>
  );
}

/** A Drop for the rule `id` in force. */
function Drop({ id, asked, onAsk }: { id: string; asked: RuleAsk | null; onAsk: (rule: RuleAsk) => void }) {
  return (
    <PendingButton
      variant="outlined"
      size="xsmall"
      data-auto-drop
      pending={asked?.verb === 'drop' && asked.id === id}
      isDisabled={asked !== null}
      onPress={() => onAsk({ verb: 'drop', id })}
    >
      Drop
    </PendingButton>
  );
}

/** A Confirm for a proposed rule, or that it is in force already. */
function Confirm({
  rule,
  asked,
  onAsk,
}: {
  rule: { id: string; words: string; confirmed: boolean };
  asked: RuleAsk | null;
  onAsk: (rule: RuleAsk) => void;
}) {
  return rule.confirmed ? (
    <Tag color="neutral" data-auto-confirmed>
      In force
    </Tag>
  ) : (
    <PendingButton
      variant="outlined"
      size="xsmall"
      data-auto-confirm
      pending={asked?.verb === 'confirm' && asked.id === rule.id}
      isDisabled={asked !== null}
      onPress={() => onAsk({ verb: 'confirm', id: rule.id, words: rule.words })}
    >
      Confirm
    </PendingButton>
  );
}

/** The rules in force, the default marked; a Drop each, and the default offered back once dropped. */
function InForce({ list, asked, onAsk }: { list: PolicyList; asked: RuleAsk | null; onAsk: (rule: RuleAsk) => void }) {
  return (
    <Sub heading="In force" data-auto-in-force>
      {list.rules.length ? (
        <ul className="flex flex-col gap-1.5">
          {list.rules.map((rule) => (
            <Rule key={rule.id} rule={rule}>
              {rule.from === DEFAULT_ID && (
                <Tag variant="outlined" data-auto-default>
                  Default
                </Tag>
              )}
              <Drop id={rule.id} asked={asked} onAsk={onAsk} />
            </Rule>
          ))}
        </ul>
      ) : (
        <p data-auto-none className="text-body-medium text-on-surface-variant">
          None. Every answer is yours.
        </p>
      )}
      {!list.rules.some((rule) => rule.id === DEFAULT_ID) && (
        <div>
          <PendingButton
            variant="outlined"
            size="xsmall"
            data-auto-default-back
            pending={asked?.verb === 'confirm' && asked.id === DEFAULT_ID}
            isDisabled={asked !== null}
            onPress={() => onAsk({ verb: 'confirm', id: DEFAULT_ID, words: list.builtin.words })}
          >
            Restore default
          </PendingButton>
        </div>
      )}
    </Sub>
  );
}

/** What she proposed, a Confirm each but on one in force, whether your instruction changed since, and the words kept as guidance. */
function Proposed({ list, asked, onAsk }: { list: PolicyList; asked: RuleAsk | null; onAsk: (rule: RuleAsk) => void }) {
  const now = useNow(60_000);
  const proposed = list.proposed;
  if (proposed === null)
    return (
      <Sub heading="Proposed" data-auto-proposed={false}>
        <p className="text-body-medium text-on-surface-variant">None. Ask her to propose.</p>
      </Sub>
    );
  return (
    <>
      <Sub heading={`Proposed ${clockWord(new Date(proposed.at), new Date(now))}`} data-auto-proposed>
        {proposed.stale && (
          <p data-auto-stale className="text-body-small text-on-surface-variant">
            Instruction changed. Ask her again.
          </p>
        )}
        <ul className="flex flex-col gap-1.5">
          {proposed.rules.map((rule) => (
            <Rule key={rule.id} rule={rule}>
              <Confirm rule={rule} asked={asked} onAsk={onAsk} />
            </Rule>
          ))}
          {proposed.proposalRules.map((rule) => (
            <Rule key={rule.id} rule={rule}>
              <Confirm rule={rule} asked={asked} onAsk={onAsk} />
            </Rule>
          ))}
        </ul>
      </Sub>
      {proposed.guidance.length > 0 && (
        <Sub heading="Guidance" hint="She reads these; nothing enforces them." data-auto-guidance>
          <ul className="flex flex-col gap-1">
            {proposed.guidance.map((words) => (
              <li key={words} className="text-body-medium">
                {words}
              </li>
            ))}
          </ul>
        </Sub>
      )}
    </>
  );
}
