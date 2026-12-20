import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'coverage/**',
      'android/**',
      'ios/**',
      '.agents/**',
      'playwright-report/**',
      'test-results/**',
      'node_modules/**',
    ],
  },
  {
    // Global commercial-license ban across all JS/TS files
    files: ['**/*.{ts,tsx,js,mjs,cjs}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@svg-maps/france.regions', '@svg-maps/france.regions/*'],
              message:
                'Licence CC-BY-NC-4.0 interdite pour Play Store / App Store : utilisez exclusivement world-atlas (ISC) et IGN Licence Ouverte 2.0.',
            },
          ],
        },
      ],
    },
  },
  {
    // Node scripts, root configs, and Playwright E2E tests (no React Hooks/Refresh rules)
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['*.config.{ts,js,mjs}', 'scripts/**/*.{js,mjs,ts}', 'tests/e2e/**/*.ts'],
    languageOptions: {
      ecmaVersion: 2023,
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    // Application source & Vitest unit/integration tests
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['src/**/*.{ts,tsx}', 'tests/unit/**/*.ts', 'tests/integration/**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2023,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    // React Refresh scoped strictly to React component files
    files: ['src/**/*.tsx'],
    plugins: {
      'react-refresh': reactRefresh,
    },
    rules: {
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    // Strict purity boundary for src/engine/** — zero React, DOM, Capacitor, or non-deterministic globals
    files: ['src/engine/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@svg-maps/france.regions',
              message: 'Licence CC-BY-NC-4.0 interdite.',
            },
            {
              name: 'react',
              message: 'src/engine/ doit rester 100% pur (aucun import React).',
            },
            {
              name: 'react-dom',
              message: 'src/engine/ doit rester 100% pur (aucun import React DOM).',
            },
            {
              name: 'zustand',
              message: 'src/engine/ doit rester 100% pur (aucun import Zustand).',
            },
            {
              name: 'lucide-react',
              message: 'src/engine/ doit rester 100% pur (aucun import UI).',
            },
            {
              name: 'virtual:pwa-register',
              message: 'src/engine/ doit rester 100% pur (aucun import PWA).',
            },
          ],
          patterns: [
            {
              group: [
                '@svg-maps/france.regions',
                '@svg-maps/france.regions/*',
                'react/*',
                'react-dom/*',
                'zustand/*',
                'lucide-react/*',
                '@capacitor/*',
                'virtual:pwa-register*',
              ],
              message:
                'src/engine/ doit rester 100% pur (aucun import React, DOM, Zustand, UI, Capacitor, PWA ou licence NC).',
            },
          ],
        },
      ],
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Utilisez le PRNG déterministe (src/engine/prng.ts) au lieu de Math.random().',
        },
        {
          object: 'Date',
          property: 'now',
          message: 'src/engine/ doit rester déterministe : utilisez state.day / state.currentDate.',
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'window', message: 'src/engine/ ne doit pas accéder au DOM (window).' },
        { name: 'document', message: 'src/engine/ ne doit pas accéder au DOM (document).' },
        { name: 'localStorage', message: 'Utilisez src/platform/storage.ts hors moteur.' },
        { name: 'sessionStorage', message: 'Utilisez src/platform/storage.ts hors moteur.' },
        { name: 'indexedDB', message: 'Utilisez src/platform/storage.ts hors moteur.' },
        { name: 'navigator', message: 'src/engine/ ne doit pas accéder à navigator.' },
        { name: 'fetch', message: 'Aucun appel fetch direct dans src/engine/.' },
      ],
    },
  },
);
