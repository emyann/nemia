import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { CATALOG_TRUSTS, type CatalogTrust } from 'objects';
import { CutPress, CutTextField, FloatingAction, TextLink } from '@/components/look';
import { RadioTile, RadioTileGroup, Refusal } from 'ui/parts';
import { Body, Button, GrowSurface, GrowTrigger } from 'ui/ds';
import { WriteRefusal } from '@/lib/api/read';
import { addCatalog } from '@/lib/api/catalogs';
import { CATALOGS_KEY } from '@/lib/api/catalogSource';
import { rankOn } from 'ui/facts/rank';
import { CATALOG_TRUST_TILES } from '@/lib/words';

/** What the form sends: the source as typed, its ends trimmed, and the label to give it. */
type Asked = Parameters<typeof addCatalog>[0];

/** Whether the api refused a catalog's source as naming one skill, which the Library adds and a catalog does not. */
const namesOneSkill = (error: Error | null) =>
  error instanceof WriteRefusal && error.causes.some((cause) => cause.reason === 'FieldValueNotSupported' && cause.field === 'source');

/**
 * The form in the grown plate, the focus in its source, unreviewed chosen first, drawn anew each time it opens. While its write is
 * `pending` Add waits in its place and Cancel is off. A refusal (`error`) is said in the api's words; one of a source that names one skill
 * offers to add that skill, the source `refused`, to the Library.
 */
function CatalogForm({
  pending,
  error,
  refused,
  onAdd,
}: {
  pending: boolean;
  error: Error | null;
  refused?: string;
  onAdd: (asked: Asked) => void;
}) {
  const [source, setSource] = useState('');
  const [trust, setTrust] = useState<CatalogTrust>('unreviewed');
  return (
    <form
      data-add-catalog
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onAdd({ source: source.trim(), trust });
      }}
    >
      {/* oxlint-disable-next-line jsx-a11y/no-autofocus -- the person pressed the FAB to type here */}
      <CutTextField label="Source" value={source} onChange={setSource} placeholder="owner/repo or a URL" autoFocus />
      <RadioTileGroup
        label="Trust"
        layout="column"
        value={trust}
        onChange={(next) => setTrust(CATALOG_TRUSTS.find((one) => one === next) ?? trust)}
      >
        {CATALOG_TRUSTS.map((one) => (
          <RadioTile
            key={one}
            value={one}
            rank={rankOn('trust', one)}
            title={CATALOG_TRUST_TILES[one].title}
            description={CATALOG_TRUST_TILES[one].line}
          />
        ))}
      </RadioTileGroup>
      {error && <Refusal error={error} not="Not added" />}
      {namesOneSkill(error) && (
        <Body size="medium" component="p" className="m-0" data-add-catalog-skill>
          <TextLink to="/library" search={{ add: 'skill', from: refused }}>
            Add to Library
          </TextLink>
        </Body>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="outlined" slot="close" isDisabled={pending}>
          Cancel
        </Button>
        <CutPress type="submit" pending={pending} isDisabled={source.trim() === ''}>
          Add
        </CutPress>
      </div>
    </form>
  );
}

/**
 * The Catalogs page's floating action: the FAB "Add a catalog", which grows where it stands into the form that adds one from its source,
 * with the label to give it. Escape, the cross and Cancel fold it back to the FAB, which takes the focus again. While the add is out it
 * does not fold; it folds once the page holds the new catalog, and stays with what was typed where the api refuses. In a narrow window it
 * is as wide as the window but for its margins, and scrolls inside itself where it is taller.
 */
export function AddCatalog() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const add = useMutation({
    mutationFn: addCatalog,
    onSettled: async (_added, error) => {
      await queryClient.invalidateQueries({ queryKey: CATALOGS_KEY });
      if (!error) setOpen(false);
    },
  });
  return (
    <FloatingAction>
      <GrowTrigger
        isOpen={open}
        onOpenChange={(next) => {
          if (add.isPending) return;
          if (next) add.reset();
          setOpen(next);
        }}
      >
        <Button variant="fab" icon={Plus}>
          Add a catalog
        </Button>
        <GrowSurface title="Add a catalog" placement="top end" className="w-115">
          <CatalogForm pending={add.isPending} error={add.error} refused={add.variables?.source} onAdd={(asked) => add.mutate(asked)} />
        </GrowSurface>
      </GrowTrigger>
    </FloatingAction>
  );
}
