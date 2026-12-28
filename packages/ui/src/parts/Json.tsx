import { Body } from '../ds/index.ts';

/** A value as the JSON it came as. */
export function Json({ value, ...data }: { value: unknown } & Record<`data-${string}`, string | boolean>) {
  return (
    <Body size="small" component="div" className="contents">
      <pre
        {...data}
        className="max-h-72 overflow-auto whitespace-pre-wrap break-words bg-surface-container-highest p-2 font-mono leading-snug"
      >
        {typeof value === 'string' ? value : JSON.stringify(value, null, 2)}
      </pre>
    </Body>
  );
}
