import { FileView, Glyph, type FileContent } from '@/components/look';
import { extensionOf, fileFormOf, languageOf } from '@/lib/fileForms';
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
  const extension = extensionOf(path);
  const form = fileFormOf({ extension, mediaType: null, text: true });
  const content = (
    form === 'markdown'
      ? {
          form,
          source: file.text,
          keys: file.keys.map((k) => ({ key: k.key, meaning: null, value: { type: 'text', text: k.text, mono: true } })),
          read: <Markdown>{file.body}</Markdown>,
        }
      : { form: 'source', source: file.text, language: languageOf(extension) }
  ) as FileContent;
  return (
    <div className="min-w-0" data-template-view="file" data-file-path={path}>
      <FileView glyph={<Glyph name="doc" size={16} />} name={name} kind={kind} about={[path]} content={content} />
    </div>
  );
}
