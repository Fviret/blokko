import test from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';
import { deviceName, deviceProfile } from '../src/device.js';

const require = createRequire(import.meta.url);
globalThis.window = globalThis.window || {};
require('../config.js');
const CFG = globalThis.window.GAME_CONFIG || require('../config.js');

test('règles par téléphone : le Pixel a les siennes, les autres gardent les réglages communs', () => {
  const p = deviceProfile(CFG.devices, 'Google Pixel 8a');
  assert.equal(p.key, 'pixel');
  assert.ok(p.drag.followMs < CFG.drag.followMs, 'la pièce colle plus au doigt');
  assert.ok(p.drag.settleMs > 0);
  assert.equal(deviceProfile(CFG.devices, 'HONOR RKY-LX1'), null);
  assert.equal(deviceProfile(undefined, 'Google Pixel 8a'), null);
  for (const k of Object.keys(p.drag)) assert.ok(k in CFG.drag, `réglage inconnu : ${k}`);
});

test('règles par téléphone : nom donné par l\'app, sinon identifiant du navigateur', () => {
  const navigator = { userAgent: 'Mozilla/5.0 (Linux; Android 16; Pixel 9)' };
  assert.equal(deviceName({ BlokkoDevice: { name: () => 'HONOR RKY-LX1' }, navigator }), 'HONOR RKY-LX1');
  assert.equal(deviceProfile(CFG.devices, deviceName({ navigator })).key, 'pixel');
});
