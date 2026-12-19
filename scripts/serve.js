// Local static preview with the same isolation headers as Pages.
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {resolve,extname} from 'node:path'

const root=resolve('dist')
const port=Number(process.env.PORT||4173)
const types={'.html':'text/html', '.js':'text/javascript', '.wgsl':'text/plain',
  '.css':'text/css', '.json':'application/json', '.wasm':'application/wasm', '.svg':'image/svg+xml'}
const headers=(await readFile(root+'/_headers','utf8')).split('\n').filter(l=>l.startsWith('  '))
export const server=createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,'http://localhost')
    const file=resolve(root,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)))
    if (!file.startsWith(root+'/') || !types[extname(file)]) throw Error()
    const data=await readFile(file)
    for (const line of headers) {
      const i=line.indexOf(':')
      res.setHeader(line.slice(0,i).trim(),line.slice(i+1).trim())
    }
    res.setHeader('Content-Type', types[extname(file)])
    res.end(data)
  } catch { res.writeHead(404); res.end() }
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port))
