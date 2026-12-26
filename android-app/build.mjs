// Membangun RaFeeds.apk: Vite mode android, lalu Gradle. Tambahkan --debug untuk APK yang bisa diinspeksi.
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { copyFileSync, existsSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { argv, env, execPath, platform } from 'node:process'

const app = import.meta.dirname
const root = resolve(app, '..')
const win = platform === 'win32'
const jdk = env.RAFEEDS_JDK || env.JAVA_HOME || 'C:/Program Files/Android/Android Studio/jbr'
const sdk = env.ANDROID_HOME || env.ANDROID_SDK_ROOT || join(env.LOCALAPPDATA || '', 'Android', 'Sdk')
const variant = argv.includes('--debug') ? 'debug' : 'release'
const key = join(app, 'rafeeds.p12')
const secret = join(app, 'signing.properties')
const options = { stdio: 'inherit', windowsHide: true, env: { ...env, JAVA_HOME: jdk, ANDROID_HOME: sdk } }

rmSync(join(root, '.tmp/android-app/web'), { recursive: true, force: true })
execFileSync(
  execPath,
  ['node_modules/vite/bin/vite.js', 'build', '--mode', 'android', '--outDir', '.tmp/android-app/web'],
  { ...options, cwd: root },
)
// Kunci pribadi. Cadangkan rafeeds.p12 dan signing.properties: tanpa keduanya APK tidak bisa diperbarui.
if (existsSync(key) !== existsSync(secret)) throw Error('rafeeds.p12 dan signing.properties harus ada berdua.')
if (!existsSync(key)) {
  const password = randomBytes(24).toString('hex')
  const args = '-genkeypair -storetype PKCS12 -alias rafeeds -keyalg RSA -keysize 2048 -validity 10950'.split(' ')
  execFileSync(
    join(jdk, 'bin', win ? 'keytool.exe' : 'keytool'),
    [...args, '-dname', 'CN=RaFeeds', '-keystore', key, '-storepass:env', 'RAFEEDS_PASS'],
    { ...options, env: { ...options.env, RAFEEDS_PASS: password } },
  )
  writeFileSync(secret, 'password=' + password + '\n')
}
const task = variant === 'debug' ? 'assembleDebug' : 'assembleRelease'
if (win) execFileSync('cmd.exe', ['/d', '/c', '.\\gradlew.bat', task, '--console=plain'], { ...options, cwd: app })
else execFileSync('sh', ['gradlew', task, '--console=plain'], { ...options, cwd: app })
const apk = join(root, variant === 'debug' ? 'RaFeeds-debug.apk' : 'RaFeeds.apk')
copyFileSync(join(app, 'app/build/outputs/apk', variant, 'app-' + variant + '.apk'), apk)
