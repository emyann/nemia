import { RadioTile, RadioTileGroup } from '@/components/look';
import { VOLUME_WAYS, type VolumeWay } from '@/lib/volumeStep';

/** Each way's title, as its tile says it. */
const WAY_TITLES: Readonly<Record<VolumeWay, string>> = {
  folder: 'This machine',
  address: 'By address',
  new: 'New repository',
};

/**
 * The three ways to give a factory its work, one tile each in the order the step offers them (`VOLUME_WAYS`). Choosing a tile shows its
 * panel and does nothing else: `value` the way chosen, none before a press, and `onChange` told the way the person chose.
 */
export function VolumeWays({ value, onChange }: { value: VolumeWay | undefined; onChange: (way: VolumeWay) => void }) {
  return (
    <RadioTileGroup
      label="Where is it?"
      layout="column"
      value={value ?? null}
      onChange={(chosen) => {
        const way = VOLUME_WAYS.find((w) => w === chosen);
        if (way !== undefined) onChange(way);
      }}
    >
      {VOLUME_WAYS.map((way) => (
        <RadioTile key={way} value={way} data-volume-way={way} title={WAY_TITLES[way]} />
      ))}
    </RadioTileGroup>
  );
}
