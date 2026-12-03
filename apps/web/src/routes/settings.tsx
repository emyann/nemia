import { createFileRoute } from '@tanstack/react-router';
import { ForgetToken } from '@/components/frame/ForgetToken';
import { ServerRelease } from '@/components/settings/ServerRelease';
import { SettingsMoved } from '@/components/settings/SettingsMoved';
import { Body, Title } from '@/components/ui/ds';
import { upgradesQuery } from '@/lib/api/upgrades';
import { versionQuery } from '@/lib/api/version';

/**
 * The frame's Settings, at /settings: the server's own. Its loader reads the server's release and its upgrades.
 */
export const Route = createFileRoute('/settings')({
  staticData: { frame: 'reading' },
  loader: async ({ context }) => {
    await Promise.all([context.queryClient.prefetchQuery(versionQuery), context.queryClient.prefetchQuery(upgradesQuery)]);
  },
  component: SettingsPage,
});

/**
 * What a person sets of the server: its release, upgraded or taken back here (`ServerRelease`); this browser's token (`ForgetToken`);
 * then a note on where Nemia's settings went (`SettingsMoved`).
 */
function SettingsPage() {
  return (
    <article data-settings className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <Title size="large" component="h1">
          Settings
        </Title>
        <Body size="medium" colorRole="on-surface-variant">
          What the server runs, and this browser's token.
        </Body>
      </header>
      <ServerRelease />
      <ForgetToken />
      <SettingsMoved />
    </article>
  );
}
