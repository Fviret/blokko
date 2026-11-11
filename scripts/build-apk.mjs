// Compile l'APK Android avec le Java et le SDK fournis par Android Studio,
// puis le copie à la racine du projet sous le nom Blokko.apk.
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = { ...process.env };
const jbr = '/Applications/Android Studio.app/Contents/jbr/Contents/Home';
if (!env.JAVA_HOME && existsSync(jbr)) env.JAVA_HOME = jbr;
if (!env.ANDROID_HOME) env.ANDROID_HOME = join(homedir(), 'Library/Android/sdk');

// Version automatique : versionName = "version" de package.json, versionCode +1 à chaque APK
// (Android refuse d'installer par-dessus un APK de même versionCode... ou plus récent)
const gradleFile = join(root, 'android/app/build.gradle');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
let gradle = readFileSync(gradleFile, 'utf8');
const code = Number((gradle.match(/versionCode (\d+)/) || [])[1] || 0) + 1;
gradle = gradle.replace(/versionCode \d+/, `versionCode ${code}`).replace(/versionName "[^"]*"/, `versionName "${pkg.version}"`);
writeFileSync(gradleFile, gradle);
console.log(`Version ${pkg.version} (code ${code})`);

execSync('./gradlew assembleDebug', { cwd: join(root, 'android'), env, stdio: 'inherit' });

const apk = join(root, 'android/app/build/outputs/apk/debug/app-debug.apk');
copyFileSync(apk, join(root, 'Blokko.apk'));
console.log('\nAPK prêt : ' + join(root, 'Blokko.apk'));
