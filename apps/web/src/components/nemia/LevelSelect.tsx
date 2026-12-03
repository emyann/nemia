import { Select, SelectItem } from '@/components/ui/ds';
import { LEVELS, levelWord } from '../../lib/nemia';
import { type Level } from '../../lib/api/nemia.ts';

/**
 * A level picked among Manual, Semi-auto and Auto: a pick of another writes it, a pick of the same none.
 *
 * @param label the select's name, said to a screen reader
 * @param level the level it shows
 * @param pending whether a write is out, which disables the pick
 * @param onPick called with the level picked
 * @param marks where it is pressed, as data marks
 */
export function LevelSelect({
  label,
  level,
  pending,
  onPick,
  marks,
}: {
  label: string;
  level: Level;
  pending: boolean;
  onPick: (level: Level) => void;
  marks: Record<`data-${string}`, boolean>;
}) {
  return (
    <Select
      aria-label={label}
      value={level}
      onChange={(key) => {
        const picked = LEVELS.find((each) => each === key);
        if (picked !== undefined && picked !== level) onPick(picked);
      }}
      isDisabled={pending}
      {...marks}
      className="w-40"
    >
      {LEVELS.map((each) => (
        <SelectItem key={each} id={each} label={levelWord(each)} />
      ))}
    </Select>
  );
}
