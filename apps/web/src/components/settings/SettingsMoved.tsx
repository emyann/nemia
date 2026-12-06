import { Body, Label } from '@/components/ui/ds';
import { TextLink } from '@/components/look';

/**
 * The note at the end of Settings that says where Nemia's settings went: her bindings, her rules and her memory to her own page, which her
 * role line at the top of the sidebar opens, and a factory's bindings of her to that factory's settings.
 */
export function SettingsMoved() {
  return (
    <section aria-label="Moved" data-settings-moved className="flex flex-col gap-2 border-t pt-4">
      <Label component="h2" size="large" colorRole="on-surface-variant" className="uppercase">
        No longer here
      </Label>
      <Body size="medium">
        Nemia's bindings, her rules and her memory are on <TextLink to="/nemia">Nemia's own page</TextLink>, opened from her role under her
        name at the top of the sidebar.
      </Body>
      <Body size="medium">
        Her bindings in one factory are in that factory's settings: the control at the end of the factory's line in the sidebar.
      </Body>
    </section>
  );
}
