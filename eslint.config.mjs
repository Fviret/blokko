// Analyse automatique du code : `npm run lint`
import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['android/**', 'www/**', 'node_modules/**'] },
  js.configs.recommended,
  {
    rules: {
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  // Jeu (modules du navigateur)
  { files: ['game.js', 'src/**/*.js'], languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: globals.browser } },
  // Scripts classiques chargés par la page (et logic.js aussi utilisé par Node pour les tests)
  { files: ['logic.js', 'sudoku.js', 'config.js'], languageOptions: { ecmaVersion: 2022, sourceType: 'script', globals: { ...globals.browser, module: 'readonly' } } },
  { files: ['sw.js'], languageOptions: { ecmaVersion: 2022, sourceType: 'script', globals: globals.serviceworker } },
  // Tests et outils (Node)
  { files: ['tests/**/*.js'], languageOptions: { ecmaVersion: 2022, sourceType: 'commonjs', globals: globals.node } },
  { files: ['scripts/**/*.mjs', 'eslint.config.mjs'], languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: globals.node } },
];
