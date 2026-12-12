import { FileView, Glyph } from '@/components/look';
import { Body } from '@/components/ui/ds';
import { Markdown } from '@/components/markdown/Markdown';
import type { FileRead } from './model';

/**
 * A file of the template, read through the board's FileView: a markdown file by the keys its frontmatter sets and its body, any other
 * text as written, and a file that is not text by its size.
 * @param props.path The file's path in the template.
 * @param props.file The file, read (`readFileOf`, `readText`).
 * @param props.kind One word for what the file is.
 */
export function TemplateFileView({ path, file, kind }: { path: string; file: FileRead; kind: string }) {
  const name = path.split('/').at(-1) ?? path;
  if (file.kind === 'bytes')
    return (
      <div className="flex min-w-0 flex-col gap-2" data-template-view="file" data-file-path={path}>
        <Body size="large" component="h2" className="font-mono wrap-anywhere">
          {name}
        </Body>
        <Body size="medium" component="p" className="text-on-surface-variant">
          This file is not text: {file.size} bytes.
        </Body>
      </div>
    );
  return (
    <div className="min-w-0" data-template-view="file" data-file-path={path}>
      <FileView
        glyph={<Glyph name="file" size={16} />}
        name={name}
        kind={kind}
        path={path}
        source={file.text}
        keys={file.keys.map((k) => ({ key: k.key, meaning: null, value: { type: 'text', text: k.text, mono: true } }))}
      >
        {file.markdown ? (
          <Markdown>{file.body}</Markdown>
        ) : (
          <pre className="max-w-full overflow-x-auto border border-outline-variant bg-surface-container p-3 font-mono text-body-small">
            {file.text}
          </pre>
        )}
      </FileView>
    </div>
  );
}
