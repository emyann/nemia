/**
 * What a template's check refuses of the origin conditions of its `spec.addOns` (`startingOriginRefusals`): the spelling of a host, shared
 * with a setting's `whenOrigin`, and an entry that gives both keys.
 */
import { isMap } from './layout.ts';

/** A bare lower-case host name: labels of letters, digits and hyphens, joined by dots. */
export const BARE_HOST = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/;

/**
 * Each `spec.addOns` entry whose `whenOrigin` or `unlessOrigin` is no bare lower-case host, and each that gives both, which no
 * origin could hold alike.
 * @param manifest The template's manifest, its `spec` as read.
 */
export function startingOriginRefusals(manifest: Record<string, unknown>) {
  const listed = Array.isArray(manifest.addOns) ? manifest.addOns : [];
  return listed.flatMap((entry, i) => {
    if (!isMap(entry)) return [];
    const both =
      entry.whenOrigin !== undefined && entry.unlessOrigin !== undefined
        ? [
            {
              file: 'nemia.yaml',
              at: ['spec', 'addOns', i],
              message: `an add-on is attached under whenOrigin or under unlessOrigin, not both: keep the one that says where ${String(entry.name)} goes.`,
            },
          ]
        : [];
    const hosts = (['whenOrigin', 'unlessOrigin'] as const).flatMap((key) => {
      const value = entry[key];
      if (value === undefined || (typeof value === 'string' && BARE_HOST.test(value))) return [];
      const host = typeof value === 'string' ? value : JSON.stringify(value);
      return [
        {
          file: 'nemia.yaml',
          at: ['spec', 'addOns', i, key],
          message: `${key} is a bare lower-case host, such as example.org, and ${host} is none: write the host alone.`,
        },
      ];
    });
    return [...both, ...hosts];
  });
}
