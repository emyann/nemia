import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { FactorySetting, FactorySettings, SettingReader } from 'objects';
import { Body, Disclosure, DisclosurePanel, DisclosureTrigger } from '@/components/ui/ds';
import { factorySettingsQuery } from '@/lib/api/settings';
import { ReadTrouble } from '../frame/ReadTrouble';
import { Count, Note, Pane } from '../step/page/Pane';
import { SettingEdit } from './SettingEdit';
import { UnreadFile } from './SettingReaders';

/** The step whose settings are drawn: its workflow, its name, and the agent that fills it, null for none. */
type Step = { workflow: string; step: string; agent: string | null };

/** Whether `reader` is the step itself. */
const isStep = (reader: SettingReader, { workflow, step }: Step) =>
  reader.kind === 'step' && reader.workflow === workflow && reader.name === step;

/** The settings a step's run reads: the step's own, then those its agent alone reads. */
const readIn = (settings: readonly FactorySetting[], step: Step) => {
  const own = settings.filter(({ readers }) => readers.some((reader) => isStep(reader, step)));
  const agents = settings.filter(
    (setting) => !own.includes(setting) && setting.readers.some((reader) => reader.kind === 'agent' && reader.name === step.agent),
  );
  return { own, agents };
};

/** The rows: the step's own, then its agent's under the agent's name. */
function Rows({
  read,
  own,
  agents,
  agent,
}: {
  read: FactorySettings;
  own: FactorySetting[];
  agents: FactorySetting[];
  agent: string | null;
}) {
  const rows = (settings: FactorySetting[]) => settings.map((setting) => <SettingEdit key={setting.name} read={read} setting={setting} />);
  return (
    <div className="flex min-w-0 flex-col" data-step-settings={own.length + agents.length}>
      {rows(own)}
      {agents.length > 0 && (
        <Body size="small" component="p" className="pt-3 text-on-surface-variant">
          Read by its agent <span className="font-mono">{agent}</span>
        </Body>
      )}
      {rows(agents)}
    </div>
  );
}

/**
 * The settings of the factory a step reads, or the agent that fills it reads, each changed in place, and the file that
 * was not read, which may hold more of them. Nothing is drawn where every file was read and it reads none, where the page is in no factory,
 * or while they are first read.
 * @param props.factory The factory the page is read in; none for no factory.
 * @param props.step The step: its workflow, its name and its agent.
 * @param props.folded Whether they stand behind one line, Settings and their count, for a page whose work is something else.
 */
export function StepSettings({ factory, step, folded = false }: { factory: string | undefined; step: Step; folded?: boolean }) {
  const [open, setOpen] = useState(false);
  const { data: read, error } = useQuery({ ...factorySettingsQuery(factory ?? ''), ...(factory === undefined && { enabled: false }) });
  if (read === undefined) return error === null ? null : <ReadTrouble what="the settings" error={error} size="small" />;
  const { own, agents } = readIn(read.settings, step);
  const count = own.length + agents.length;
  if (count === 0 && read.unread.length === 0) return null;
  const rows = count > 0 && <Rows read={read} own={own} agents={agents} agent={step.agent} />;
  const unread = <UnreadFile read={read} before="Some may be missing. " />;
  if (!folded)
    return (
      <Pane title="Settings" note="New runs only.">
        {unread}
        {rows}
      </Pane>
    );
  if (count === 0) return unread;
  return (
    <section aria-label="Settings" className="min-w-0">
      <Disclosure isExpanded={open} onExpandedChange={setOpen}>
        <DisclosureTrigger>
          <Body size="medium" component="span">
            Settings
            <Count n={count} />
          </Body>
        </DisclosureTrigger>
        <DisclosurePanel isUnstyled>
          <div hidden={!open} className="space-y-2 pt-1">
            <Note className="px-4">New runs only.</Note>
            {read.unread.length > 0 && <div className="px-4">{unread}</div>}
            {rows}
          </div>
        </DisclosurePanel>
      </Disclosure>
    </section>
  );
}
