import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { FactorySetting } from 'objects';
import { proposalsKey } from '@/lib/api/proposals';
import { factorySettingsQuery } from '@/lib/api/settings';
import { saveSetting, type SettingSaved } from '@/lib/saveSetting';
import { settingDraft, type EditedValue } from '@/lib/settingEdit';

/** What the last press on a setting came to: what became of the save, or why the api refused the value. */
export type SettingOutcome = SettingSaved | { readonly kind: 'refused'; readonly message: string };

/** What a person has begun to change of a setting: the draft, and the value they were shown as they began; null for nothing begun. */
export type Begun = { readonly draft: EditedValue | null; readonly seen: EditedValue | null } | null;

/** Where a row's draft is held by a list that outlives the row: the draft, and what changes it. */
export type Kept = readonly [Begun, (change: (now: Begun) => Begun) => void];

/** What a page of the factory reads that a saved setting may move, each by its key's start. */
const MOVED = [['factories'], ['workflow'], ['workflows'], ['factory-workflows'], ['agents']];

/**
 * One setting while a person edits it: its draft, what the draft asks (`settingDraft`), and its save, whose outcome stands until the next
 * change. The value the person was shown as they began is kept beside the draft, so a save finds one that somebody else moved.
 * @param factory The factory's name.
 * @param setting The setting as last read.
 * @param onCleared Hears of a save that put the setting back to its default, with its proposal, and says it in the row's place: given by a
 * list the setting then leaves.
 * @param kept Where the draft is held, for a list that draws its rows anew; the row holds it otherwise.
 */
export function useSettingEdit(
  factory: string,
  setting: FactorySetting,
  onCleared?: (saved: { name: string; proposal: string }) => void,
  kept?: Kept,
) {
  const client = useQueryClient();
  const own = useState<Begun>(null);
  const [edit, setEdit] = kept ?? own;
  const [outcome, setOutcome] = useState<SettingOutcome | null>(null);
  const current = setting.value ?? setting.default;
  const draft = edit === null ? current : edit.draft;
  const ask = settingDraft({ held: setting.value, fallback: setting.default }, draft);
  const change = (to: EditedValue | null) => {
    setOutcome(null);
    setEdit((now) => ({ draft: to === '' && current === null ? null : to, seen: now === null ? setting.value : now.seen }));
  };
  const save = useMutation({
    mutationFn: ({ asked, seen }: { asked: EditedValue | null; seen: EditedValue | null; draft: EditedValue | null }) =>
      saveSetting(factory, setting.name, seen, asked),
    onSuccess: (saved, sent) => {
      const { queryKey } = factorySettingsQuery(factory);
      if ('read' in saved && saved.read !== null) client.setQueryData(queryKey, saved.read);
      const seen = saved.kind === 'changed' ? (saved.read.settings.find((one) => one.name === setting.name)?.value ?? null) : sent.asked;
      setEdit((now) => (now === null || (saved.kind !== 'changed' && now.draft === sent.draft) ? null : { draft: now.draft, seen }));
      const leaves = onCleared !== undefined && saved.kind === 'saved' && sent.asked === null;
      if (leaves) onCleared({ name: setting.name, proposal: saved.proposal });
      else setOutcome(saved);
      void client.invalidateQueries({ queryKey: proposalsKey(factory) });
      if (saved.kind === 'saved') for (const moved of MOVED) void client.invalidateQueries({ queryKey: moved });
    },
    onError: (refused) => setOutcome({ kind: 'refused', message: refused.message }),
  });
  return {
    draft,
    ask,
    outcome,
    change,
    saving: save.isPending,
    discard: () => {
      setOutcome(null);
      setEdit(() => null);
    },
    press: () => {
      if (ask.kind !== 'cleared' && ask.kind !== 'set') return;
      save.mutate({ asked: ask.kind === 'set' ? ask.value : null, seen: edit === null ? setting.value : edit.seen, draft });
    },
  };
}
