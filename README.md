# paseo-emphasis

A Paseo plugin that renders agent replies as native UI.

![Before and after rendering with paseo-emphasis](assets/comparison.png)

![Before and after table rendering with paseo-emphasis](assets/comparison-table.png)

```markdown
[[Investigate]] [[Passed 6/6]] Checks green; one follow-up remains.

## Result

- [[Broken]] **Frame dropped on the main loop.**
  - **Do:** profile `renderLoop` in `client/render.ts`
- [[Unverified]] Live mobile layout
  - **Check:** verify row wrapping in compact mode
```

## Markup

- **Pills** `[[Done]]`, `[[Passed 12/12]]`: colored chips with a matching icon and tone (up to 32 characters). Ratios draw a mini bar, zero counts (`[[Failed 0]]`) dim to neutral, unknown words become neutral chips, and mid-prose pills render as bold inline marks (`✓` / `⚠` / `✕`).
- **Headings** `## Result`, `## Findings`, `## What changed`, `## Why`, `## Risk`, `## What to check`, `## Next`: plain headings whose title matches a known word take a matching icon in the gutter.
- **Action badges** `**Do:**`, `**Next:**`, `**Check:**`, `**Fix:**`, `**Unblock:**`, `**See:**`: bold action lead-ins render as outlined badges on standalone lines or decorated sub-bullets (distinct from green status pills).
- **Tables**: GFM tables with matching header and delimiter column counts that contain emphasis syntax become native grids with delimiter alignment; plain GFM tables stay with Paseo Markdown.
- **Steppers** `setup → build → test`: chains of short tokens draw as chips joined by chevrons, with `✓`/`✗` marks attaching to their step.
- **Trees**: `├──` and `└──` runs render as one aligned monospace panel.
- **Gauges** `▰▰▱▱▱`: segmented or continuous progress bars colored by completion ratio.
- **Marks** `✓` / `✗`: leading item marks and table status marks take success or danger styling.
- **Fences, indented code, reference definitions, and plain paragraphs**: messages without emphasis markup, code blocks, or messages containing link/footnote reference definitions delegate cleanly to the host `<Markdown>` renderer.

## Reply guidance

Agents receive the reply format two ways:

- **Launch-only open hook:** when **Settings → Plugins → Emphasis → Teach agents the reply format** is on, the server appends the format guidance to `appendSystemPrompt` on every interactive, non-background `agent.open.before` launch without modifying saved agent config. Setting changes or plugin updates apply on the next open or resume.
- **Slash command:** run `/emphasis` in the composer (with optional prompt text) to send the guidance explicitly — useful for active turns or ACP providers, which do not forward launch-only `appendSystemPrompt`.

The guidance prioritizes the outcome or blocking question first, numbers on the chip, concrete grounding (`[[Observed]]`, `[[Inferred]]`, `[[Unverified]]`), batched user asks, detail on demand, and mutual exclusion with Generative UI. When a message contains a top-level ` ```ui ` or ` ```app ` fence, Emphasis yields the message to Generative UI so the two transformers never collide. Word lists in guidance and icon/tone tables share definitions in `shared/vocabulary.ts`.

## How it works

The client registers an `assistant_message` timeline transformer and a version `2` renderer (`EMPHASIS_KIND = "emphasis"`). It yields to top-level ` ```ui ` / ` ```app ` fences, suppresses half-typed trailing `[[...` tokens while streaming, and parses replies into typed blocks (`markdown`, `heading`, `chips`, `list`, `stepper`, `gauge`, `tree`, `table`).

Rendering is display-only (`phase` and `blocks`): Paseo `>=0.18.2` provides the turn footer, fork, and copy/export actions from the original markdown source directly. The server registers host-scoped preferences and the `agent.open.before` hook.

## Development

Requires [bun](https://bun.sh) and a Paseo daemon (`>=0.18.2`) with plugins enabled.

```bash
bun install
bun run check
```

Individual checks: `bun run typecheck`, `bun run lint`, `bun run format:check`, and `bun run test`.

## Credits

- [pi-emphasis](https://github.com/johnlindquist/pi-emphasis) by John Lindquist (MIT): the pill idea and reply-guidance approach.
- [paseo-plugin-genui](https://github.com/anh-chu/paseo-plugin-genui): Paseo settings and slash-command patterns.
