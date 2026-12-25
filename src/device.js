// Règles propres à certains téléphones (config.js > devices).
// L'app Android transmet la marque et le modèle (MainActivity.java) ; dans un
// navigateur, on lit le modèle dans l'identifiant du navigateur s'il y figure.
export function deviceName(win = window) {
  try { if (win.BlokkoDevice) return win.BlokkoDevice.name(); } catch (e) { /* hors de l'app */ }
  return win.navigator.userAgent;
}
// Premier profil dont `match` correspond au téléphone : { key, ...règles }, ou null
export function deviceProfile(devices, name) {
  for (const [key, d] of Object.entries(devices || {})) {
    if (new RegExp(d.match, 'i').test(name)) return Object.assign({ key }, d);
  }
  return null;
}
