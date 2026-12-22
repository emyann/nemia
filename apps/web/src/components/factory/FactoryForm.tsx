import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Template } from 'objects';
import { CutPress, RadioTile, RadioTileGroup } from '@/components/look';
import { Body, TextField } from '@/components/ui/ds';
import { applyTemplate, createFactory } from '@/lib/api/factories';
import { WriteRefusal } from '@/lib/api/read';
import { refusalPlaceOf, templateChoiceOf, type RefusalPlace, type TemplateChoice } from '@/lib/factoryForm';
import type { FactoryMade } from '@/lib/factoryStep';
import { offeredTemplates } from '@/lib/packages';
import { parameterReadsOf, setsOf, startWordOf } from '@/lib/templateParameters';
import { TemplateParameters } from './TemplateParameters';

/** The value of the tile that makes an empty factory: a word no template can be named. */
const NONE = '/none';

/** What a press sends: the factory's name, and the template it is made from with its settings, none for an empty one. */
type Sent = { readonly name: string; readonly from: { readonly template: string; readonly sets: readonly string[] } | undefined };

/** Whether a template can be applied: Nemia read it with no problem. */
const readable = (template: Template) => (template.status.problems ?? []).length === 0;

/** The tile `choice` selects, none while nothing is chosen. */
const tileOf = (choice: TemplateChoice) => (choice.kind === 'template' ? choice.name : choice.kind === 'none' ? NONE : null);

/** Where the form says `error`, the refusal of the create `sent`: what the api answered, or that nothing did. */
const placeOf = (error: Error, sent: Sent | undefined) =>
  refusalPlaceOf({
    status: error instanceof WriteRefusal ? error.status : null,
    fields: error instanceof WriteRefusal ? error.causes.flatMap((cause) => (cause.field === undefined ? [] : [cause.field])) : [],
    templated: sent?.from !== undefined,
  });

/** What a template's tile says under its name: its description, cut at two lines and whole on hover, or why it cannot be applied. */
function TileLine({ template }: { template: Template }) {
  if (!readable(template)) return (template.status.problems ?? []).join('; ');
  return (
    <span className="line-clamp-2" title={template.spec.description}>
      {template.spec.description}
    </span>
  );
}

/** What the chosen template gives the factory: its workflows and its agents, by name. */
function Gives({ template }: { template: Template }) {
  return (
    <dl data-template-gives className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
      <Body component="dt" size="medium" colorRole="on-surface-variant">
        Workflows
      </Body>
      <Body component="dd" size="medium" className="m-0">
        {template.status.workflows.join(', ')}
      </Body>
      <Body component="dt" size="medium" colorRole="on-surface-variant">
        Agents
      </Body>
      <Body component="dd" size="medium" className="m-0">
        {template.status.agents.join(', ')}
      </Body>
    </dl>
  );
}

/** The api's words for a refusal said at `place`, as an alert. */
function Refused({ place, words }: { place: Exclude<RefusalPlace, 'name'>; words: string }) {
  return (
    <Body component="p" size="small" role="alert" data-factory-refused={place} className="m-0 break-words text-failure">
      {words}
    </Body>
  );
}

/**
 * What the form holds and does: the name and the template chosen, its parameters' values, the create that is out or refused, and where
 * the refusal is said. The choice is read again from `templates` each time (`templateChoiceOf`), and an edit of what caused a refusal
 * takes it away.
 */
function useFactoryForm(
  templates: readonly Template[],
  asked: string | undefined,
  onMade: (name: string, how: FactoryMade) => void,
  onNameRefused: () => void,
) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<TemplateChoice | undefined>(undefined);
  const [given, setGiven] = useState<{ template: string; values: Record<string, string> }>({ template: '', values: {} });
  const offered = offeredTemplates(templates);
  const choice = templateChoiceOf({ asked, picked, readable: offered.filter(readable).map((t) => t.metadata.name) });
  const chosen = choice.kind === 'template' ? offered.find((t) => t.metadata.name === choice.name && readable(t)) : undefined;
  const reads = parameterReadsOf(chosen?.spec.parameters ?? {});
  const kept = given.template === chosen?.metadata.name ? given.values : {};
  const values = Object.fromEntries(reads.map((read) => [read.name, kept[read.name] ?? startWordOf(read)]));
  const create = useMutation({
    mutationFn: (sent: Sent) =>
      sent.from === undefined ? createFactory(sent.name) : applyTemplate(sent.name, sent.from.template, sent.from.sets),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['factories'] });
      void queryClient.invalidateQueries({ queryKey: ['readiness'] });
    },
    onError: (error, sent) => {
      if (placeOf(error, sent) === 'name') onNameRefused();
    },
  });
  const refused = create.error === null ? undefined : { place: placeOf(create.error, create.variables), words: create.error.message };
  const edited = (place: RefusalPlace) => {
    if (refused?.place === place) create.reset();
  };
  const ready = name.trim() !== '' && (choice.kind === 'none' || chosen !== undefined) && !create.isPending;
  return {
    name,
    onName: (text: string) => {
      setName(text);
      edited('name');
    },
    offered,
    choice,
    chosen,
    unknown: picked === undefined && !offered.some((t) => t.metadata.name === asked) ? asked : undefined,
    onPick: (tile: string) => {
      setPicked(tile === NONE ? { kind: 'none' } : { kind: 'template', name: tile });
      setGiven({ template: '', values: {} });
      edited('template');
    },
    reads,
    values,
    onValue: (parameter: string, value: string) => {
      setGiven({ template: chosen?.metadata.name ?? '', values: { ...values, [parameter]: value } });
      edited('template');
    },
    refused,
    pending: create.isPending,
    ready,
    send: () => {
      if (!ready) return;
      const from = chosen && { template: chosen.metadata.name, sets: setsOf(reads, values) };
      create.mutate(
        { name: name.trim(), from },
        { onSuccess: (_answer, sent) => onMade(sent.name, sent.from === undefined ? 'scratch' : 'template') },
      );
    },
  };
}

/**
 * The template the factory is made from: a tile for each offered, one Nemia cannot read disabled with its problems, and No template last;
 * under them what the chosen one gives and its parameters, then its refusal.
 */
function TemplateField({ form }: { form: ReturnType<typeof useFactoryForm> }) {
  const { chosen, refused } = form;
  return (
    <div className="flex flex-col gap-4">
      <RadioTileGroup label="Template" layout="column" value={tileOf(form.choice)} onChange={form.onPick} isDisabled={form.pending}>
        {form.offered.map((template) => (
          <RadioTile
            key={template.metadata.name}
            value={template.metadata.name}
            data-template-offer={template.metadata.name}
            isDisabled={!readable(template)}
            title={template.metadata.name}
            description={<TileLine template={template} />}
          />
        ))}
        <RadioTile value={NONE} data-template-none title="No template" description="An empty factory." />
      </RadioTileGroup>
      {form.unknown !== undefined && (
        <Body component="p" size="medium" data-template-unknown className="m-0 break-words">
          {`No template named ${form.unknown}.`}
        </Body>
      )}
      {chosen !== undefined && (
        <>
          <Gives template={chosen} />
          <TemplateParameters
            key={chosen.metadata.name}
            template={chosen}
            reads={form.reads}
            values={form.values}
            onChange={form.onValue}
            isDisabled={form.pending}
          />
        </>
      )}
      {refused?.place === 'template' && <Refused place="template" words={refused.words} />}
    </div>
  );
}

/**
 * The one form that creates a factory, of the New factory page and of the welcome's factory step: a name, the template it is made from
 * or none, and that template's parameters, those it asks open and the rest folded. It starts on the template the address asks, or the
 * first one offered. A parameter left at its default is not sent, and another template picked starts its fields again. A refusal is said
 * in the api's words beside what caused it (`refusalPlaceOf`): under the name, which takes the focus, under the template, or beside
 * Create; it goes once what caused it is edited. Once the api answered, the factories are read again and `onMade` is told the factory's
 * name and how it was made, unless the person has left the form by then: they stay where they went.
 */
export function FactoryForm({
  templates,
  asked,
  startsOnName = false,
  onMade,
}: {
  templates: readonly Template[];
  /** The template the address names; none where it names none. */
  asked?: string;
  /** Whether the name takes the focus as the form comes, on a page that is the form alone. */
  startsOnName?: boolean;
  onMade: (name: string, how: FactoryMade) => void;
}) {
  const nameBox = useRef<HTMLDivElement>(null);
  const focusName = () => nameBox.current?.querySelector('input')?.focus();
  const form = useFactoryForm(templates, asked, onMade, focusName);
  useEffect(() => {
    if (startsOnName) nameBox.current?.querySelector('input')?.focus();
  }, [startsOnName]);
  const { refused } = form;
  return (
    <form
      data-factory-form
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        form.send();
      }}
    >
      <div ref={nameBox}>
        <TextField
          label="Name"
          placeholder="my-app"
          isRequired
          validationBehavior="aria"
          value={form.name}
          onChange={form.onName}
          isReadOnly={form.pending}
          isInvalid={refused?.place === 'name'}
          errorMessage={refused?.place === 'name' ? refused.words : undefined}
        />
      </div>
      <TemplateField form={form} />
      <div className="flex flex-col items-start gap-3">
        {refused?.place === 'form' && <Refused place="form" words={refused.words} />}
        <CutPress type="submit" data-factory-make isDisabled={!form.ready} pending={form.pending}>
          Create factory
        </CutPress>
      </div>
    </form>
  );
}
