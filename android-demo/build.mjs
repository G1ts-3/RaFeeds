import { execFileSync } from 'node:child_process'
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { join, posix, resolve } from 'node:path'
import { env, execPath, platform } from 'node:process'

const root = resolve(import.meta.dirname, '..')
const sdk = env.ANDROID_HOME || env.ANDROID_SDK_ROOT || join(env.LOCALAPPDATA || '', 'Android', 'Sdk')
const jdk = env.RAFEEDS_JDK || env.JAVA_HOME || 'C:/Program Files/Android/Android Studio/jbr'
const out = join(root, '.tmp/android')
const bin = join(sdk, 'build-tools/36.0.0')
const jar = join(sdk, 'platforms/android-35/android.jar')
const signer = join(bin, 'lib/apksigner.jar')
const apk = join(root, 'RaFeeds-Demo.apk')
const key = join(out, 'local-test.p12')
const runIn = (cwd, file, ...args) => execFileSync(file, args, { cwd, stdio: 'inherit', windowsHide: true })
const run = (file, ...args) => runIn(root, file, ...args)
const tool =
  (path, name) =>
  (...args) =>
    run(join(path, name + (platform === 'win32' ? '.exe' : '')), ...args)
const jtool = (name) => tool(join(jdk, 'bin'), name)
const java = jtool('java')
const aapt = tool(bin, 'aapt2')
const walk = (base, dir = 'assets') => {
  const found = []
  for (const entry of readdirSync(join(base, dir), { withFileTypes: true })) {
    const rel = posix.join(dir, entry.name)
    if (entry.isDirectory()) found.push(...walk(base, rel))
    else if (entry.name !== '_headers') found.push(rel)
  }
  return found
}

for (const dir of ['pkg', 'classes', 'dex']) rmSync(join(out, dir), { recursive: true, force: true })
for (const dir of ['res/mipmap-xxxhdpi', 'pkg/assets', 'classes', 'dex']) mkdirSync(join(out, dir), { recursive: true })
run(
  execPath,
  'node_modules/vite/bin/vite.js',
  'build',
  '--mode',
  'android-demo',
  '--outDir',
  '.tmp/android/web',
)
copyFileSync(join(root, 'public/icons/maskable-512.png'), join(out, 'res/mipmap-xxxhdpi/rafeeds.png'))
aapt('compile', '--dir', join(out, 'res'), '-o', join(out, 'res.zip'))
aapt(
  'link',
  '-o',
  join(out, 'base.apk'),
  '-I',
  jar,
  '--manifest',
  'android-demo/AndroidManifest.xml',
  join(out, 'res.zip'),
)
cpSync(join(out, 'web'), join(out, 'pkg/assets'), { recursive: true })
const files = walk(join(out, 'pkg'))
const stored = files.filter((f) => /\.(mp4|webp|png)$/i.test(f))
const deflated = files.filter((f) => !/\.(mp4|webp|png)$/i.test(f))
const jarBin = join(jdk, 'bin', 'jar' + (platform === 'win32' ? '.exe' : ''))
if (deflated.length) runIn(join(out, 'pkg'), jarBin, 'uf', join(out, 'base.apk'), ...deflated)
if (stored.length) runIn(join(out, 'pkg'), jarBin, 'u0f', join(out, 'base.apk'), ...stored)
jtool('javac')(
  '-encoding',
  'UTF-8',
  '-source',
  '8',
  '-target',
  '8',
  '-bootclasspath',
  jar,
  '-d',
  join(out, 'classes'),
  'android-demo/MainActivity.java',
)
jtool('jar')('cf', join(out, 'classes.jar'), '-C', join(out, 'classes'), '.')
java(
  '-cp',
  join(bin, 'lib/d8.jar'),
  'com.android.tools.r8.D8',
  '--min-api',
  '26',
  '--lib',
  jar,
  '--output',
  join(out, 'dex'),
  join(out, 'classes.jar'),
)
jtool('jar')('uf', join(out, 'base.apk'), '-C', join(out, 'dex'), 'classes.dex')
tool(bin, 'zipalign')('-f', '4', join(out, 'base.apk'), join(out, 'aligned.apk'))
// Local development signature, never publish this key or use it for a release.
if (!existsSync(key))
  jtool('keytool')(
    '-genkeypair',
    '-keystore',
    key,
    '-storetype',
    'PKCS12',
    '-alias',
    'rafeeds-test',
    '-storepass',
    'android',
    '-keypass',
    'android',
    '-keyalg',
    'RSA',
    '-keysize',
    '2048',
    '-validity',
    '3650',
    '-dname',
    'CN=RaFeeds Local Demo',
  )
java(
  '-jar',
  signer,
  'sign',
  '--ks',
  key,
  '--ks-pass',
  'pass:android',
  '--ks-key-alias',
  'rafeeds-test',
  '--out',
  apk,
  join(out, 'aligned.apk'),
)
java('-jar', signer, 'verify', '--verbose', apk)
aapt('dump', 'permissions', apk)
