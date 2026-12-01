import { cpSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const root = process.cwd()
const dist = resolve(root, 'dist')

// Existing sub-applications and downloads keep their original public URLs.
const legacyPaths = [
  '404.html',
  'CNAME',
  'assets',
  'cuber',
  'dice',
  'kcb',
  'group-rules.html',
  'lanzous.js',
  'lanzousmima.html',
  'mima.html',
  'mla.apk',
  'psw.js',
  'repo.sh',
  'sss.js',
  'swh_data.json',
  'sxlxc.pdf',
  'v.html',
  'wanai.mp3',
  'wireguard.txt',
  'x.html',
  'x1.html',
]

for (const path of legacyPaths) {
  const source = resolve(root, path)
  if (existsSync(source)) cpSync(source, resolve(dist, path), { recursive: true })
}

console.log(`Preserved ${legacyPaths.length} legacy paths in dist/.`)
