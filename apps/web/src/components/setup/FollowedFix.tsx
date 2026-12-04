import type { Fix } from 'objects';
import type { useHarnessActivation } from '@/lib/useHarnessActivation';
import { useFixFollow } from '@/lib/useFixFollow';
import { FixRun } from './FixRun';

/**
 * A started fix followed live (`useFixFollow`) and drawn as it runs (`FixRun`); its end is told to `onEnded`, which reads the readiness
 * again. Setup's fixes and the ones Settings starts beside an upgrade's outcome alike.
 */
export function FollowedFix({ fix, onEnded }: { fix: Fix; onEnded: (ended: Fix) => void }) {
  const followed = useFixFollow(fix, onEnded);
  return (
    <FixRun
      need={fix.need}
      phase={followed.phase}
      output={followed.output}
      {...(fix.code === undefined ? {} : { code: fix.code })}
      {...(followed.ended?.exitCode === undefined ? {} : { exitCode: followed.ended.exitCode })}
      {...(followed.unread === undefined ? {} : { unread: followed.unread })}
    />
  );
}

/**
 * The failed install a question draws under its option (`HarnessChoice`'s `failed`): the harness whose last install failed and that
 * install's run as it is followed, or nothing where none failed.
 * @param a The activation, as `useHarnessActivation` answers it.
 */
export function failedInstallOf(a: ReturnType<typeof useHarnessActivation>) {
  const run = a.failed === undefined ? undefined : a.runOf(a.failed);
  if (a.failed === undefined || run === undefined) return {};
  return { failed: { name: a.failed.name, run: <FollowedFix key={run.id} fix={run} onEnded={a.ended} /> } };
}
