// Copie les fichiers du jeu dans www/ (le dossier que Capacitor met dans l'app).
import { cpSync, rmSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'www');
const files = ['index.html', 'style.css', 'config.js', 'logic.js', 'sudoku.js', 'game.js', 'src', 'manifest.webmanifest', 'sw.js', 'icons'];

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const f of files) cpSync(join(root, f), join(out, f), { recursive: true });
console.log('www/ prêt :', files.join(', '));
