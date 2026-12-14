import { Ban, Check } from 'lucide-react';
import { useState } from 'react';
import { Body, Label, Segment, SegmentedButton } from '@/components/ui/ds';
import { CutTextField, FENCE_EDGE } from '@/components/look';
import type { RuleVerdict, WorkflowStepPage } from 'objects';
import { ruleGroupsOf, ruleShown } from '@/lib/ruleGroups';
import { cn } from '@/lib/utils';
import { Note, Pane } from './Pane';

/** One fence rule as a step's page serves it. */
type FenceRule = WorkflowStepPage['shares']['step']['rules'][number];

/** The switch's choices as the page words them, and the key each answers to. */
const SWITCH = [
  ['all', 'All'],
  ['allow', 'Allowed'],
  ['deny', 'Denied'],
] as const;

/** Each verdict's section: its heading, its glyph and the word a screen reader hears; its rules' edge is the look's (`FENCE_EDGE`). */
const SECTIONS = {
  allow: { title: 'Allowed', Mark: Check, word: 'allowed' },
  deny: { title: 'Denied', Mark: Ban, word: 'denied' },
} as const satisfies Record<RuleVerdict, { title: string; Mark: typeof Check; word: string }>;

/**
 * Fence rules in an Allowed and a Denied section, each grouped by tool: a group's tool, its count and how its rules name the tool, then
 * each rule in mono with an edge in the diff's green or rose. A section with no rule left is not drawn. Each tool's rules sit in one
 * column where the room is narrow, two or three where it widens (container queries).
 * @param props.rules The rules to draw.
 * @param props.shown The switch: every rule, or one verdict.
 * @param props.text The text typed, in any case; a rule is kept where its words or its tool hold it.
 */
export function RuleSections({
  rules,
  shown = 'all',
  text = '',
}: {
  rules: readonly FenceRule[];
  shown?: 'all' | RuleVerdict;
  text?: string;
}) {
  const typed = text.trim().toLowerCase();
  const kept = rules.filter((rule) =>
    ruleShown({ verdict: rule.verdict, rule: rule.rule.toLowerCase(), tool: rule.tool.toLowerCase() }, { shown, text: typed }),
  );
  if (kept.length === 0) {
    return (
      <Body size="small" colorRole="on-surface-variant" data-no-rules>
        No rule here.
      </Body>
    );
  }
  return (
    <div className="space-y-6">
      {(['allow', 'deny'] as const).map((verdict) => {
        const groups = ruleGroupsOf(kept.filter((rule) => rule.verdict === verdict));
        if (groups.length === 0) return null;
        const section = SECTIONS[verdict];
        return (
          <section key={verdict} aria-label={section.title} data-verdict={verdict} className="min-w-0 space-y-3">
            <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
              <section.Mark aria-hidden className="mr-1 inline size-[1em]" />
              {section.title}
            </Label>
            <div className="space-y-4">
              {groups.map((group) => (
                <section key={group.tool + group.kind} data-tool={group.tool} className="min-w-0 space-y-1">
                  <Body size="medium" component="h4" className="flex flex-wrap items-baseline gap-x-2 font-medium">
                    <span className="font-mono">{group.tool}</span>
                    <Note mono className="tabular-nums">
                      {group.rules.length}
                    </Note>
                    <Note className="font-normal">{group.named}</Note>
                  </Body>
                  <ul className="grid gap-x-4 gap-y-1 @3xl:grid-cols-2 @5xl:grid-cols-3">
                    {group.rules.map((rule) => (
                      <Body
                        size="small"
                        component="li"
                        key={rule.rule}
                        className={cn('border-s-2 ps-2 font-mono break-all', FENCE_EDGE[verdict])}
                        data-rule={rule.rule}
                      >
                        <span className="sr-only">{section.word}: </span>
                        {rule.rule}
                      </Body>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/**
 * The step's own fence rules, with a text filter and an All, Allowed, Denied switch over them (the kit's segmented button).
 * @param props.rules The step's own rules.
 */
export function StepTools({ rules }: { rules: readonly FenceRule[] }) {
  const [text, setText] = useState('');
  const [shown, setShown] = useState<'all' | RuleVerdict>('all');
  const allowed = rules.filter((rule) => rule.verdict === 'allow').length;
  const counts = { all: rules.length, allow: allowed, deny: rules.length - allowed };
  return (
    <Pane title="Tools" note="The rules this step's own file adds. Its agent's are on the Agent tab.">
      <div className="flex flex-col gap-3 @3xl:flex-row @3xl:items-end">
        <CutTextField
          label="Filter"
          hideLabel
          placeholder="Filter by tool or rule"
          value={text}
          onChange={setText}
          className="min-w-0 flex-1"
        />
        <SegmentedButton
          aria-label="Show"
          disallowEmptySelection
          selectedKeys={[shown]}
          onSelectionChange={(keys) => {
            const next = SWITCH.find(([key]) => keys.has(key));
            if (next) setShown(next[0]);
          }}
          className="@3xl:w-80"
        >
          {SWITCH.map(([key, word]) => (
            <Segment key={key} id={key}>
              {word} {counts[key]}
            </Segment>
          ))}
        </SegmentedButton>
      </div>
      <RuleSections rules={rules} shown={shown} text={text} />
    </Pane>
  );
}
