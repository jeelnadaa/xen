import assert from 'node:assert/strict'
import { createHash, verify } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { pathToFileURL } from 'node:url'

const decode = (base64) => Buffer.from(base64, 'base64')
function lines(text) {
  return decode(text).toString().split(/\r?\n/)
}
export function verifyPackage(publicKey, signature, version, data) {
  const pub = decode(lines(publicKey)[1])
  const [, raw, comment, global] = lines(signature)
  const signed = decode(raw)
  assert.equal(pub.length, 42)
  assert.equal(signed.length, 74)
  assert(pub.subarray(2, 10).equals(signed.subarray(2, 10)), 'Signing key does not match Xen')
  assert.equal(signed.subarray(0, 2).toString(), 'ED')
  const key = {
    format: 'der',
    type: 'spki',
    key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), pub.subarray(10)]),
  }
  const digest = createHash('blake2b512').update(data).digest()
  const sig = signed.subarray(10)
  assert(verify(null, digest, key, sig), 'Invalid package signature')
  assert(comment.startsWith('trusted comment: '))
  const metadata = comment.slice('trusted comment: '.length)
  assert(
    verify(null, Buffer.concat([sig, Buffer.from(metadata)]), key, decode(global)),
    'Invalid signed comment',
  )
  assert(metadata.split('\t').includes('version:' + version), 'Signed version mismatch')
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2] || 'release-assets'
  const {
    plugins: {
      updater: { pubkey },
    },
  } = JSON.parse(readFileSync('src-tauri/tauri.conf.json'))
  const { version, platforms } = JSON.parse(readFileSync(join(dir, 'latest.json')))
  assert.deepEqual(Object.keys(platforms).sort(), [
    'darwin-aarch64',
    'darwin-x86_64',
    'linux-x86_64',
    'windows-x86_64',
  ])
  for (const { url, signature } of Object.values(platforms)) {
    const name = basename(url)
    assert.equal(url, 'https://github.com/jeelnadaa/xen/releases/download/v' + version + '/' + name)
    verifyPackage(pubkey, signature, version, readFileSync(join(dir, name)))
    console.log('Verified', name)
  }
}
