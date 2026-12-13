import esbuild from 'esbuild'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..')
const tmpFile = path.join(os.tmpdir(), `kasa-acik-tests-${Date.now()}.mjs`)

const entry = `
import { runGameTests } from './src/game.test.ts'
import { runStorageTests } from './src/storage.test.ts'
import { runTrainingTests } from './src/training.test.ts'
import { runResourceTests } from './src/resources.test.ts'

runGameTests()
console.log('✓ game.test.ts passed')
await runStorageTests()
console.log('✓ storage.test.ts passed')
runTrainingTests()
console.log('✓ training.test.ts passed')
runResourceTests()
console.log('✓ resources.test.ts passed')
`

await esbuild.build({
  stdin: {
    contents: entry,
    resolveDir: root,
    loader: 'ts',
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: tmpFile,
})

try {
  await import(pathToFileURL(tmpFile).href)
  console.log('All tests passed!')
} finally {
  fs.rmSync(tmpFile, { force: true })
}
