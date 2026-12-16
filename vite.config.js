import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { readFileSync } from 'node:fs'
const packages = [
  'react',
  'react-dom',
  'scheduler',
  'lucide-react',
  '@fontsource-variable/dm-sans',
  '@fontsource-variable/manrope',
]
const licenses = packages
  .map((p) => p + '\n' + readFileSync('node_modules/' + p + '/LICENSE', 'utf8'))
  .join('\n\n')
export default defineConfig(({ mode }) => ({
  server: { watch: { ignored: ['**/test-output/**', '**/src-tauri/target/**'] } },
  plugins: [
    mode !== 'desktop' && viteSingleFile(),
    {
      name: 'bundle-licenses',
      transformIndexHtml(html) {
        return html.replace(
          '</body>',
          () => '<script type="text/plain" id="third-party-licenses">' + licenses + '</script></body>',
        )
      },
    },
  ],
  esbuild: { jsx: 'automatic' },
}))
