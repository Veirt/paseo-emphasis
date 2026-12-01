import type { EmphasisTone } from "./emphasis";

/**
 * The emphasis grammar: `core` are the words agents are taught to write; `also`
 * are accepted and colored the same.
 */
export const VOCABULARY: Record<
  Exclude<EmphasisTone, "neutral" | "action">,
  { core: Array<string>; also: Array<string> }
> = {
  error: {
    core: ["Failed", "Blocked", "Broken", "Unsafe"],
    also: ["fail", "failing", "error", "rejected", "down"],
  },
  warning: {
    core: [
      "Needs you",
      "Decision",
      "Unverified",
      "Partial",
      "Skipped",
      "In progress",
      "Pending",
      "At risk",
    ],
    also: ["needs review", "waiting", "review", "todo", "stale", "draft"],
  },
  success: {
    core: ["Done", "Passed", "Fixed", "Live", "Recommended", "Keep"],
    also: [
      "pass",
      "ready",
      "merged",
      "safe",
      "verified",
      "shipped",
      "ok",
      "approved",
      "complete",
      "completed",
      "finished",
      "healthy",
    ],
  },
  danger: { core: ["Costs money", "Destructive", "Irreversible"], also: [] },
  mode: { core: ["Brainstorm", "Investigate", "Preview", "Implement", "Qualify"], also: [] },
  owner: { core: ["Owned", "Shared", "Foreign"], also: [] },
};

/** Words that describe how a claim was grounded, not whether it succeeded. */
export const EVIDENCE_WORDS = ["Observed", "Inferred", "Unverified"] as const;

/** Neutral context words that still carry an icon. */
export const CONTEXT_WORDS = ["New", "Changed", "Optional"];

/** Explicit action lead-ins rendered as inline icon + bold text (`**Do:**`, `**Next:**`, ...). */
export const ACTION_WORDS = ["Do", "Next", "Check", "Fix", "Unblock", "See"] as const;

/** Plain Markdown headings that gain a matching Lucide icon and are taught to agents. */
export const TAUGHT_HEADINGS = [
  "Result",
  "Findings",
  "What changed",
  "Why",
  "Risk",
  "What to check",
  "Next",
] as const;
