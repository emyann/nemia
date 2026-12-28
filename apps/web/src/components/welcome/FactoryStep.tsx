import { useState } from 'react';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import type { Milestone } from 'objects';
import { CutButton, PageName, TextLink, CutPress } from '@/components/look';
import { Pending } from 'ui/parts';
import { Body } from 'ui/ds';
import { useHerSheet } from '@/components/frame/HerSheet';
import { factoryNamesQuery } from '@/lib/api/factories';
import { milestonesQuery } from '@/lib/api/readiness';
import { templatesQuery } from '@/lib/api/templates';
import { factoryStepOf, type FactoryMade, type FactoryWay } from '@/lib/factoryStep';
import { MILESTONE_LINKS, MILESTONE_NAMES } from '@/lib/gettingStarted';
import { FactoryForm } from '../factory/FactoryForm';
import { FactoryGuide } from './FactoryGuide';
import { FactoryWays } from './FactoryWays';

/** How often the milestones are read while her chat may be filing the factory. */
const WATCH_EVERY_MS = 3_000;

/**
 * The welcome's factory step, at `/welcome/factory`: one question, how to make a first factory, two tiles (Talk to Nemia, Use a
 * form) and the chosen way's panel, the form the one that creates any factory (`FactoryForm`); once the store holds a factory, the
 * factory made and Next to the next milestone, and after an empty one made here, the short guide. What it shows is `factoryStepOf`, over
 * the store's milestones as the api reads them (read every few seconds while her chat is the way, so a factory she files moves the step
 * on) and the write this page made. Its skip leaves for the board on every screen.
 */
export function FactoryStep() {
  const her = useHerSheet();
  const [way, setWay] = useState<FactoryWay | undefined>(undefined);
  const [asked, setAsked] = useState(false);
  const [made, setMade] = useState<{ how: FactoryMade; name: string } | undefined>(undefined);
  const { data: templates } = useSuspenseQuery(templatesQuery);
  const milestones = useSuspenseQuery({
    ...milestonesQuery,
    refetchInterval: (query) =>
      way === 'nemia' && query.state.data?.milestones.find((m) => m.name === 'factory')?.state !== 'done' ? WATCH_EVERY_MS : 60_000,
  });
  const factory = milestones.data.milestones.find((m) => m.name === 'factory');
  const screen = factoryStepOf({ filed: factory?.state === 'done', way, made: made?.how });
  const next: Milestone | undefined = milestones.data.milestones.find(
    (m) => m.name !== 'harness' && m.name !== 'factory' && m.state !== 'done',
  )?.name;
  const nextLink = next === undefined ? undefined : MILESTONE_LINKS[next];
  const done = screen === 'made' || screen === 'guide';
  return (
    <article data-factory-step={screen} className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <PageName>Your first factory</PageName>
        <p className="text-body-medium text-on-surface-variant">Where your workflows run, with the agents it hires.</p>
      </header>
      {done ? (
        <FactoryMadeWords
          made={made?.name}
          volumeDone={milestones.data.milestones.some((m) => m.name === 'volume' && m.state === 'done')}
        />
      ) : (
        <>
          <FactoryWays value={way} onChange={setWay} />
          {screen === 'nemia' && (
            <NemiaPanel
              waiting={asked || her.open}
              onTalk={() => {
                setAsked(true);
                her.show();
              }}
            />
          )}
          {screen === 'form' && (
            <section data-factory-panel="form">
              <FactoryForm templates={templates} onMade={(name, how) => setMade({ how, name })} />
            </section>
          )}
        </>
      )}
      {screen === 'guide' && <FactoryGuide />}
      <footer className="flex flex-wrap items-center justify-between gap-3">
        <TextLink to="/" data-welcome-skip>
          Skip
        </TextLink>
        {done && (
          <CutButton data-welcome-next to={nextLink ?? '/'}>
            {next === undefined ? 'Done' : `Next: ${MILESTONE_NAMES[next].toLowerCase()}`}
          </CutButton>
        )}
      </footer>
    </article>
  );
}

/**
 * The panel of Talk to Nemia: the press that opens her chat, under what this page does next, or, once she was asked (`waiting`), the
 * wait for the factory she makes.
 */
function NemiaPanel({ waiting, onTalk }: { waiting: boolean; onTalk: () => void }) {
  return (
    <section data-factory-panel="nemia" className="flex flex-col items-start gap-3">
      <div role="status" className="flex items-center gap-2 text-on-surface-variant">
        {waiting && <Pending />}
        <Body size="medium" component="p" className="m-0">
          {waiting ? 'Waiting for your factory…' : 'This page moves on once she makes it.'}
        </Body>
      </div>
      <CutPress data-factory-talk onPress={onTalk}>
        Talk to Nemia
      </CutPress>
    </section>
  );
}

/**
 * What the made screen says: the factory this page made, else the factories the store holds, read as the screen comes (the default
 * factory left out), so one Nemia filed in her chat or one filed at a terminal is named; and, while the store's volume milestone is not
 * done, that it has no volume yet.
 */
function FactoryMadeWords({ made, volumeDone }: { made: string | undefined; volumeDone: boolean }) {
  const names = useQuery({ ...factoryNamesQuery, enabled: made === undefined });
  const held = names.data ?? [];
  return (
    <section data-factory-made aria-label="The factory made" className="flex flex-col gap-2">
      <p data-factory-named className="m-0 text-body-large text-on-surface">
        {made !== undefined
          ? `${made} is made.`
          : held.length === 0
            ? 'Factory made.'
            : `${held.length === 1 ? 'Your factory' : 'Your factories'}: ${held.join(', ')}.`}
      </p>
      {!volumeDone && (
        <p data-factory-no-volume className="m-0 text-body-medium text-on-surface-variant">
          No folders. Runs need one.
        </p>
      )}
    </section>
  );
}
