import { PlusIcon } from 'lucide-react';
import { CutPress } from '@/components/look';
import { useBar } from '@/lib/useBar';

/**
 * The Create token at the right of Settings' Tokens head: the page's one filled press (`CutPress`), which opens the new-token form in the
 * frame's side sheet. In a head under 30rem (a phone's) it is the plus icon alone in the same button; the press is named Create token
 * either way, and the icon's tip is the browser's own title.
 */
export function TokensCreate() {
  const { open, show } = useBar();
  return (
    <CutPress
      data-tokens-create=""
      aria-label="Create token"
      aria-expanded={open?.kind === 'newToken'}
      onPress={() => show({ kind: 'newToken' })}
    >
      <span title="Create token" className="inline-flex @[30rem]/head:hidden">
        <PlusIcon aria-hidden="true" className="size-4.5" />
      </span>
      <span className="hidden @[30rem]/head:inline">Create token</span>
    </CutPress>
  );
}
