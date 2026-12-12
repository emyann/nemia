/**
 * A factory made from a template, as the controller leaves it, planted on disk for the tests that read every endpoint of the api by one
 * name: its file with the template it was made from, its status, its base (`applied/`) holding no workflow, and the kept source of the
 * template (`applied-source/<template>/`), so each read of the template it applied answers (an empty list, a template, its files).
 */
import fs from 'node:fs';
import path from 'node:path';
import { plantFactory, writeStatus } from 'agent-orchestrator/testing';

/**
 * The factory `name` planted in the store `root` as made from a template of its own name, applied at 0.1.0, with nothing in its base.
 * @param root The store's root.
 * @param name The factory's name, which the template is named for.
 */
export function plantAppliedFactory(root: string, name: string) {
  plantFactory(
    root,
    name,
    JSON.stringify({ name, volumes: [], workflows: [], hires: {}, schedules: {}, template: { source: name, version: '0.1.0' } }),
  );
  writeStatus(root, name, { version: '0.1.0', template: name, digest: 'sha256:0', params: {}, conditions: [] });
  const folder = path.join(root, 'factories', name);
  fs.mkdirSync(path.join(folder, 'applied'), { recursive: true });
  fs.writeFileSync(path.join(folder, 'applied', 'factory.json'), JSON.stringify({ workflows: [], hires: {} }));
  fs.mkdirSync(path.join(folder, 'applied-source', name), { recursive: true });
  fs.writeFileSync(
    path.join(folder, 'applied-source', name, 'nemia.yaml'),
    `apiVersion: nemia.dev/v1alpha1\nkind: FactoryTemplate\nmetadata:\n  name: ${name}\nspec:\n  version: 0.1.0\n`,
  );
}
