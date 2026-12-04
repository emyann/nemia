import type { ReactNode } from 'react';
import type { ReadinessPiece } from 'objects';
import { CutFrame, Pending } from '@/components/look';
import { Button } from '@/components/ui/ds';
import { fixKeyOf, type HarnessChoiceRow, shownFixes, startOf } from '@/lib/setup';
import { PieceFixes, type Starts } from './ReadinessList';

/** A harness the question offers: its pieces as the read answered them. */
type Choice = HarnessChoiceRow<ReadinessPiece>;

/**
 * The harness the read reports being activated, whoever started it: its row, the install's run as it is followed, whether it is in place,
 * and its two checks once it is (`HarnessChecks`).
 */
type Activation = { choice: Choice; run?: ReactNode; installed: boolean; checks?: ReactNode };

/** A harness whose last install failed: its name, and the install's run as it is followed, drawn under its option. */
type Failed = { name: string; run: ReactNode };

/**
 * One harness offered: the install piece's sentence as its title, the harness as the read names it, and Activate, which reads Activate
 * again, the failed install's run shown under it, where the harness's last install failed (`run`).
 */
function Option({ choice, starts, run }: { choice: Choice; starts: Starts; run?: ReactNode }) {
  const install = choice.install;
  const shown = shownFixes(install)[0];
  const key = shown === undefined ? undefined : fixKeyOf(install, shown.fix, shown.i);
  const pending = key !== undefined && starts.starting === key;
  const refused = key !== undefined && starts.refused?.key === key ? starts.refused.message : undefined;
  return (
    <li
      data-harness-option={choice.name}
      {...(run === undefined ? {} : { 'data-harness-failed': '' })}
      className="flex flex-col gap-2 py-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-body-medium break-words text-on-surface">{install.message}</span>
          <span className="font-mono text-body-small break-all text-on-surface-variant">{choice.name}</span>
        </div>
        {shown !== undefined && key !== undefined && shown.fix.startable && (
          <Button
            variant="outlined"
            size="xsmall"
            icon={pending ? Pending : undefined}
            data-harness-activate
            isDisabled={pending}
            onPress={() => starts.onStart(startOf(install, shown.fix, shown.i, {}), key)}
          >
            {pending ? 'Starting…' : run === undefined ? 'Activate' : 'Activate again'}
          </Button>
        )}
      </div>
      {run}
      {refused !== undefined && (
        <p role="alert" data-fix-refused className="text-body-small break-words text-failure">
          Not started. The api refused it: {refused}
        </p>
      )}
    </li>
  );
}

/** What the activation says of where it stands: installing, installed and to sign in, or installed and signed in. */
const activationSaid = (activation: Activation) => {
  if (!activation.installed) return 'The server installs it: its output shows here as it runs.';
  return activation.choice.signIn?.state === 'met'
    ? 'It is installed and signed in: a session can start on it.'
    : 'It is installed. Sign it in, and a session can start on it.';
};

/**
 * The first visit's question, over the readiness list: which harness to activate, one option for each the read declares
 * (`harnessChoices`) — the sentence its install piece says, and Activate, which starts the install's fix (`onStart`) — and
 * Skip, where it is given, which keeps the skip in this browser (`onSkip`). A harness whose install failed (`failed`) shows
 * the install's run under its option, which offers Activate again, the others and Skip still offered. Once the read reports
 * one being activated (`activation`), it shows that harness alone: the install's run as it is followed, then, the install in
 * place, its sign-in piece's fixes — a command to type with the control that copies it, or a fix the server runs, started
 * the same way — and its two checks. `lead`, where it is given, says in its place what the question is for (the welcome's
 * one line), and `level` the rank of its heading on its page (3 where it is left out).
 */
export function HarnessChoice({
  choices,
  activation,
  failed,
  onSkip,
  lead,
  level = 3,
  ...starts
}: { choices: readonly Choice[]; activation?: Activation; failed?: Failed; onSkip?: () => void; lead?: string; level?: 2 | 3 } & Starts) {
  const signIn = activation?.choice.signIn;
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <CutFrame size={12}>
      <section
        data-harness-choice={activation === undefined ? 'asked' : activation.installed ? 'installed' : 'installing'}
        aria-labelledby="harness-choice"
        className="flex flex-col gap-3 p-4"
      >
        <header className="flex flex-col gap-1">
          <Heading id="harness-choice" className="text-title-small font-title-small">
            {activation === undefined ? 'Which harness should run your sessions?' : 'Activating the harness'}
          </Heading>
          <p className="text-body-medium text-on-surface-variant">
            {activation === undefined
              ? (lead ??
                'A session runs on a harness this server installs for you. Activate one now, or skip and activate one from the list below when you need it.')
              : activationSaid(activation)}
          </p>
        </header>
        {activation === undefined ? (
          <>
            <ul className="flex flex-col divide-y divide-outline-variant">
              {choices.map((choice) => (
                <Option key={choice.name} choice={choice} starts={starts} {...(failed?.name === choice.name ? { run: failed.run } : {})} />
              ))}
            </ul>
            {onSkip !== undefined && (
              <div>
                <Button variant="outlined" size="xsmall" data-harness-skip onPress={onSkip}>
                  Skip for now
                </Button>
              </div>
            )}
          </>
        ) : (
          <div data-harness-option={activation.choice.name} className="flex flex-col gap-3">
            {activation.run}
            {activation.installed && signIn !== undefined && signIn.state !== 'met' && (
              <div data-harness-sign-in={signIn.name} className="flex flex-col gap-2">
                <p className="text-body-medium break-words text-on-surface">{signIn.message}</p>
                <PieceFixes piece={signIn} starts={starts} />
              </div>
            )}
            {activation.installed && signIn?.state === 'met' && (
              <p data-harness-sign-in={signIn.name} className="text-body-medium break-words text-on-surface">
                {signIn.message}
              </p>
            )}
            {activation.installed && activation.checks}
          </div>
        )}
      </section>
    </CutFrame>
  );
}

/** The question skipped in this browser, while no harness is activated: one line saying so, and Ask again, which forgets the skip. */
export function HarnessSkipped({ onAskAgain }: { onAskAgain: () => void }) {
  return (
    <p data-harness-choice="skipped" className="flex flex-wrap items-center gap-2 text-body-medium text-on-surface-variant">
      No harness is activated, and the question is skipped in this browser: activate one from the list below, or
      <Button variant="outlined" size="xsmall" data-harness-ask-again onPress={onAskAgain}>
        ask again
      </Button>
    </p>
  );
}
