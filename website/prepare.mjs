// Only the self-contained browser preview is copied from the desktop project.
import { mkdirSync, copyFileSync } from 'node:fs'
const preview = new URL('./public/demo/', import.meta.url)
mkdirSync(preview, { recursive: true })
copyFileSync(new URL('../Xen.html', import.meta.url), new URL('index.html', preview))
