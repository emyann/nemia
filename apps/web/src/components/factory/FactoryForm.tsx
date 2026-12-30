import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Template } from 'objects';
import { Form, FormField, FormFields, TrustTag } from '@/components/look';
import { RadioTile, RadioTileGroup } from 'ui/parts';
import { Body } from 'ui/ds';
import { applyTemplate, createFactory } from '@/lib/api/factories';
import type { CatalogTemplate } from '@/lib/catalogTemplates';
import { templateChoiceOf, type RefusalPlace, type TemplateChoice } from '@/lib/factoryForm';
import type { FactoryMade } from '@/lib/factoryStep';
import { offeredTemplates } from '@/lib/packages';
import { settingReadsOf, setsOf, startWordOf } from '@/lib/templateSettings';
import { CatalogPlan, placeOf, rereadFactories, useCatalogPlan } from './CatalogPlan';
import { TemplateSettings } from './TemplateSettings';

/** The value of the tile that makes an empty factory: a word no template can be named. */
const NONE = '/none';

/** What a press sends: the factory's name, and the template it is made from with its settings, none for an empty one. */
type Sent = { readonly name: string; readonly from: { readonly template: string; readonly sets: readonly string[] } | undefined };

/** Whether a template can be applied: Nemia read it with no problem. */
const readable = (template: Template) => (template.status.problems ?? []).length === 0;

/** The tile `choice` selects, none while nothing is chosen. */
const tileOf = (choice: TemplateChoice) => (choice.kind === 'template' ? choice.name : choice.kind === 'none' ? NONE : null);

/** What a template's tile says under its name: its description, cut at two lines and whole on hover, or why it cannot be applied. */
function TileLine({ template }: { template: Template }) {
  if (!readable(template)) return (template.status.problems ?? []).join('; ');
  return (
    <span className="line-clamp-2" title={template.spec.description}>
      {template.spec.description}
    </span>
  );
}

/** What the tile of a catalog's template says under its name: its description, cut as `TileLine`'s, its catalog and the trust label. */
function CatalogLine({ template: { description, catalog, trust } }: { template: CatalogTemplate }) {
  return (
    <>
      {description !== null && (
        <span className="line-clamp-2" title={description}>
          {description}
        </span>
      )}
      <span className="mt-1 flex min-w-0 flex-wrap items-center gap-2">
        <span className="min-w-0 font-mono break-all">{catalog}</span>
        <TrustTag trust={trust} />
      </span>
    </>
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
function Refused({ place, words }: { place: Exclude<RefusalPlace, 'name' | 'plan'>; words: string }) {
  return (
    <Body component="p" size="small" role="alert" data-factory-refused={place} className="m-0 break-words text-failure">
      {words}
    </Body>
  );
}

/** The settings of the template `chosen` with what the person gave them, each at its default until then; another template starts again. */
function useSettings(chosen: Template | undefined) {
  const [given, setGiven] = useState<{ template: string; values: Record<string, string> }>({ template: '', values: {} });
  const reads = settingReadsOf(chosen?.spec.settings ?? {});
  const kept = given.template === chosen?.metadata.name ? given.values : {};
  const values = Object.fromEntries(reads.map((read) => [read.name, kept[read.name] ?? startWordOf(read)]));
  return {
    reads,
    values,
    give: (setting: string, value: string) => setGiven({ template: chosen?.metadata.name ?? '', values: { ...values, [setting]: value } }),
    clear: () => setGiven({ template: '', values: {} }),
  };
}

/** The create of an empty factory or of one from a template Nemia builds in, and where its refusal is said. */
function useCreate(onNameRefused: () => void) {
  const queryClient = useQueryClient();
  const fromOf = (sent: Sent | undefined) => (sent?.from === undefined ? 'none' : 'builtin');
  const create = useMutation({
    mutationFn: (sent: Sent) =>
      sent.from === undefined ? createFactory(sent.name) : applyTemplate(sent.name, sent.from.template, sent.from.sets),
    onSuccess: () => rereadFactories(queryClient),
    onError: (error, sent) => {
      if (placeOf(error, fromOf(sent)) === 'name') onNameRefused();
    },
  });
  const { error, variables } = create;
  return { create, refused: error === null ? null : { place: placeOf(error, fromOf(variables)), words: error.message } };
}

/**
 * What the form holds and does: the name and the template chosen, its settings' values, the create that is out or refused, where the
 * refusal is said, and for a catalog's template its plan (`useCatalogPlan`), previewed by the form's press or by picking it with a name
 * typed. The choice is read again from the templates each time (`templateChoiceOf`); an edit of what caused a refusal takes it away,
 * another pick takes any away, and either an edit of the name or another pick drops the plan. The refusal said is the one of what the
 * form is on: the plan's for a catalog's template, the create's for any other.
 */
function useFactoryForm(
  { templates, catalogs, asked, onMade }: Pick<FormProps, 'templates' | 'catalogs' | 'asked' | 'onMade'>,
  onNameRefused: () => void,
) {
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<TemplateChoice | undefined>(undefined);
  const offered = offeredTemplates(templates);
  const listed = catalogs ?? [];
  const choice = templateChoiceOf({
    asked,
    picked,
    readable: [...offered.filter(readable).map((t) => t.metadata.name), ...listed.map((t) => t.source)],
  });
  const chosenName = choice.kind === 'template' ? choice.name : undefined;
  const chosen = offered.find((t) => t.metadata.name === chosenName && readable(t));
  const source = listed.find((t) => t.source === chosenName)?.source;
  const settings = useSettings(chosen);
  const { create, refused } = useCreate(onNameRefused);
  const planned = useCatalogPlan(name, (made) => onMade(made, 'template'), onNameRefused);
  const edited = (place: RefusalPlace) => {
    if (refused?.place === place) create.reset();
  };
  const out = create.isPending || planned.out;
  const ready = name.trim() !== '' && (choice.kind === 'none' || chosen !== undefined || source !== undefined) && !out;
  const send = () => {
    if (!ready) return;
    if (source !== undefined) return planned.preview(source, 'press');
    const from = chosen && { template: chosen.metadata.name, sets: setsOf(settings.reads, settings.values) };
    create.mutate(
      { name: name.trim(), from },
      { onSuccess: (_answer, sent) => onMade(sent.name, sent.from === undefined ? 'scratch' : 'template') },
    );
  };
  const press =
    source === undefined
      ? { label: 'Create factory', onSend: send, pending: create.isPending, isDisabled: !ready }
      : { label: 'Preview', onSend: send, pending: planned.reading, isDisabled: !ready, quiet: true };
  return {
    name,
    onName: (text: string) => {
      setName(text);
      edited('name');
      planned.drop();
    },
    offered,
    listed,
    choice,
    chosen,
    unknown: choice.kind === 'unchosen' && !offered.some((t) => t.metadata.name === asked) ? asked : undefined,
    onPick: (tile: string) => {
      setPicked(tile === NONE ? { kind: 'none' } : { kind: 'template', name: tile });
      settings.clear();
      create.reset();
      planned.forget();
      if (name.trim() !== '' && listed.some((t) => t.source === tile)) planned.preview(tile, 'pick');
    },
    reads: settings.reads,
    values: settings.values,
    onValue: (setting: string, value: string) => {
      settings.give(setting, value);
      edited('template');
    },
    refused: source === undefined ? refused : planned.refused,
    creating: create.isPending,
    out,
    planned,
    action: planned.plan === null ? press : undefined,
  };
}

/**
 * The template the factory is made from: a tile for each offered, one Nemia cannot read disabled with its problems, then one for each a
 * catalog lists, and No template last; under them what the chosen one gives and its settings, then its refusal. The tiles take no pick
 * while a preview or a create is out, and keep the focus while it is a preview.
 */
function TemplateField({ form }: { form: ReturnType<typeof useFactoryForm> }) {
  const { chosen, refused } = form;
  return (
    <FormFields>
      <RadioTileGroup
        label="Template"
        layout="column"
        value={tileOf(form.choice)}
        onChange={form.onPick}
        isDisabled={form.creating}
        pending={form.planned.out}
      >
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
        {form.listed.map((template) => (
          <RadioTile
            key={template.source}
            value={template.source}
            data-template-offer={template.source}
            data-template-catalog={template.catalog}
            title={template.name}
            description={<CatalogLine template={template} />}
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
          <TemplateSettings
            key={chosen.metadata.name}
            template={chosen}
            reads={form.reads}
            values={form.values}
            onChange={form.onValue}
            isDisabled={form.creating}
          />
        </>
      )}
      {refused?.place === 'template' && <Refused place="template" words={refused.words} />}
    </FormFields>
  );
}

/** What the form is given. */
type FormProps = {
  templates: readonly Template[];
  /** The templates the catalogs list, each made by a plan previewed; none where the page offers none. */
  catalogs?: readonly CatalogTemplate[];
  /** The template the address names, a catalog's as `<name>@<catalog>`; none where it names none. */
  asked?: string;
  /** Whether the name takes the focus as the form comes, on a page that is the form alone. */
  startsOnName?: boolean;
  onMade: (name: string, how: FactoryMade) => void;
};

/**
 * The one form that creates a factory, of the New factory page and of the welcome's factory step: a name, the template it is made from
 * or none, and that template's settings, those it asks open and the rest folded. It starts on the template the address asks, or the
 * first one offered. A setting left at its default is not sent, and another template picked starts its fields again. A template a catalog
 * lists is made only by the plan the api previews, drawn under the form with the press that files it (`CatalogPlan`): the form's own press
 * is then Preview, and it has none while a plan stands. A refusal is said in the api's words beside what caused it (`refusalPlaceOf`):
 * under the name, which takes the focus, under the template, in the plan's place, or beside Create; it goes once what caused it is
 * edited or another template is picked. Once the api answered, the factories are read again and `onMade` is told the factory's name and
 * how it was made, unless the person has left the form by then: they stay where they went.
 */
export function FactoryForm({ startsOnName = false, ...given }: FormProps) {
  const nameBox = useRef<HTMLDivElement>(null);
  const focusName = () => nameBox.current?.querySelector('input')?.focus();
  const form = useFactoryForm(given, focusName);
  useEffect(() => {
    if (startsOnName) nameBox.current?.querySelector('input')?.focus();
  }, [startsOnName]);
  const { refused } = form;
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <Form data-factory-form refusal={refused?.place === 'form' && <Refused place="form" words={refused.words} />} action={form.action}>
        <div ref={nameBox}>
          <FormField
            label="Name"
            placeholder="my-app"
            isRequired
            value={form.name}
            onChange={form.onName}
            isReadOnly={form.out}
            isInvalid={refused?.place === 'name'}
            errorMessage={refused?.place === 'name' ? refused.words : undefined}
          />
        </div>
        <TemplateField form={form} />
      </Form>
      <CatalogPlan planned={form.planned} />
    </div>
  );
}
