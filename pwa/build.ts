import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin, ResolvedConfig } from 'vite'

export function buildServiceWorker(): Plugin {
  let config: ResolvedConfig
  return {
    name: 'unfinished-service-worker',
    apply: 'build',
    enforce: 'post',
    configResolved(value) { config = value },
    generateBundle(_options, bundle) {
      const template = readFileSync(resolve(config.root, 'pwa/service-worker.js'), 'utf8')
      const hash = createHash('sha256').update(template)
      const paths = new Set(['index.html'])
      hash.update(readFileSync(resolve(config.root, 'index.html')))
      for (const name of Object.keys(bundle).sort()) {
        const item = bundle[name]
        if (name.endsWith('.map')) continue
        paths.add(name)
        hash.update(name).update(item.type === 'chunk' ? item.code : item.source)
      }
      for (const file of readdirSync(config.publicDir, { withFileTypes: true }).filter(entry => entry.isFile()).sort((a, b) => a.name.localeCompare(b.name))) {
        paths.add(file.name)
        hash.update(file.name).update(readFileSync(resolve(config.publicDir, file.name)))
      }
      const version = hash.digest('hex').slice(0, 20)
      this.emitFile({
        type: 'asset', fileName: 'sw.js',
        source: template.replace("'PWA_VERSION_TOKEN'", JSON.stringify(version))
          .replace('[] /* PWA_FILES_TOKEN */', JSON.stringify([...paths])),
      })
    },
  }
}
