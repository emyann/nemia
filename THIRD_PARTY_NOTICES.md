# Third-party notices

What this repository vendors, unchanged: skills under `.claude/skills/`, pinned in `skills-lock.json`, and the design system kit in the
board. Each is its author's work, used under its licence, reproduced below. Nemia's builtin skills that the orchestrator package vendors
(`packages/agent-orchestrator/skills/`) are credited in `packages/agent-orchestrator/THIRD_PARTY_NOTICES.md`.

## shadcn — shadcn

From [shadcn-ui/ui](https://github.com/shadcn-ui/ui) (`skills/shadcn`). How the web app adds and changes its components; its CLI runs from
`apps/web`, where `components.json` is.

```
MIT License

Copyright (c) 2023 shadcn

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## tsverify — emyann

The verifier's own skill, from [emyann/tsverify](https://github.com/emyann/tsverify) (`skills/tsverify`): `.claude/skills/tsverify`,
taken from the root by `npx skills add emyann/tsverify -a claude-code --copy -y` and refreshed by `npx skills update`. It describes the
release it was taken from; the package this repository pins, `@emyann/tsverify`, installs the pages it cites under
`node_modules/@emyann/tsverify/docs/`. Its author and its licence, MIT, are this repository's own (`LICENSE`).

## The design system kit — french-tech-homies

From [french-tech-homies/design-system](https://github.com/french-tech-homies/design-system), through its shadcn registry (`@ds` in
`apps/web/components.json`). Material Design 3 components on React Aria and Tailwind, their tokens and theme generator, in
`apps/web/src/components/ui/ds`, and the three skills that come with them, in `apps/web/.claude/skills`. The kit's `RELEASE.json`
records the release they came with, its version and the digests of each file, the skills' under `project`.

```
MIT License

Copyright (c) 2026 french-tech-homies

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
