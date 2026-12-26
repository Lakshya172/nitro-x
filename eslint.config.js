import js from '@eslint/js'
import { defineConfig } from 'eslint/config'
import ts from 'typescript-eslint'
import hooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
export default defineConfig(
  {
    ignores: [
      'dist/**',
      '.playwright/**',
      '.scratch/**',
      'test-results/**',
      'playwright-report/**',
      'coverage/**',
    ],
  },
  { files: ['scripts/*.mjs'], languageOptions: { globals: globals.node } },
  js.configs.recommended,
  ts.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    rules: { 'no-restricted-imports': ['error', { patterns: ['react-dom/*'] }] },
  },
  { files: ['src/main.tsx'], rules: { 'no-restricted-imports': 'off' } },
  {
    files: ['src/**/*.tsx'],
    plugins: { 'react-hooks': hooks },
    rules: { ...hooks.configs.recommended.rules },
  },
  {
    files: ['src/{engine,game,audio,config,controls,multiplayer}/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: ['react', 'react/*', 'react-dom', 'react-dom/*', '**/ui/*'] },
      ],
    },
  },
)
