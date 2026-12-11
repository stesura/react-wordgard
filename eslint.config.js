import eslintComments from "@eslint-community/eslint-plugin-eslint-comments";
import js from "@eslint/js";
import vitest from "@vitest/eslint-plugin";
import prettier from "eslint-config-prettier";
import { createTypeScriptImportResolver } from "eslint-import-resolver-typescript";
import importX from "eslint-plugin-import-x";
import noUnsanitized from "eslint-plugin-no-unsanitized";
import reactHooks from "eslint-plugin-react-hooks";
import regexp from "eslint-plugin-regexp";
import sonarjs from "eslint-plugin-sonarjs";
import svelte from "eslint-plugin-svelte";
import unicorn from "eslint-plugin-unicorn";
import globals from "globals";
import tseslint from "typescript-eslint";

const { rules: reactHooksRules } = reactHooks.configs.flat.recommended;

const sources = ["**/*.ts", "**/*.tsx", "**/*.svelte"];
const shipped = ["packages/*/src/**/*.{ts,tsx,svelte}", "demo/**/*.{ts,tsx,svelte}"];

// The flush orders the views' work: a deferral hides an ordering bug.
const deferral = {
  selector:
    "CallExpression:matches([callee.name=/^(setTimeout|requestAnimationFrame|queueMicrotask)$/], [callee.property.name=/^(setTimeout|requestAnimationFrame|queueMicrotask)$/])",
  message:
    "A deferral hides an ordering bug: hook the flush or the editor's update cycle instead. Disable with the reason when one is right.",
};

const noUseEffect = {
  selector:
    "CallExpression:matches([callee.name='useEffect'], [callee.object.name='React'][callee.property.name='useEffect'])",
  message:
    "No `useEffect` for derived state (compute it in render) or an event's work (do it in the handler). Where an effect is right, disable with the reason.",
};

const tests = ["**/__tests__/**", "**/*.test.{ts,tsx}", "test/**", "bench/**"];

/** The type-aware rules, which only `check:lint:types` runs (eslint.types.config.js). */
export const typedRules = {
  "@typescript-eslint/no-floating-promises": "error",
  // JSX's `onClick={async () => …}` passes.
  "@typescript-eslint/no-misused-promises": ["error", { checksVoidReturn: { attributes: false } }],
  "@typescript-eslint/await-thenable": "error",
  "@typescript-eslint/switch-exhaustiveness-check": "error",
  "@typescript-eslint/no-unnecessary-type-assertion": "error",
  "@typescript-eslint/no-deprecated": "error",
  "@typescript-eslint/no-unnecessary-condition": "error",
  "@typescript-eslint/no-unsafe-assignment": "error",
  "@typescript-eslint/no-unsafe-member-access": "error",
  "@typescript-eslint/no-unsafe-argument": "error",
  "@typescript-eslint/no-unsafe-return": "error",
  "@typescript-eslint/no-unsafe-call": "error",
};

// A real exception goes through a suppressions baseline (eslint-suppressions.types.json for the typed rules), not an inline comment. The typed rules
// too: the fast tier would read their disables as unused.
const neverDisabled = [
  "@typescript-eslint/consistent-type-assertions",
  "@typescript-eslint/no-non-null-assertion",
  "@typescript-eslint/ban-ts-comment",
  ...Object.keys(typedRules),
  "func-style",
  "prefer-arrow-callback",
  // Its own rules, or a disable of `no-restricted-disable` would unlock the rest.
  "@eslint-community/eslint-comments/*",
];

export default tseslint.config(
  // test/wordgard/ holds unchanged copies of Wordgard's tests.
  { ignores: ["**/dist/", "**/.svelte-kit/", "demo-dist/", "test/wordgard/"] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: {
      globals: globals.browser,
    },
    plugins: { "react-hooks": reactHooks },
    rules: {
      ...reactHooksRules,
      "no-console": ["error", { allow: ["error"] }],
      "react-hooks/exhaustive-deps": [
        "warn",
        {
          additionalHooks: "(useEditorEffect|useLayoutGroupEffect|useClientLayoutEffect$)",
        },
      ],
      "sort-imports": ["error", { allowSeparatedGroups: true, ignoreDeclarationSort: true }],
      // The TypeScript compiler checks this.
      "@typescript-eslint/no-unused-vars": "off",
    },
  },
  {
    linterOptions: { reportUnusedDisableDirectives: "error", reportUnusedInlineConfigs: "error" },
    plugins: { "@eslint-community/eslint-comments": eslintComments },
    rules: {
      "@eslint-community/eslint-comments/no-restricted-disable": ["error", ...neverDisabled],
      "@eslint-community/eslint-comments/require-description": "error",
      "@eslint-community/eslint-comments/no-unlimited-disable": "error",
      "@eslint-community/eslint-comments/no-use": [
        "error",
        { allow: ["eslint-disable-next-line"] },
      ],
      "@typescript-eslint/ban-ts-comment": [
        "error",
        {
          "ts-ignore": true,
          "ts-nocheck": true,
          "ts-check": false,
          "ts-expect-error": "allow-with-description",
          minimumDescriptionLength: 10,
        },
      ],
    },
  },
  {
    files: sources,
    plugins: { "import-x": importX, unicorn, regexp, "no-unsanitized": noUnsanitized },
    settings: {
      "import-x/resolver-next": [createTypeScriptImportResolver({ alwaysTryTypes: true })],
    },
    rules: {
      // Narrow with a guard or fix the type.
      "@typescript-eslint/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { prefer: "type-imports", fixStyle: "inline-type-imports" },
      ],
      "func-style": ["error", "expression"],
      // A named callback is a component: its name is what devtools and warnings show.
      "prefer-arrow-callback": ["error", { allowNamedFunctions: true }],
      "unicorn/prefer-node-protocol": "error",
      "unicorn/prefer-at": "error",
      "unicorn/prefer-string-replace-all": "error",
      "unicorn/prefer-string-starts-ends-with": "error",
      "unicorn/prefer-string-slice": "error",
      "unicorn/prefer-array-find": "error",
      "unicorn/prefer-array-some": "error",
      "unicorn/prefer-includes": "error",
      "unicorn/prefer-set-has": "error",
      "unicorn/prefer-number-properties": "error",
      "unicorn/prefer-keyboard-event-key": "error",
      "unicorn/prefer-dom-node-remove": "error",
      "no-unsanitized/method": "error",
      "no-unsanitized/property": "error",
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
      "no-script-url": "error",
      "regexp/no-super-linear-backtracking": "error",
      "import-x/first": "error",
      "import-x/no-duplicates": ["error", { "prefer-inline": true }],
      "import-x/no-empty-named-blocks": "error",
      "import-x/no-named-default": "error",
      "import-x/no-self-import": "error",
      "import-x/no-useless-path-segments": "error",
    },
  },
  {
    // The views and demos: an over-long function or too many arguments is a finding.
    files: shipped,
    ignores: tests,
    plugins: { sonarjs },
    rules: {
      "max-params": ["error", 4],
      "max-depth": ["error", 4],
      "sonarjs/cognitive-complexity": ["error", 25],
      "no-restricted-syntax": ["error", deferral],
    },
  },
  {
    files: ["packages/react/src/**/*.{ts,tsx}", "demo/*.{ts,tsx}", "demo/decorations/**"],
    ignores: tests,
    rules: { "no-restricted-syntax": ["error", deferral, noUseEffect] },
  },
  {
    // import-x reads what a file imports with the file's own parser, and Svelte's can't read a
    // `.d.ts`.
    files: ["**/*.svelte"],
    rules: Object.fromEntries(
      Object.keys(importX.rules).map((rule) => [`import-x/${rule}`, "off"])
    ),
  },
  {
    // Tests: partial mocks and `!` are allowed.
    files: tests,
    rules: {
      "@typescript-eslint/consistent-type-assertions": "off",
      "@typescript-eslint/no-non-null-assertion": "off",
      // Server-rendered markup, put in the page to hydrate.
      "no-unsanitized/property": "off",
    },
  },
  {
    files: ["**/*.test.{ts,tsx}"],
    plugins: { vitest },
    rules: {
      "vitest/no-focused-tests": "error",
      "vitest/no-disabled-tests": "error",
      "vitest/expect-expect": [
        "error",
        { assertFunctionNames: ["expect", "expect*", "assert*", "ist", "asWordgard"] },
      ],
      "vitest/no-conditional-expect": "error",
      "vitest/consistent-test-it": ["error", { fn: "it", withinDescribe: "it" }],
      // Vitest's `expect(value, message)`.
      "vitest/valid-expect": ["error", { maxArgs: 2 }],
      "vitest/no-identical-title": "error",
      "vitest/no-done-callback": "error",
      "vitest/no-duplicate-hooks": "error",
      "vitest/prefer-hooks-on-top": "error",
      "vitest/no-test-return-statement": "error",
      "vitest/no-commented-out-tests": "error",
      "vitest/prefer-to-be": "error",
      "vitest/prefer-to-have-length": "error",
      "no-restricted-syntax": [
        "error",
        {
          // The executor itself sleeping (`new Promise((r) => setTimeout(r, n))`).
          selector:
            "NewExpression[callee.name='Promise'] > :function > CallExpression[callee.name='setTimeout'], NewExpression[callee.name='Promise'] > :function > BlockStatement > ExpressionStatement > CallExpression[callee.name='setTimeout']",
          message:
            "No sleeps in tests: fake timers (`vi.useFakeTimers`), or wait for the condition (`vi.waitFor`).",
        },
        {
          selector:
            "CallExpression[callee.object.name='vi'][callee.property.name='setConfig'], CallExpression:matches([callee.name=/^(it|test|describe)$/], [callee.object.name=/^(it|test|describe)$/]) > ObjectExpression > Property[key.name='timeout'], CallExpression:matches([callee.name=/^(it|test|describe)$/], [callee.object.name=/^(it|test|describe)$/]) > Literal.arguments:nth-child(3)",
          message: "No raised timeouts: a slow test is a finding, fix what makes it slow.",
        },
      ],
    },
  },
  {
    // A benchmark reports, it doesn't assert.
    files: ["bench/**"],
    rules: { "vitest/expect-expect": "off" },
  },
  {
    files: ["*.{js,ts}", "scripts/**/*.js"],
    languageOptions: { globals: globals.node },
  },
  {
    files: ["scripts/**/*.js"],
    rules: { "no-console": "off" },
  },
  // Vue's composables run once, in `setup`, and Svelte's in a component's script: React's rules
  // don't apply.
  {
    files: [
      "packages/vue/**/*.ts",
      "demo/vue/**/*.ts",
      "packages/svelte/**/*.{ts,svelte}",
      "demo/svelte/**/*.{ts,svelte}",
      "bench/svelte/**/*.svelte",
    ],
    rules: Object.fromEntries(Object.keys(reactHooksRules).map((rule) => [rule, "off"])),
  },
  svelte.configs.recommended,
  {
    files: ["**/*.svelte", "**/*.svelte.ts"],
    languageOptions: { parserOptions: { parser: tseslint.parser } },
  },
  prettier,
  svelte.configs.prettier
);
