import js from '@eslint/js';
import tsParser from '@typescript-eslint/parser';
import importPlugin from 'eslint-plugin-import';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactPlugin from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const toolDirectives = [
  /^eslint-disable(?:-next-line|-line)? [\w@/-]+$/,
  /^@ts-expect-error -- \[TS\d+\]$/,
  /^@vitest-environment node$/,
  /^webpackIgnore: true$/,
  /^@vite-ignore$/,
  /^react-doctor-disable-next-line react-doctor\/[\w-]+(?:, react-doctor\/[\w-]+)*$/,
  /^fallow-ignore-next-line complexity$/,
];

const noComments = {
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (toolDirectives.some((pattern) => pattern.test(comment.value.trim()))) continue;

          context.report({ loc: comment.loc, message: 'Keep explanations in the docs.' });
        }
      },
    };
  },
};

export default defineConfig([
  {
    files: ['**/*.{js,mjs,cjs,jsx,ts,tsx}'],
    plugins: { project: { rules: { 'no-comments': noComments } } },
    rules: { 'project/no-comments': 'error' },
  },
  globalIgnores([
    '**/dist/**',
    '**/.turbo/**',
    '**/.next/**',
    '**/node_modules/**',
    '**/coverage/**',
    '**/playwright-report/**',
    '**/test-results/**',
    '**/*.snap',
    '.worktrees/**',
    '.fallow/**',
    'apps/docs/out/**',
    'apps/docs/.next/**',
    'apps/docs/next-env.d.ts',
    'packages/shaders-cli/src/test-fixtures/**',
  ]),
  {
    files: ['**/*.{js,mjs,cjs,jsx}'],
    extends: [js.configs.recommended, reactHooks.configs.flat['recommended-latest']],
    languageOptions: {
      ecmaVersion: 'latest',
      globals: { ...globals.browser, ...globals.node },
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]' }],
    },
  },
  {
    files: ['packages/**/*.{ts,tsx}', 'apps/**/*.{ts,tsx}'],
    plugins: {
      import: importPlugin,
      'jsx-a11y': jsxA11y,
      react: reactPlugin,
      'react-hooks': reactHooks,
    },
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        projectService: {
          allowDefaultProject: [
            'packages/shaders/*.config.{ts,mts,cts}',
            'apps/docs/vitest.config.ts',
            'packages/*/posters/*.{ts,tsx}',
          ],
          defaultProject: 'tsconfig.eslint.json',
        },
        tsconfigRootDir: import.meta.dirname,
        ecmaVersion: 'latest',
        sourceType: 'module',
        ecmaFeatures: { jsx: true },
      },
      globals: { ...globals.browser, ...globals.node },
    },
    settings: {
      'import/parsers': {
        '@typescript-eslint/parser': ['.ts', '.tsx'],
      },
      'import/extensions': ['.js', '.jsx', '.ts', '.tsx'],
      'import/resolver': {
        typescript: {
          alwaysTryTypes: true,
          project: ['packages/*/tsconfig.json', 'apps/*/tsconfig.json'],
        },
        node: true,
      },
      react: {
        version: 'detect',
      },
    },
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    rules: {
      '@typescript-eslint/array-type': ['error', { default: 'array-simple' }],
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/consistent-type-assertions': [
        'error',
        {
          assertionStyle: 'as',
          objectLiteralTypeAssertions: 'never',
          arrayLiteralTypeAssertions: 'never',
        },
      ],
      '@typescript-eslint/no-unsafe-type-assertion': 'error',
      '@typescript-eslint/no-shadow': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { ignoreRestSiblings: true, argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-unnecessary-condition': 'error',
      '@typescript-eslint/no-misused-promises': [
        'error',
        { checksVoidReturn: { attributes: false } },
      ],
      '@typescript-eslint/strict-boolean-expressions': ['error', { allowString: false }],
      'padding-line-between-statements': [
        'error',
        { blankLine: 'always', prev: ['const', 'let', 'var'], next: '*' },
        { blankLine: 'any', prev: ['const', 'let', 'var'], next: ['const', 'let', 'var'] },
        { blankLine: 'always', prev: '*', next: 'return' },
        { blankLine: 'always', prev: 'directive', next: '*' },
        { blankLine: 'always', prev: '*', next: 'function' },
        { blankLine: 'always', prev: 'function', next: '*' },
        { blankLine: 'always', prev: 'import', next: '*' },
        { blankLine: 'any', prev: 'import', next: 'import' },
      ],
      complexity: ['error', 20],
      eqeqeq: ['error', 'smart'],
      'import/order': 'off',
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-nested-ternary': 'error',
      'no-plusplus': 'error',
      'no-shadow': 'off',
      'no-useless-computed-key': 'error',
      radix: 'error',
      'react/self-closing-comp': 'error',
      'react/jsx-sort-props': 'warn',
      'react/jsx-newline': ['error', { prevent: true }],
      'react/style-prop-object': 'error',
      'sort-imports': ['error', { ignoreCase: true, ignoreDeclarationSort: true }],
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  {
    files: [
      'packages/*/src/**/*.test.{ts,tsx}',
      'packages/*/src/**/*.spec.{ts,tsx}',
      'apps/*/src/**/*.test.{ts,tsx}',
      'apps/docs-tests/**/*.{ts,tsx}',
      'packages/*/src/**/test-setup.ts',
      'packages/*/src/**/test-scene.tsx',
    ],
    rules: {
      '@typescript-eslint/no-unnecessary-condition': 'off',
      '@typescript-eslint/strict-boolean-expressions': 'off',
      '@typescript-eslint/consistent-type-assertions': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/no-unsafe-type-assertion': 'off',
      '@typescript-eslint/unbound-method': 'off',
      '@typescript-eslint/no-empty-function': 'off',
      '@typescript-eslint/require-await': 'off',
      'no-plusplus': 'off',
    },
  },
  {
    files: ['packages/shaders/src/**/*.{ts,tsx}'],
    ignores: [
      'packages/shaders/src/index.ts',
      'packages/shaders/src/defaults.ts',
      'packages/shaders/src/gamut.ts',
      'packages/shaders/src/poster.ts',
      'packages/shaders/src/react/**',
      'packages/shaders/src/components/**',
    ],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'react',
              message: 'The engine is framework-free. React belongs under src/react.',
            },
            {
              name: 'react-dom',
              message: 'The engine is framework-free. React belongs under src/react.',
            },
          ],
          patterns: [
            {
              group: ['react/*', 'react-dom/*', '**/react/**', '**/components/**'],
              message:
                'The engine is framework-free: it must not import React or anything under src/react or src/components. See "The engine is framework-free" in AGENTS.md.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['apps/docs/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@camp-dev/shaders',
              importNames: [
                'linearChannelToSrgb',
                'linearSrgbToLinearDisplayP3',
                'linearSrgbToOklch',
                'oklabToLinearSrgb',
                'oklchInGamut',
                'oklchToGamut',
                'oklchToLinearSrgb',
                'parseColorString',
                'parseOklchString',
                'srgbChannelToLinear',
                'STYLE_DIAL_DEFAULTS',
                'useDisplayGamut',
              ],
              allowTypeImports: true,
              message:
                "Import CPU color math from '@camp-dev/shaders/color', STYLE_DIAL_DEFAULTS from '@camp-dev/shaders/defaults', and useDisplayGamut from '@camp-dev/shaders/gamut'. The root entry pulls in three/webgpu, which reads `self` at module load and crashes any server render.",
            },
          ],
        },
      ],
    },
  },
]);
