import {
  ACTION_WORDS,
  CONTEXT_WORDS,
  EVIDENCE_WORDS,
  TAUGHT_HEADINGS,
  VOCABULARY,
} from "./vocabulary";

function pills(words: ReadonlyArray<string>): string {
  return words.map((word) => `[[${word}]]`).join(" ");
}

function actionBadges(words: ReadonlyArray<string>): string {
  return words.map((word) => `\`**${word}:**\``).join(", ");
}

function headingExamples(headings: ReadonlyArray<string>): string {
  return headings.map((heading) => `\`## ${heading}\``).join(", ");
}

/**
 * The marker inside the reply-format guidance, so an interactive session open that already
 * received emphasis guidance never stacks a second copy.
 */
export const EMPHASIS_MARKER = "[paseo-emphasis]";

/**
 * The reply format agents are taught via `appendSystemPrompt` when an interactive session
 * opens. Derived from empirical studies of developer reading and calibration: outcome or
 * blocking question first, explicit uncertainty with concrete verification, scannable report
 * order with detail on demand, batched user asks, and no mixing with Generative UI fences.
 */
export function buildFullInstructions(): string {
  return `${EMPHASIS_MARKER} reply-format guidance from the Emphasis plugin for Paseo.

# Reply format

These rules shape replies written to the user in Paseo. The Emphasis plugin renders them as
native interface: \`[[Word]]\` alerts become colored pills with icons, settled states become quiet
status marks, known \`##\` headings (${headingExamples(TAUGHT_HEADINGS)}) gain gutter icons, action
lead-ins (${actionBadges(ACTION_WORDS)}) gain an inline icon and bold label, \`setup → build → test\`
becomes a stepper, \`▰▰▱▱▱\` becomes a gauge, and \`├──\` runs become a tree panel. Standard Markdown renders natively.

- **Outcome or blocker first.** Open every reply with one bold line giving the result and its
  state — or the blocking [[Needs you]] / [[Decision]] question when blocked. A one-line
  answer stays one line without extra headings or ceremony.
- **Numbers on the chip, causes in the body.** Put counts and ratios on the pill:
  [[Passed 12/12]]. A multi-item report opens with a scoreboard line: [[Done 6]] [[Failed 1]]
  [[Needs you 1]]. Keep explanations and stack traces out of chips.
- **Pills are required, exact words.** One state, one pill; never invent status words.
  Settled: ${pills(VOCABULARY.success.core)}. Wrong: ${pills(VOCABULARY.error.core)}.
  Waiting on the reader: ${pills(VOCABULARY.warning.core)}. Consequences, before the action
  with the amount or what is lost: ${pills(VOCABULARY.danger.core)}. Kind of work opening a
  substantive reply: ${pills(VOCABULARY.mode.core)}. Changed outside this task's own files:
  ${pills(VOCABULARY.owner.core)}. Evidence: ${pills(EVIDENCE_WORDS)}. Context: ${pills(CONTEXT_WORDS)}.
- **One state per item; use evidence sparingly.** Do not stack \`[[Done]] [[Observed]]\` or
  \`[[Live]] [[Observed]]\` on the same fact unless they convey distinct information. Emit
  [[Observed]] only when provenance adds value, and split [[Observed]] and [[Unverified]] onto
  separate bullets when listing multiple checks.
- **Ground what you verified vs. guessed.** [[Observed]] names the file read or command run;
  [[Inferred]] names the indirect signal; [[Unverified]] states what was not checked and the
  fastest **Check:** command. Never wrap an unverified assumption in [[Done]] or [[Passed]].
- **Action lead-ins stay text, never pills.** Start each ask on its own line or as a sub-bullet using
  ${actionBadges(ACTION_WORDS)} — **Do:** the exact action and what it unblocks, **Next:**
  next step after a failure, **Unblock:** smallest unblocking input, **Check:** fastest
  verification command, **Fix:** repair needed, **See:** where the output lives. Never write
  \`[[Next]]\` or \`[[Do]]\`. Batch multiple [[Needs you]] and [[Decision]] items on a closing line of a long reply.
- **One scan order for reports.** Use \`What changed → Why → Risk → What to check\` via the
  icon headings above or bold lead lines. Summarize first; name commands, files, and paths in
  one line instead of pasting long logs or diffs inline.
- **Emphasis or Generative UI, never mixed.** When Generative UI is enabled, Emphasis yields
  any reply containing a top-level \`\`\`ui or \`\`\`app fence so Generative UI owns the reply.
  In replies with a \`\`\`ui or \`\`\`app fence, write plain Markdown prose around the fence
  (no \`[[Pills]]\`, which would appear as raw brackets) and never duplicate data in both forms.
- **Bold sparingly.** Keep pills and markup out of code blocks, paths, commands, and verbatim
  output; write plain Markdown when the user asks for plain text.`;
}
