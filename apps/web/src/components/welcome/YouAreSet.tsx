import { useSuspenseQuery } from '@tanstack/react-query';
import { CutButton, PageName, TextLink } from '@/components/look';
import { factoriesQuery, type Factory } from '@/lib/api/factories';
import { milestonesQuery } from '@/lib/api/readiness';
import { nextStepsOf } from '@/lib/firstCard';

/** The factory "You are set" speaks of: the first of the store's own with a writable volume, else the first of its own. */
const setFactoryOf = (factories: readonly Factory[]) => {
  const own = factories.filter((f) => !f.default);
  return own.find((f) => f.volumes.some((v) => !v.readOnly)) ?? own[0];
};

/**
 * The welcome's last page, "You are set", at `/welcome/next`, once a run has succeeded (the store's `succeeded` milestone): three next
 * steps
 * (`nextStepsOf`) — turn Nemia on; connect the host the factory's template follows, shown only where its first writable volume was a
 * folder of this machine, with the line the api answers for it (`follow`); and Nemia from a terminal or a coding agent. Before a run has
 * succeeded, it says so and leads back to the first card. A way to the board on every screen.
 */
export function YouAreSet() {
  const { data: milestones } = useSuspenseQuery(milestonesQuery);
  const { data: factories } = useSuspenseQuery(factoriesQuery);
  const succeeded = milestones.milestones.some((m) => m.name === 'succeeded' && m.state === 'done');
  const factory = setFactoryOf(factories);
  const first = factory?.volumes.find((v) => !v.readOnly);
  const follow = factory?.follow;
  const steps = nextStepsOf({ local: first !== undefined && first.origin === null, follows: follow !== undefined });
  return (
    <article data-you-are-set={succeeded ? 'set' : 'not-yet'} className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <PageName>{succeeded ? 'You are set' : 'Not there yet'}</PageName>
        {!succeeded && <p className="text-body-medium text-on-surface-variant">No run has succeeded yet.</p>}
      </header>
      {succeeded ? (
        <ol className="m-0 flex list-none flex-col gap-6 p-0">
          {steps.map((step) => (
            <li key={step} data-next-step={step} className="flex flex-col items-start gap-2">
              {step === 'nemia' && (
                <>
                  <h2 className="m-0 text-title-medium text-on-surface">Nemia</h2>
                  <CutButton to="/nemia" quiet>
                    Turn on Nemia
                  </CutButton>
                </>
              )}
              {step === 'github' && follow !== undefined && (
                <>
                  <h2 className="m-0 text-title-medium text-on-surface">Connect {follow.host}</h2>
                  <p className="m-0 text-body-medium text-on-surface-variant">Preview it with:</p>
                  <code data-follow-line className="block max-w-full text-body-small break-all">
                    {follow.line}
                  </code>
                </>
              )}
              {step === 'terminal' && (
                <>
                  <h2 className="m-0 text-title-medium text-on-surface">Terminal</h2>
                  <p className="m-0 text-body-medium text-on-surface-variant">Pair a terminal or coding agent in Setup.</p>
                  <CutButton to="/setup" quiet>
                    Setup
                  </CutButton>
                </>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <CutButton data-you-are-set-back to="/welcome/card">
          First card
        </CutButton>
      )}
      <footer className="flex flex-wrap items-center gap-3">
        <TextLink to="/" data-welcome-skip>
          Done
        </TextLink>
      </footer>
    </article>
  );
}
