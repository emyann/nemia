import React, { type ReactNode } from "react";
import { cn } from "../utils";
import { CardContentView, CardView } from "./CardView";

// The recipe is the client part's; a project imports it from here.
export {
  type CardRecipe,
  CardRecipeContext,
  type CardRecipeExtension,
  cardRecipe,
  extendCardRecipe,
} from "./CardView";

/**
 * The names `variant` takes: Material's three. A project that adds one to its
 * recipe adds its name here (`extendCardRecipe` shows how).
 */
export interface CardVariants {
  filled: true;
  outlined: true;
  elevated: true;
}

/**
 * What the root takes of HTML: every attribute that places a card and names
 * it (`id`, `role`, `style`, `title`, `lang`, `hidden`, every `aria-*` and
 * `data-*`), and nothing that makes it operated: no event handler, no
 * `tabIndex`.
 */
export type CardRootProps = Omit<
  React.HTMLAttributes<HTMLElement>,
  keyof React.DOMAttributes<HTMLElement> | "tabIndex"
>;

type BaseCardProps = CardRootProps & {
  children?: ReactNode;
  /** The root's element. A card that is one of a list is an `li`. */
  component?: "div" | "section" | "article" | "li";
  ref?: React.Ref<HTMLElement>;
  isDragged?: boolean;
  isDisabled?: boolean;
  /** Classes for the card's container. */
  className?: string;
  /** Classes for the named parts. */
  classNames?: {
    content?: string;
    stateLayer?: string;
  };
  // Interaction states forwarded from the parent `GridListItem` render props.
  // Styling is driven by the `group-*/grid-list-item` classes in `stateLayer`,
  // so these are accepted but not consumed directly.
  isHovered?: boolean;
  isPressed?: boolean;
  isFocused?: boolean;
};

type FilledCardProps = BaseCardProps & { variant?: "filled" };
type OutlinedCardProps = BaseCardProps & { variant?: "outlined" };
/** An elevation is `elevated`'s, or a variant's of the project's whose recipe
 *  has a rule for it. */
type ElevatedCardProps = BaseCardProps & {
  variant?: Exclude<keyof CardVariants, "filled" | "outlined">;
  elevation?: "low" | "medium" | "high";
};

export type CardProps = FilledCardProps | OutlinedCardProps | ElevatedCardProps;

/**
 * MD3 card: elevated, filled or outlined. A container, and no more: it holds
 * actions (buttons, links) and is not one itself.
 *
 *   <Card variant="outlined">any children</Card>
 *   <Card><CardContent headline="Table 12" supportingText="Two orders" /></Card>
 *
 * **Its children** sit in the `content` part: a column (`flex flex-col`) with
 * 16dp of padding on every side. To lay them out another way or to run them
 * to the card's edges, say so on that part:
 * `classNames={{ content: "p-0" }}`, `classNames={{ content: "flex-row gap-4" }}`.
 * `className` is the card's container (its width, its margin), never its
 * insides. `variant` is `filled` (the default), `outlined` or `elevated`.
 *
 * **The root** is a `div`, or the `section`, `article` or `li` named by
 * `component`. It takes `ref`, `className`, and what places a card and names
 * it: `id`, `role`, `style`, every `aria-*` and `data-*` attribute. It
 * refuses, at the type, every event handler and `tabIndex`: a card that is
 * pressed needs a state layer, a focus indicator, a role and a keyboard path,
 * which is Material's directly actionable card (a gap, below). Interaction
 * comes from a parent `GridListItem`, whose hover, focus, press and drag the
 * state layer follows.
 *
 * Parts, each with its `data-slot` and its key in `classNames`. On `Card`:
 * `content` (`card-content`), `stateLayer` (`state-layer`). On `CardContent`:
 * `media` (`card-media`), `header` (`card-header`), `headline`
 * (`card-headline`), `supportingText` (`card-supporting-text`), `actions`
 * (`card-actions`). The root is `data-slot="card"` with `data-variant`.
 *
 * **Its look is a recipe** (`cardRecipe`), one for the card and its
 * `CardContent`, whose parts are those of `classNames`: a project adds a
 * variant, or changes the default, with `extendCardRecipe` and
 * `RecipesProvider`. The card is drawn by a client part (`CardView.tsx`);
 * this file is server-safe, so a server page may pass `renderImage`.
 *
 * Gaps against Material's pages, by name:
 * - **Directly actionable card**: a card that is itself a button or a link,
 *   with its ripple, its focus indicator and its tab stop. Not built.
 * - **Hovered elevation**: Material raises an actionable card by one level on
 *   hover. Inside a `GridListItem` the state layer answers; the shadow does
 *   not move.
 * - **Subhead** and **dividers** in `CardContent`: Material's anatomy has a
 *   subhead between headline and supporting text. Compose them as children.
 * - **Disabled colours**: Material fades the container and the outline
 *   apart (38 % and 12 %); `isDisabled` draws the whole card at 38 %.
 *
 * Not Material's: `elevation="medium" | "high"` on an elevated card.
 * Material's elevated card rests at level 1, which is the default.
 *
 * Spec: https://m3.material.io/components/cards/{overview,specs,guidelines,accessibility}
 */
export default function Card(props: CardProps) {
  const hasMedia = React.Children.toArray(props.children).some(
    (child) =>
      React.isValidElement<{ media?: unknown }>(child) &&
      "media" in child.props,
  );
  return <CardView {...props} hasMedia={hasMedia} />;
}

export { Card };

/**
 * How a string `media` src becomes an element. The default is a plain `<img>`
 * so the kit stays framework-free; pass `nextImageRenderer` from
 * `../adapters/next` (or your own) to use an optimizing image component.
 */
export type ImageRenderer = (args: {
  src: string;
  alt: string;
  fill: boolean;
  className: string;
}) => ReactNode;

const defaultImageRenderer: ImageRenderer = ({ src, alt, fill, className }) => (
  <img
    src={src}
    alt={alt}
    className={cn(className, fill && "absolute inset-0 h-full w-full")}
  />
);

export type CardContentProps = {
  headline?: ReactNode;
  supportingText?: ReactNode;
  media?: string | ReactNode;
  mediaAlt?: string;
  mediaAspectRatio?: "16:9" | "4:3" | "1:1" | "auto";
  actions?: ReactNode;
  renderImage?: ImageRenderer;
  /** Classes for the named parts. */
  classNames?: {
    media?: string;
    header?: string;
    headline?: string;
    supportingText?: string;
    actions?: string;
  };
};

/**
 * The inside of a `Card` as Material's anatomy draws it: optional media,
 * the headline (`headline-medium`, `on-surface`), the supporting text
 * (`body-medium`, `on-surface-variant`) and the actions, end-aligned under
 * them. Each part is drawn only when given. Media is an element of your own,
 * or a src that `renderImage` turns into one (a plain `<img>` by default; a
 * `mediaAlt` of `""` marks it decorative) cropped to `mediaAspectRatio`.
 * With media, the card's padding moves off the card and onto the text, so
 * the media runs to the card's edges. It renders a fragment, so it goes
 * directly inside `Card`. Its parts and their `data-slot`s are listed on
 * `Card`.
 *
 * Material's subhead and dividers are not parts here: compose them as
 * children of the card instead (the gaps, on `Card`).
 *
 * Spec: https://m3.material.io/components/cards/{overview,specs,guidelines,accessibility}
 */
export function CardContent({
  headline,
  supportingText,
  media,
  mediaAlt = "",
  mediaAspectRatio = "auto",
  actions,
  renderImage = defaultImageRenderer,
  classNames,
}: CardContentProps) {
  const image = (src: string) =>
    renderImage(
      mediaAspectRatio === "auto"
        ? { src, alt: mediaAlt, fill: false, className: "h-auto w-full" }
        : { src, alt: mediaAlt, fill: true, className: "object-cover" },
    );
  return (
    <CardContentView
      headline={headline}
      supportingText={supportingText}
      media={media && typeof media === "string" ? image(media) : media}
      hasMedia={!!media}
      mediaAspectRatio={mediaAspectRatio}
      actions={actions}
      classNames={classNames}
    />
  );
}
