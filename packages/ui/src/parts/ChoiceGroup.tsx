'use client';

import { createContext, useContext, type CSSProperties, type ReactNode } from 'react';
import { Button, ButtonGroup } from '../ds/index.ts';
import { ButtonRecipeContext } from '../ds/components/Button.tsx';
import { CheckIcon, type IconComponent } from '../ds/icons.tsx';
import { cn } from '../ds/utils.ts';
import { choiceRecipe } from './choice.recipe.ts';
import { cutShape } from './cut.ts';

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
 * takes `data-` marks too, and the focus as it is drawn with `autoFocus`, for the first control of a dialog.
 */
export function Choice({
  id,
  icon,
  isDisabled,
  autoFocus,
  children,
  ...marks
}: {
  id: string;
  icon?: IconComponent;
  isDisabled?: boolean;
  autoFocus?: boolean;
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
      // oxlint-disable-next-line jsx-a11y/no-autofocus -- the caller says where the focus of a dialog it opened starts
      autoFocus={autoFocus}
      className="flex-none"
      style={{ '--choice-shape': cutShape(chosen ? CUT : 0, 'top-right') } as CSSProperties}
    >
      {children}
    </Button>
  );
}
