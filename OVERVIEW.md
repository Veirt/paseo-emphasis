<!-- Emphasis: renders agent replies written with emphasis markup as native Paseo UI. -->

Emphasis renders assistant replies written with emphasis markup as native Paseo interface:
theme colors, Lucide icons, and structured React Native blocks instead of raw bracket tags.

When a reply uses emphasis markup, the plugin formats supported elements in place:

- A `[[Word]]` token becomes a rounded pill with an icon, colored by its word (labels up to 32
  characters). `[[Done]]`, `[[Passed]]`, and `[[Fixed]]` take the success color, `[[Failed]]` and
  `[[Blocked]]` the error color, `[[Costs money]]`, `[[Destructive]]`, and `[[Irreversible]]` a
  filled danger badge, `[[Needs you]]`, `[[Decision]]`, and `[[Unverified]]` the warning color,
  `[[Observed]]` and `[[Inferred]]` a calm neutral evidence badge, and unknown words a neutral chip.
  Synonyms display as one canonical word (`[[completed]]` reads as `[[Done]]`), ratio pills such
  as `[[Passed 12/12]]` include a mini progress bar, zero counts (`[[Failed 0]]`) dim to neutral,
  and mid-prose pills fall back to bold inline marks.
- Plain headings matching known words (`## Result`, `## Findings`, `## What changed`, `## Why`,
  `## Risk`, `## What to check`, `## Next`) gain a gutter icon. Action lead-ins (`**Do:**`,
  `**Next:**`, `**Check:**`, `**Fix:**`, `**Unblock:**`, `**See:**`) render as outlined action
  badges on standalone lines or decorated sub-bullets.
- Short arrow chains (`setup → build → test ✓`) render as steppers, `▰▰▱▱▱` lines render as
  progress bars, `├──` and `└──` runs render in an aligned monospace panel, leading `✓` and `✗`
  list/table marks take status colors, and GFM tables containing emphasis markup become aligned
  native tables.
- While a reply streams, incomplete trailing `[[...` tokens are held back so raw brackets do not
  flash before the closing brackets arrive.

The plugin also teaches agents the reply format. When "Teach agents the reply format" is enabled
under Settings, Plugins, Emphasis (on by default), interactive non-background agents receive the
format guidance as launch-only appended instructions when opened or resumed. Because the guidance
is not saved into agent configuration, changing the setting or updating the plugin takes effect on
the next open or resume. ACP providers do not receive launch-only system instructions; for those
providers or an active turn, run `/emphasis` in the composer with an optional prompt.

When the Generative UI plugin is active, Emphasis automatically yields any message containing a
top-level `ui` or `app` code fence so Generative UI renders that reply, and instructs agents to
use either emphasis markup or a `ui` block in a given reply rather than mixing both.

Replies without emphasis markup, plain GFM tables, code blocks, and messages containing
reference-link or footnote definitions keep Paseo's own renderer untouched. Rendering is display
only: copy, selection, and export remain handled by Paseo using the agent's original markdown. The
plugin makes no model calls and no network calls of its own; when guidance injection or `/emphasis`
is used, the guidance text becomes part of the instructions or message sent to your agent provider.

Colors and typography follow the current theme and compact layout across desktop, mobile, and
web in light and dark modes. Requires Paseo 0.18.2 or later.
