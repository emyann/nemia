import { useState } from 'react';
import type { RunChanged } from 'objects';
import { branchPictures } from '@/lib/branchPictures';
import { useViewer } from '@/lib/useViewer';
import { filesShown } from 'ui/facts/filesShown';
import { FilesFrame, Markdown, OpenWide } from 'ui/parts';

/**
 * The pictures one branch of a run changed, one at a time in the files frame: a modified one compared with what it was, an added one whole,
 * a removed one as it was. Open wide shows it at the window's width, in the viewer's sheet. Nothing for a branch that changed none.
 * @param props.run The run's id.
 * @param props.change What the branch changed.
 * @param props.without The paths of the pictures shown elsewhere on the page, left out here.
 * @param props.named Whether its branch is said in the frame's name, where the run has several.
 */
export function BranchPictures({
  run,
  change,
  without = [],
  named,
}: {
  run: string;
  change: RunChanged['branches'][number];
  without?: readonly string[];
  named: boolean;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const opens = useViewer({ run, of: 'changed', branch: change.branch });
  const { framed } = filesShown(
    branchPictures(change).filter((file) => !without.includes(file.path)),
    'viewer',
  );
  const shown = framed.find((one) => one.id === picked) ?? framed[0];
  if (!shown) return null;
  return (
    <div data-changed-pictures className="min-w-0">
      <FilesFrame
        label={named ? `Pictures of ${change.branch}` : 'Changed pictures'}
        files={framed}
        shown={shown.id}
        onShow={setPicked}
        read={null}
        markdown={(source) => <Markdown>{source}</Markdown>}
        others={[]}
        action={<OpenWide id={shown.id} link={opens(shown.id)} />}
      />
    </div>
  );
}
