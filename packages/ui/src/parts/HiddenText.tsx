import { hiddenParts } from '../facts/hiddenText.ts';

/**
 * A text with each character a person could not see, or that would reorder the line, drawn as its code in a small outlined mark
 * (`hiddenParts`): the character itself never reaches the page. The mark takes the colour and the size of the text around it, and wraps
 * with its line.
 * @param props.text The text.
 */
export function HiddenText({ text }: { text: string }) {
  return hiddenParts(text).map((part, at) =>
    part.code === null ? (
      part.text
    ) : (
      <span
        key={at}
        data-hidden-character={part.code}
        className="mx-px inline-block rounded-shape-extra-small border border-current px-0.5 leading-none whitespace-nowrap"
      >
        <span className="sr-only">hidden character </span>
        {part.code}
      </span>
    ),
  );
}
