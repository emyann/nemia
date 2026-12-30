import fs from 'node:fs';
import path from 'node:path';
import { photograph, themeOf } from '../board.ts';
import { expectCount, expectTexts, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { AGENTS } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store } from '../world.ts';

/** Every builtin skill: the package's own five, then the four of its builtin workflows (stats-review, instructions-review). */
const BUILTIN_NAMES = [
  'adapt-a-skill',
  'build-a-step',
  'create-an-agent',
  'grill-me',
  'grilling',
  'groom-the-inbox',
  'judge-the-instructions',
  'leave-out-the-declined',
  'read-the-stats',
];

export default {
  /**
   * An agent of yours composes its skills from a list, and Claude Code's prompt from what it does. `scribe`, which gives none, first names
   * a skill no place has, as one copied from elsewhere would before its folder came, so its row reads not found; the file is put back. Its
   * description is edited and left unsaved. The sheet lists your library and Nemia's in that order, and no group of this repository's, the
   * default factory working on none; a skill of your library with no frontmatter, which the page writes and takes back, refused with its
   * reason and nothing to press, and Nemia's offered by name, each with Copy beside. A skill of your library is added
   * from the sheet's first group, and Nemia's grilling by name: a change of the form alone, nothing written until Save, and the edit kept.
   * Copy grill-me writes it into your library at once and adds it. Its tools, which leave
   * out Skill, are put right from the note that says so, and No code is picked, with Mine only behind For experts.
   * Saved, the file gives the skill and says harnessPrompt: no-coding. The page takes the agent back, so each visit, in either theme, reads
   * the store as seeded.
   */
  name: 'skills',
  route: `/agents/user/${AGENTS.seeded.name}`,
  expect: async (page) => {
    const { seeded, made } = AGENTS;
    const library = path.join(store!, 'workflows', 'skills');
    const agentFile = path.join(store!, 'workflows', 'agents', `${seeded.name}.md`);
    const had = fs.readdirSync(library).sort();
    const lockFile = path.join(store!, 'workflows', 'skills-lock.json');
    const hadLock = fs.existsSync(lockFile);
    const mine = made.skill.id;
    if (!had.includes(mine)) throw new Refused(`your library holds ${mine}, as seeded — it holds ${had.join(', ')}`);
    const nowhere = 'pass-a-note';
    const was = fs.readFileSync(agentFile, 'utf8');
    const naming = was.replace(/^---\n/, `---\nskills: ${nowhere}\n`);
    const drafted = 'Use this when a change needs its notes written, drafted and not yet saved.';
    const bare = path.join(library, 'scratch-e2e');

    const form = page.locator(`form[data-agent-form="${seeded.name}"]`);
    await expectVisible(form, `${seeded.name}'s form`);
    try {
      if (naming === was) throw new Refused(`agents/${seeded.name}.md opens with its frontmatter — it holds ${JSON.stringify(was)}`);
      fs.writeFileSync(agentFile, naming);
      fs.mkdirSync(bare, { recursive: true });
      fs.writeFileSync(path.join(bare, 'SKILL.md'), '# Scratch\n\nNotes, with no frontmatter.\n');
      await page.reload({ waitUntil: 'load' });
      await idle(page);
      await expectVisible(
        form.locator(`[data-given-skill="${nowhere}"] [data-given-error]`, { hasText: 'No skills folder has' }),
        `${nowhere}, named and found nowhere an agent of yours looks, is said not found`,
      );
      fs.writeFileSync(agentFile, was);
      await page.reload({ waitUntil: 'load' });
      await idle(page);
      await expectVisible(form.locator('[data-given-none]'), `${seeded.name} gives no skills once its file is put back`);

      const description = form.getByRole('textbox', { name: 'Description', exact: true });
      await description.fill(drafted);

      const prompt = form.getByRole('radiogroup', { name: "Claude Code's prompt" });
      await expectVisible(
        prompt.getByRole('radio', { name: /^Code and files/, checked: true }),
        "unset, Claude Code's prompt reads as keep: Code and files",
      );
      await expectCount(prompt.getByRole('radio', { name: /^Mine only/ }), 0, 'Mine only is not drawn while For experts is shut');
      await prompt.getByRole('button', { name: /For experts/ }).click();
      await expectVisible(prompt.getByRole('radio', { name: /^Mine only/ }), 'For experts opens on it');
      await expectVisible(prompt.getByText('Drops its safety rules too. Only when asked.'), 'and it says what it drops');

      await form.getByRole('button', { name: 'Add a skill' }).click();
      const sheet = page.getByRole('dialog', { name: 'Add a skill' });
      await expectTexts(
        sheet.locator('section[data-skill-place] h3'),
        ['Library', 'Built in'],
        'the sheet lists your library and what is built into Nemia, in the order an agent of yours finds a name, and no repository',
      );
      await expectCount(sheet.locator('section[aria-label="Repository"]'), 0, "no group of this repository's: the default reads none");
      const scratch = sheet.locator('section[aria-label="Library"] [data-offered-skill="scratch-e2e"]');
      await expectVisible(
        scratch.locator('[data-offer-refused]', { hasText: 'has no frontmatter' }),
        'a skill of your library with no frontmatter is listed, refused with its reason',
      );
      await expectCount(scratch.getByRole('button'), 0, 'and nothing to press');
      const builtIn = sheet.locator('section[aria-label="Built in"]');
      await expectCount(
        builtIn.locator('[data-offered-skill]'),
        BUILTIN_NAMES.length,
        "Nemia's builtin skills, its own and its builtin workflows', are listed in their own group",
      );
      for (const name of BUILTIN_NAMES)
        await expectVisible(
          builtIn.locator(`[data-offered-skill="${name}"]`).getByRole('button', { name: `Add ${name}` }),
          `${name} is offered by name`,
        );
      for (const name of BUILTIN_NAMES)
        await expectVisible(
          builtIn.locator(`[data-offered-skill="${name}"]`).getByRole('button', { name: `Copy ${name}` }),
          `${name} can also be copied into your library`,
        );
      const offered = sheet.locator(`section[aria-label="Library"] [data-offered-skill="${mine}"]`);
      await expectVisible(offered.locator('p', { hasText: /tokens/ }), `${mine} says what it costs a turn`);
      await settled(page);
      await photograph(page, path.join(OUT, `skills-sheet-${await themeOf(page)}.png`));

      await offered.getByRole('button', { name: `Add ${mine}` }).click();
      await expectVisible(offered, `${mine} is still listed`);
      await expectCount(offered.getByRole('button'), 1, `${mine} is given now, and offers only to write its line`);
      await expectVisible(offered.getByRole('button', { name: 'Write the line' }), `${mine} offers a line that names it, optional`);
      if (fs.readFileSync(agentFile, 'utf8') !== was)
        throw new Refused(`adding a skill writes nothing: agents/${seeded.name}.md is as it was until Save`);
      const beforeBuiltin = fs.readdirSync(library).sort();
      await builtIn.getByRole('button', { name: 'Add grilling' }).click();
      await expectVisible(builtIn.locator('[data-offered-skill="grilling"]', { hasText: 'given' }), 'grilling is given by name');
      if (fs.readFileSync(agentFile, 'utf8') !== was) throw new Refused('adding a builtin skill by name writes nothing until Save');
      if (JSON.stringify(fs.readdirSync(library).sort()) !== JSON.stringify(beforeBuiltin))
        throw new Refused('adding a builtin skill by name copies nothing into your library');
      await builtIn.getByRole('button', { name: 'Copy grill-me' }).click();
      await expectVisible(
        sheet.locator('section[aria-label="Library"] [data-offered-skill="grill-me"]'),
        'grill-me is in your library once copied',
      );
      if (!fs.existsSync(path.join(library, 'grill-me', 'SKILL.md'))) throw new Refused('Copy writes grill-me into your library');
      await expectCount(
        builtIn.locator('[data-offered-skill="grill-me"]').getByRole('button'),
        0,
        'a builtin skill your library has too offers nothing to press',
      );
      await sheet.getByRole('button', { name: 'Close', exact: true }).click();
      await expectCount(sheet, 0, 'the sheet closes');
      if ((await description.inputValue()) !== drafted)
        throw new Refused(
          `the description edited before the skill was added is kept — it reads ${JSON.stringify(await description.inputValue())}`,
        );

      const given = form.locator(`[data-given-skill="${mine}"]`);
      await expectVisible(given.locator('[data-skill-from="user"]'), `${mine} is given, from your library`);
      await expectVisible(given.locator('[data-skill-cost]', { hasText: /tokens/ }), 'with what it costs a turn');
      const builtinGiven = form.locator('[data-given-skill="grilling"]');
      await expectVisible(builtinGiven.locator('[data-skill-from="builtin"]'), 'grilling is given, built into Nemia');
      await expectCount(builtinGiven.locator('[data-given-error]'), 0, 'and is not said missing');

      await form.getByRole('textbox', { name: 'Tools', exact: true }).fill('Read');
      const note = form.locator('[data-skill-tool-note]');
      await expectVisible(note, 'tools that leave out Skill are said before a save is refused for them');
      await note.getByRole('button', { name: 'Add Skill' }).click();
      if ((await form.getByRole('textbox', { name: 'Tools', exact: true }).inputValue()) !== 'Read, Skill')
        throw new Refused('one press adds Skill to its tools');
      await expectCount(note, 0, 'and the note goes');

      await prompt.locator('[data-harness-prompt="no-coding"]').click();
      await expectVisible(prompt.getByRole('radio', { name: /^No code/, checked: true }), 'No code is chosen, pressed by its label');
      await settled(page);
      await photograph(page, path.join(OUT, `skills-composed-${await themeOf(page)}.png`), { fullPage: true });

      const [saved] = await Promise.all([
        page.waitForResponse((r) => r.request().method() === 'PUT' && new URL(r.url()).pathname === `/api/agents/${seeded.name}`, {
          timeout: WAIT_MS,
        }),
        form.getByRole('button', { name: 'Save' }).click(),
      ]);
      if (saved.status() !== 200) throw new Refused(`the api saves the agent — it answered ${saved.status()}: ${await saved.text()}`);
      const written = fs.readFileSync(agentFile, 'utf8');
      for (const line of [
        `skills: ${mine}, grilling, grill-me`,
        'harnessPrompt: no-coding',
        'claude:',
        '  fence:',
        '    tools: Read, Skill',
        `description: ${drafted}`,
      ]) {
        if (!written.split('\n').includes(line))
          throw new Refused(`agents/${seeded.name}.md says ${line} — it holds ${JSON.stringify(written)}`);
      }
      await expectVisible(form.locator(`[data-card] [data-agent-skill="${mine}"]`), `saved, its card is generated from ${mine}`);
      await expectVisible(form.getByRole('button', { name: 'Save', disabled: true }), 'and Save waits again');
    } finally {
      fs.writeFileSync(agentFile, was);
      fs.rmSync(bare, { recursive: true, force: true });
      fs.rmSync(path.join(library, 'grill-me'), { recursive: true, force: true });
      if (!hadLock) fs.rmSync(lockFile, { force: true });
    }
    await page.reload({ waitUntil: 'load' });
    await idle(page);
    await expectVisible(form.locator('[data-given-none]'), `${seeded.name} gives no skills again`);
    if (JSON.stringify(fs.readdirSync(library).sort()) !== JSON.stringify(had))
      throw new Refused(`the page writes nothing into your library — ${library} holds ${fs.readdirSync(library).join(', ')}`);
  },
} satisfies PageSpec;
