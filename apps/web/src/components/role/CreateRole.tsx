/**
 * The dialog that creates a role in a factory, or for the whole store: its name, then its rules, each a resource found by typing, the verbs
 * it takes to tick, and the names it is limited to. What it offers is the api's own vocabulary (`RULE_VOCABULARY`), so no rule it writes is
 * a wrong one.
 */
import { RULE_VOCABULARY, type ResourceVerb, type RoleRule } from 'objects';
import { useRef, useState } from 'react';
import { CutComboBox, CutDialog, CutTextField, FormFields, FormSection } from '@/components/look';
import { Moving, MovingGroup } from 'ui/parts';
import { Body, Button, Checkbox, CheckboxGroup } from 'ui/ds';
import { createRole } from '@/lib/api/roles';
import { roleDraftStand } from '@/lib/roles';
import { RoleForm, useRoleWrite, type RoleWrite } from './RoleForm';

/** What Create asks: the role's name and its rules. */
type Asked = { name: string; rules: readonly RoleRule[] };

/** A rule as it is written: its key in the list, the resource's words, the verbs ticked and the names' words. */
type Written = { key: number; resource: string; verbs: readonly ResourceVerb[]; names: string };

/** The rule numbered `key`, nothing written in it. */
const blank = (key: number) => ({ key, resource: '', verbs: [], names: '' }) satisfies Written as Written;

/** The verbs the resource written as `words` takes, null where the api serves none of that name. */
const verbsOf = (words: string) => RULE_VOCABULARY.find((one) => one.resource === words.trim())?.verbs ?? null;

/** The rule as it would be sent: a resource the api serves, or null; its verbs; its names, one each. */
const draftOf = ({ resource, verbs, names }: Written) => ({
  resource: verbsOf(resource) === null ? null : resource.trim(),
  verbs,
  resourceNames: names.split(/[\s,]+/).filter((name) => name !== ''),
});

/** The fields of one rule. Another resource clears the verbs ticked for the one before. */
function RuleFields({ rule, onChange }: { rule: Written; onChange: (rule: Written) => void }) {
  const verbs = verbsOf(rule.resource);
  const typed = rule.resource.trim();
  const write = (resource: string) => {
    if (resource !== rule.resource) onChange({ ...rule, resource, verbs: [] });
  };
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <FormFields columns={2}>
        <CutComboBox
          label="Resource"
          text={rule.resource}
          onText={write}
          suggestions={RULE_VOCABULARY.filter((one) => one.resource.includes(typed)).map(({ resource }) => ({
            id: resource,
            label: resource,
          }))}
          onPick={write}
          onSubmit={write}
        />
        <CutTextField
          label="Names"
          description="Every name if blank"
          value={rule.names}
          onChange={(names) => onChange({ ...rule, names })}
        />
      </FormFields>
      <MovingGroup>
        {verbs && (
          <Moving key="verbs" moved="row">
            <CheckboxGroup
              aria-label="Verbs"
              value={[...rule.verbs]}
              onChange={(ticked) => onChange({ ...rule, verbs: verbs.filter((verb) => ticked.includes(verb)) })}
            >
              <div className="flex flex-wrap gap-x-5 gap-y-1">
                {verbs.map((verb) => (
                  <Checkbox key={verb} value={verb}>
                    <Body size="medium" component="span" className="font-mono">
                      {verb}
                    </Body>
                  </Checkbox>
                ))}
              </div>
            </CheckboxGroup>
          </Moving>
        )}
      </MovingGroup>
    </div>
  );
}

/** The rules, each under its number, with Remove where there is another; then Add a rule, which takes the focus as one goes. */
function Rules({ rules, onChange }: { rules: readonly Written[]; onChange: (rules: readonly Written[]) => void }) {
  const add = useRef<HTMLButtonElement>(null);
  return (
    <ul className="flex flex-col">
      <MovingGroup>
        {rules.map((rule, at) => (
          <Moving key={rule.key} as="li" moved="row" data-rule-draft>
            <div className="border-t border-outline-variant py-4">
              <FormSection legend={`Rule ${at + 1}`}>
                <RuleFields rule={rule} onChange={(next) => onChange(rules.map((one) => (one.key === next.key ? next : one)))} />
                {rules.length > 1 && (
                  <div>
                    <Button
                      variant="outlined"
                      size="xsmall"
                      aria-label={`Remove rule ${at + 1}`}
                      onPress={() => {
                        onChange(rules.filter((one) => one.key !== rule.key));
                        add.current?.focus({ preventScroll: true });
                      }}
                    >
                      Remove
                    </Button>
                  </div>
                )}
              </FormSection>
            </div>
          </Moving>
        ))}
      </MovingGroup>
      <li>
        <Button
          ref={add}
          variant="outlined"
          size="xsmall"
          onPress={() => onChange([...rules, blank(Math.max(...rules.map((one) => one.key)) + 1)])}
        >
          Add a rule
        </Button>
      </li>
    </ul>
  );
}

/** The form: the name, said where a role has it already; the rules, one at least; Create once the role is whole, and Cancel. */
function CreateForm({ taken, write }: { taken: readonly string[]; write: RoleWrite<Asked> }) {
  const [words, setWords] = useState('');
  const [rules, setRules] = useState<readonly Written[]>([blank(1)]);
  const name = words.trim();
  const drafts = rules.map(draftOf);
  const stand = write.pending ? 'ready' : roleDraftStand({ name, rules: drafts }, taken);
  const send = () =>
    write.send({
      name,
      rules: drafts.flatMap(({ resource, ...rest }) => (resource === null ? [] : [{ resources: [resource], ...rest }])),
    });
  return (
    <RoleForm
      label="Create a role"
      data-create-role={stand}
      write={write}
      not="Not created"
      verb="Create"
      isDisabled={stand !== 'ready'}
      onSend={send}
    >
      <div className="flex flex-col gap-1.5">
        <CutTextField label="Name" value={words} onChange={setWords} isInvalid={stand === 'taken'} />
        {stand === 'taken' && (
          <Body size="small" component="p" role="alert" data-name-taken className="m-0 text-failure">
            Name taken
          </Body>
        )}
      </div>
      <Rules rules={rules} onChange={setRules} />
    </RoleForm>
  );
}

/**
 * Create a role, open over the page: it closes once the page has read the new role, and stays with what was written where the write is
 * refused.
 */
export function CreateRole({
  factory,
  taken,
  isOpen,
  onClose,
}: {
  /** The factory the role is written in, null for the whole store. */
  factory: string | null;
  /** The names the roles of the factory, or of the store, have. */
  taken: readonly string[];
  isOpen: boolean;
  onClose: () => void;
}) {
  const write = useRoleWrite(({ name, rules }: Asked) => createRole(factory, name, rules), onClose);
  return (
    <CutDialog kind="yours" title="Create a role" fromYours isOpen={isOpen} pending={write.pending} onClose={write.close}>
      <CreateForm taken={taken} write={write} />
    </CutDialog>
  );
}
