import { writeFileSync, readFileSync } from 'node:fs'
const file = 'src-tauri/tauri.conf.json'
const metadata = JSON.parse(readFileSync(file))
if (!/^\d+\.\d+\.\d+$/.test(process.env.VERSION)) throw Error('Expected release version')
metadata.version = process.env.VERSION
writeFileSync(file, JSON.stringify(metadata, null, 2))
