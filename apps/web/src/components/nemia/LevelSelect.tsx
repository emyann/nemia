import { Select, SelectItem } from '@/components/ui/ds';
import { LEVELS, levelWord } from '../../lib/nemia';
import { type Level } from '../../lib/api/nemia.ts';

/**
 * A level picked among Manual, Semi-auto and Auto: a pick of another writes it, a pick of the same none.
 * `label` names it to a screen reader, `pending` disables it while a write is out, and `marks` say where it is pressed.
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
