import { createFileRoute } from '@tanstack/react-router';
import { VolumeStep } from '@/components/welcome/VolumeStep';
import { factoryViewQuery } from '@/lib/api/factories';
import { ReadTrouble } from '@/components/frame/ReadTrouble';

/**
 * The second step of making a factory, at /factories/$factory/first-folder, where the New factory page leads once the factory is made:
 * "Add a folder" for it, its Skip and its Done leading to the factory. The same step opened from Settings is at …/volume. Its loader
 * reads the factory.
 */
export const Route = createFileRoute('/factories/$factory_/first-folder')({
  staticData: { frame: 'reading' },
  loader: ({ context, params }) => context.queryClient.ensureQueryData(factoryViewQuery(params.factory)),
  component: FirstFolderPage,
  errorComponent: ({ error }) => <ReadTrouble what="this factory" error={error} className="p-4" />,
});

/** The step, for the factory the path names. */
function FirstFolderPage() {
  const { factory } = Route.useParams();
  return <VolumeStep factory={factory} from="new" />;
}
