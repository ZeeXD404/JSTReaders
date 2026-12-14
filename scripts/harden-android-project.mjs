import fs from 'fs';
import path from 'path';

const rootDir = process.cwd();
const manifestPath = path.join(rootDir, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
const proguardPath = path.join(rootDir, 'android', 'app', 'proguard-rules.pro');
const gradlePath = path.join(rootDir, 'android', 'app', 'build.gradle');
const keystorePath = path.join(rootDir, 'android', 'app', 'release.keystore');

// 1. Harden AndroidManifest.xml (deep link + disable backup & cleartext HTTP)
let xml = fs.readFileSync(manifestPath, 'utf8');
if (!xml.includes('com.jstreaders.app')) {
  const filter = `
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="com.jstreaders.app" android:host="auth" />
            </intent-filter>`;
  xml = xml.replace('</activity>', `${filter}\n        </activity>`);
}
if (/android:allowBackup="true"/.test(xml)) {
  xml = xml.replace(/android:allowBackup="true"/g, 'android:allowBackup="false"');
} else if (!xml.includes('android:allowBackup=')) {
  xml = xml.replace('<application', '<application\n        android:allowBackup="false"');
}
if (/android:usesCleartextTraffic="true"/.test(xml)) {
  xml = xml.replace(/android:usesCleartextTraffic="true"/g, 'android:usesCleartextTraffic="false"');
} else if (!xml.includes('android:usesCleartextTraffic=')) {
  xml = xml.replace('<application', '<application\n        android:usesCleartextTraffic="false"');
}
fs.writeFileSync(manifestPath, xml, 'utf8');

// 2. Write Capacitor-safe ProGuard / R8 obfuscation rules & strip debug logs
const proguardRules = [
  '-optimizationpasses 3',
  '-allowaccessmodification',
  "-repackageclasses 'o'",
  '-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod',
  '',
  '-keep class com.getcapacitor.** { *; }',
  '-keep class * extends com.getcapacitor.Plugin { *; }',
  '-keep class * extends com.getcapacitor.BridgeActivity { *; }',
  '-keepclassmembers class * {',
  '    @android.webkit.JavascriptInterface <methods>;',
  '}',
  '-keepclassmembers class * {',
  '    @com.getcapacitor.annotation.CapacitorPlugin *;',
  '    @com.getcapacitor.PluginMethod *;',
  '}',
  '-keep class androidx.webkit.** { *; }',
  '-dontwarn androidx.webkit.**',
  '',
  '-assumenosideeffects class android.util.Log {',
  '    public static boolean isLoggable(java.lang.String, int);',
  '    public static int v(...);',
  '    public static int d(...);',
  '    public static int i(...);',
  '    public static int w(...);',
  '    public static int e(...);',
  '}',
  '',
].join('\n');
fs.writeFileSync(proguardPath, proguardRules, 'utf8');

// 3. Configure release build hardening + optional release keystore signing
const hasKeystore = Boolean(
  process.env.ANDROID_KEYSTORE_BASE64 &&
    process.env.ANDROID_KEYSTORE_PASSWORD &&
    process.env.ANDROID_KEY_ALIAS &&
    process.env.ANDROID_KEY_PASSWORD
);
if (hasKeystore) {
  fs.writeFileSync(keystorePath, Buffer.from(process.env.ANDROID_KEYSTORE_BASE64, 'base64'));
}

let gradle = fs.readFileSync(gradlePath, 'utf8');
if (hasKeystore && !gradle.includes('signingConfigs {')) {
  const signingBlock = [
    '    signingConfigs {',
    '        release {',
    '            storeFile file("release.keystore")',
    '            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")',
    '            keyAlias System.getenv("ANDROID_KEY_ALIAS")',
    '            keyPassword System.getenv("ANDROID_KEY_PASSWORD")',
    '        }',
    '    }',
    '    buildTypes {',
  ].join('\n');
  gradle = gradle.replace(/\bbuildTypes\s*\{/, signingBlock);
}

const releaseBlock = [
  'release {',
  '            minifyEnabled true',
  '            shrinkResources true',
  '            debuggable false',
  `            signingConfig ${hasKeystore ? 'signingConfigs.release' : 'signingConfigs.debug'}`,
  "            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'",
  '        }',
].join('\n');

const releaseRegex = /\brelease\s*\{[^}]*\}/;
if (!releaseRegex.test(gradle)) {
  throw new Error('Could not locate release buildType in android/app/build.gradle');
}
gradle = gradle.replace(releaseRegex, releaseBlock);
fs.writeFileSync(gradlePath, gradle, 'utf8');

console.log(
  `Hardened Android project (R8/ProGuard enabled, backup/cleartext disabled, signing=${
    hasKeystore ? 'release-keystore' : 'debug-fallback'
  }).`
);
