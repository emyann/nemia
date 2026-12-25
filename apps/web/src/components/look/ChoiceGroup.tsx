import { createContext, useContext, type CSSProperties, type ReactNode } from 'react';
import { Button, ButtonGroup } from '@/components/ui/ds';
import { ButtonRecipeContext } from '@/components/ui/ds/components/Button';
import { CheckIcon, type IconComponent } from '@/components/ui/ds/icons';
import { cn } from '@/components/ui/ds/utils';
import { choiceRecipe } from './choice.recipe.ts';
import { cutShape } from './cut';

/** How long the chosen one's cut is, in pixels. */
const CUT = 10;

/** The id of the choice made, for the choices of the group. */
const Chosen = createContext<string | null>(null);

/**
 * A quick choice of one among a few peers, a filter, a view, a sort or a range: the kit's connected button group in the board's look, the
 * chosen one filled with ink, a check before its word and its top right corner cut. One tab stop, the arrow keys moving the focus and
 * Space choosing; once one is chosen, one always is. It hugs its words and wraps where its place runs out (`DESIGN.md`, *Choices*). A
 * choice with consequences takes `RadioTileGroup`.
 *
 *   <ChoiceGroup aria-label="Layout" value={layout} onChange={onLayout}>
 *     <Choice id="grid" icon={LayoutGrid}>Grid</Choice>
 *     <Choice id="list" icon={List}>List</Choice>
 *   </ChoiceGroup>
 *
 * `value` is the `id` of the one chosen, null for a choice not made yet, and `onChange` is told another; `className` places the group.
 */
export function ChoiceGroup<Id extends string>({
  value,
  onChange,
  className,
  children,
  ...labelling
}: {
  value: Id | null;
  onChange: (value: Id) => void;
  'aria-label': string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <ButtonRecipeContext.Provider value={choiceRecipe}>
      <Chosen.Provider value={value}>
        <ButtonGroup
          {...labelling}
          variant="connected"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={value === null ? [] : [value]}
          onSelectionChange={([next]) => {
            if (next !== undefined && next !== value) onChange(next as Id);
          }}
          className={cn('w-fit max-w-full flex-wrap', className)}
        >
          {children}
        </ButtonGroup>
      </Chosen.Provider>
    </ButtonRecipeContext.Provider>
  );
}

/**
 * One choice of a `ChoiceGroup`: its word, and before it an `icon` where it has one, whose place the check takes once it is chosen. It
 * takes `data-` marks too.
 */
export function Choice({
  id,
  icon,
  isDisabled,
  children,
  ...marks
}: {
  id: string;
  icon?: IconComponent;
  isDisabled?: boolean;
  children: ReactNode;
}) {
  const chosen = useContext(Chosen) === id;
  return (
    <Button
      {...marks}
      isToggle
      id={id}
      variant="choice"
      icon={chosen ? CheckIcon : icon}
      isDisabled={isDisabled}
      className="flex-none"
      style={{ '--choice-shape': cutShape(chosen ? CUT : 0, 'top-right') } as CSSProperties}
    >
      {children}
    </Button>
  );
}
