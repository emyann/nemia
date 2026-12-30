- **Sign off with what you had to work out** (`workedOut`): what you found out that is written nowhere you could read, each under a topic
  named as a skill covering it would be, lowercase words joined by dashes, and nothing else there; empty when you worked nothing out.
  The stats review counts the topics, and suggests a skill for one that comes back in many runs.
- **A card says what it is in its first words.** Its title opens with its initiative's short name, or else its area, then what becomes
  true: `<area>: <what becomes true>`. About 60 characters: a run's id is the slug of the first 28 or so. The areas are
  ${{ settings.areas }}.
- **Every card carries labels:** `area=<area>`, `work=feature|fix|cleanup|docs|measure`, and `initiative=<name>` when it belongs to one
  (`labels:` in its frontmatter, or `--label` at `nemia inbox add`). A card's run is created with them.
- **When a call your work needs is refused, do not route around it in silence**: sign off with it at the top, as an open question —
  what was refused, what it was for, and what you did instead — so the person who reads your sign-off decides. A risk noted in passing
  is not enough.
- **A tool's own interface is read from the tool, not from memory.** gh's by `gh help <command> …` and `gh --version`, never `gh
  <command> --help`, which can run an alias or an extension; claude's by `claude --help`, `claude --version` and `claude <command>
  [<subcommand>] --help`, typed exactly so. Where your fence refuses it, read the tool's published manual (gh's own help, at
  `cli.github.com/manual/<command>`) and cite it as a page read. A library's interface the same way: its published documentation and the
  types of the version installed, both cited, never an interface from memory.
- **A card routed wrong is said, not worked around.** A card the front door routed (its run's brief says the door's reason) whose ask
  is not what your workflow is for — an idea still loose in build or quick, a decision left open in quick, a question that asks no
  change, a decision that needs evidence first in any workflow but research, a question in research that reading alone answers — signs off
  `blocked`, saying which workflow it needs and why, so the person sends the card on with one command: `nemia inbox
  resend <card> --workflow <workflow>` sends on the latest run of the card's work, filing the card again under a name of its own, handed the
  blocked run, on the workflow it needs, or, with no `--workflow`, keeping its labels, `sdlc/stage=sprint` and `sdlc/state=ready-to-work`,
  for the door to route it again; and it cancels the blocked run. A run with no card behind it is sent on the same way: `nemia resend <run>
  [--workflow <workflow>]`. Nothing re-routes a card on its own. Build's design is the one exception: where its decision lacks evidence, it
  signs off `blocked` with the question alone, and the person starts a research run on that question and continues the design, so the card
  is not sent on and the build is not cancelled.
