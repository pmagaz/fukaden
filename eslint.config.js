import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// The engine must stay pure and deterministic (03-architecture.md §5, 09-agent-playbook.md §3):
// no UI libraries, no wall-clock time, no unseeded randomness, no timers.
const engineForbiddenImports = {
  patterns: [
    {
      group: [
        'pixi.js',
        'pixi.js/*',
        '@pixi/*',
        'gsap',
        'gsap/*',
        'react',
        'react/*',
        'react-dom',
        'react-dom/*',
      ],
      message: 'The engine is pure: UI and animation libraries are not allowed.',
    },
  ],
};

const engineForbiddenSyntax = [
  {
    selector: "MemberExpression[object.name='Math'][property.name='random']",
    message: 'Use the seeded generator stored in the game state, never Math.random.',
  },
  { selector: "Identifier[name='Date']", message: 'The engine must not read time.' },
  { selector: "Identifier[name='performance']", message: 'The engine must not read time.' },
  { selector: "Identifier[name='setTimeout']", message: 'The engine must not use timers.' },
  { selector: "Identifier[name='setInterval']", message: 'The engine must not use timers.' },
];

export default tseslint.config(
  {
    ignores: ['**/dist/**', '**/coverage/**', '**/playwright-report/**', '**/test-results/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', destructuredArrayIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['packages/engine/**/*.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      'no-restricted-imports': ['error', engineForbiddenImports],
      'no-restricted-syntax': ['error', ...engineForbiddenSyntax],
      'no-restricted-globals': ['error', 'window', 'document', 'globalThis', 'crypto'],
    },
  },
  {
    files: ['packages/client/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    files: ['**/{tools,scripts}/**/*.{ts,mjs}', '*.config.{js,ts}', 'packages/*/*.config.{js,ts}'],
    languageOptions: { globals: globals.node },
  },
  prettier,
);
