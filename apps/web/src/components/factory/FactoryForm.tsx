import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Template } from 'objects';
import { PackageProblems } from '@/components/library/PackageParts';
import { Form, FormField, FormFields, ReadTrouble, TrustTag } from '@/components/look';
import { RadioTile, RadioTileGroup, Reading } from 'ui/parts';
import { Body, Skeleton } from 'ui/ds';
import { applyTemplate, createFactory } from '@/lib/api/factories';
import { templateQuery } from '@/lib/api/templates';
import type { CatalogTemplate } from '@/lib/catalogTemplates';
import { templateChoiceOf, type RefusalPlace, type TemplateChoice } from '@/lib/factoryForm';
import type { FactoryMade } from '@/lib/factoryStep';
import { offeredTemplates } from '@/lib/packages';
import { fieldlessOf, settingReadsOf, setsOf, startWordOf, valuesWith } from '@/lib/templateSettings';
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

/** What a person gave a template's settings: each field's value, and the `--set` words of a way out no field holds. */
type Given = { readonly template: string; readonly values: Record<string, string>; readonly fieldless: readonly string[] };

/** Nothing given, of no template. */
const NOTHING: Given = { template: '', values: {}, fieldless: [] };

/**
 * The settings of the template `chosen` with what the person gave them, each at its default until then; another template starts again. A
 * way out may give a setting the form draws no field for: its word is kept beside the fields' and sent with them.
 */
function useSettings(chosen: Template | undefined) {
  const [given, setGiven] = useState(NOTHING);
  const reads = settingReadsOf(chosen?.spec.settings ?? {});
  const kept = given.template === chosen?.metadata.name ? given : NOTHING;
  const values = Object.fromEntries(reads.map((read) => [read.name, kept.values[read.name] ?? startWordOf(read)]));
  const keep = (next: Omit<Given, 'template'>) => setGiven({ template: chosen?.metadata.name ?? '', ...next });
  return {
    reads,
    values,
    sets: [...setsOf(reads, values), ...kept.fieldless],
    give: (setting: string, value: string) => keep({ values: { ...values, [setting]: value }, fieldless: kept.fieldless }),
    lay: (sets: readonly string[]) => keep({ values: valuesWith(reads, values, sets), fieldless: fieldlessOf(reads, sets) }),
    clear: () => setGiven(NOTHING),
  };
}

/** The template a catalog lists that is chosen, read once it is: none while it is out, and why where it could not be read. */
function useListed(source: string | undefined) {
  const { data, error } = useQuery({ ...templateQuery(source ?? ''), enabled: source !== undefined });
  return { template: data, error };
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
 * refusal is said, and for a catalog's template what the api read of it and its plan (`useCatalogPlan`), previewed by the form's press
 * once it is read. The choice is read again from the templates each time (`templateChoiceOf`); an edit of what caused a refusal takes it
 * away, another pick takes any away, and an edit of the name or of a setting, or another pick, drops the plan. The refusal said is the
 * one of what the form is on: the plan's for a catalog's template, the create's for any other.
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
  const read = useListed(source);
  const from = chosen ?? (read.template && readable(read.template) ? read.template : undefined);
  const settings = useSettings(from);
  const { create, refused } = useCreate(onNameRefused);
  const planned = useCatalogPlan(name, (made) => onMade(made, 'template'), onNameRefused, settings.lay);
  const edited = (place: RefusalPlace) => {
    if (refused?.place === place) create.reset();
  };
  const out = create.isPending || planned.out;
  const ready = name.trim() !== '' && (choice.kind === 'none' || from !== undefined) && !out;
  const send = () => {
    if (!ready) return;
    if (source !== undefined) return planned.preview(source, settings.sets);
    create.mutate(
      { name: name.trim(), from: from && { template: from.metadata.name, sets: settings.sets } },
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
    from,
    read: source === undefined ? undefined : read,
    unknown: choice.kind === 'unchosen' && !offered.some((t) => t.metadata.name === asked) ? asked : undefined,
    onPick: (tile: string) => {
      setPicked(tile === NONE ? { kind: 'none' } : { kind: 'template', name: tile });
      settings.clear();
      create.reset();
      planned.drop();
    },
    reads: settings.reads,
    values: settings.values,
    onValue: (setting: string, value: string) => {
      settings.give(setting, value);
      edited('template');
      planned.dropPlan();
    },
    refused: source === undefined ? refused : planned.refused,
    creating: create.isPending,
    out,
    planned,
    action: planned.plan === null ? press : undefined,
  };
}

/** What stands for a catalog's chosen template that cannot be filled in: its read still out, why it failed, or the problems it has. */
function Unfilled({ read: { template, error } }: { read: ReturnType<typeof useListed> }) {
  if (template !== undefined) return <PackageProblems problems={template.status.problems} />;
  if (error !== null) return <ReadTrouble what="the template" error={error} />;
  return (
    <Reading label="Reading template…" className="flex flex-col gap-3">
      <Skeleton className="h-12" />
      <Skeleton className="h-14" />
    </Reading>
  );
}

/**
 * The template the factory is made from: a tile for each offered, one Nemia cannot read disabled with its problems, then one for each a
 * catalog lists, and No template last; under them what the chosen one gives and its settings, or what stands for a catalog's not read,
 * then its refusal. The tiles take no pick while a preview or a create is out, and keep the focus while it is a preview.
 */
function TemplateField({ form }: { form: ReturnType<typeof useFactoryForm> }) {
  const { from, refused } = form;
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
      {from === undefined && form.read !== undefined && <Unfilled read={form.read} />}
      {from !== undefined && (
        <>
          <Gives template={from} />
          <TemplateSettings
            key={from.metadata.name}
            template={from}
            reads={form.reads}
            values={form.values}
            onChange={form.onValue}
            isDisabled={form.out}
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
 * The one form that creates a factory, of the New factory page and of the welcome's factory step: a name, the template it is made from or
 * none, and that template's settings, those it asks open and the rest folded. It starts on the template the address asks, or the first
 * one offered. A setting left at its default is not sent, and another template picked starts its fields again. A template a catalog lists
 * is read once chosen, and is made only by the plan the api previews, drawn under the form with the press that files it (`CatalogPlan`):
 * the form's own press is then Preview, and it has none while a plan stands. A refusal is said in the api's words beside what caused it
 * (`refusalPlaceOf`): under the name, which takes the focus, under the template, in the plan's place, or beside Create; it goes once what
 * caused it is edited or another template is picked. Once the api answered, the factories are read again and `onMade` is told the
 * factory's name and how it was made, unless the person has left the form by then: they stay where they went.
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
