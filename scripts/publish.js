import {rename, rm, stat} from 'node:fs/promises'
import {resolve} from 'node:path'

const build = process.argv[2]
if (!/^\.tools\/build-\w+$/.test(build)) throw Error('Expected the staging directory')
for (const name of ['index.html','engine.wasm','scan.wasm']) await stat(resolve(build,name))
await rm('dist', {force:true, recursive:true})
await rename(build, 'dist')
console.log('Static site ready in dist/')
