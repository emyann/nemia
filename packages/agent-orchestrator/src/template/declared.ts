/**
 * Every setting a template declares: its manifest's (`spec.settings`, read by its own files outside the workflows) and each workflow
 * page's (`settings:`, read by that workflow's files), by name, in the order the template declares them (the manifest's, then each
 * page's, by the page's path), the manifest's first where a name is declared twice (the template's check refuses two that disagree). A
 * page that does not read declares none here: the check says why. Pure.
 */
import { workflowPageParts } from '../folder/folder.ts';
import { declarationsOf } from '../setting/setting.ts';
import { isMap, type ReadFolder, type TemplateSetting } from './layout.ts';

/**
 * The settings `folder` declares, by name.
 * @param folder The template's folder as read: its files and documents.
 * @param text The words of one of the folder's files, by its path.
 */
export function declaredSettings(folder: ReadFolder, text: (file: string) => string) {
  const manifest = folder.documents.get('nemia.yaml');
  const own = isMap(manifest) && isMap(manifest.spec) && isMap(manifest.spec.settings) ? manifest.spec.settings : {};
  const declared: Record<string, TemplateSetting> = { ...(own as Record<string, TemplateSetting>) };
  for (const file of [...folder.files].sort()) {
    if (!/^workflows\/[^/]+\/WORKFLOW\.md$/.test(file)) continue;
    const page = declarationsOf(workflowPageParts(text(file)).settings, file);
    for (const [name, setting] of Object.entries(page.declared)) if (!Object.hasOwn(declared, name)) declared[name] = setting;
  }
  return declared as Readonly<Record<string, TemplateSetting>>;
}
