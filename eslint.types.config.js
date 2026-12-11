import config, { typedRules } from "./eslint.config.js";

// Every rule of the fast tier off, its plugins still loaded so a disable naming one resolves.
const ruleIds = new Set(config.flatMap((block) => Object.keys(block.rules ?? {})));

/**
 * The type-aware tier (`npm run check:lint:types`): only `typedRules`, which need the program
 * and cost it. Unused directives are the fast tier's to report: each tier sees only its own rules.
 */
export default [
  ...config,
  {
    ignores: [
      "**/*.js",
      "**/*.svelte",
      "bench/**",
      "demo/**",
      "test/**",
      "*.ts",
      "**/tsup.config.ts",
    ],
  },
  { rules: Object.fromEntries([...ruleIds].map((id) => [id, "off"])) },
  { linterOptions: { reportUnusedDisableDirectives: "off", reportUnusedInlineConfigs: "off" } },
  {
    files: ["packages/*/src/**/*.{ts,tsx}"],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: typedRules,
  },
];
