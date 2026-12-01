import cloudflare from "@cloudflare/oxlint-config";
import { defineConfig } from "oxlint";

export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  ignorePatterns: [...cloudflare.ignorePatterns, ".repos/**"],
  rules: {
    // Carried forward from the previous .oxlintrc.json.
    "unicorn/no-array-callback-reference": "error",
  },
});
