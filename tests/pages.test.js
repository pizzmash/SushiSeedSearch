import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ensureProject} from '../scripts/pages.js'

const account='a'.repeat(32)
const project={name:'sushiseedsearch',production_branch:'main',subdomain:'example.pages.dev'}
const response=result=>Response.json({success:true,result})

test('Pages bootstrap creates exactly one main project on 404 and reuses it',async()=>{
  const calls=[]
  const fake=async(url,options)=>{
    calls.push(options.method??'GET')
    if (calls.length===1) return new Response(null,{status:404})
    if (calls.length===2) {
      assert.ok(url.endsWith('/pages/projects'))
      assert.deepEqual(JSON.parse(options.body),{name:project.name,production_branch:'main'})
    }
    return response(project)
  }
  await ensureProject(account,'fake',fake)
  await ensureProject(account,'fake',fake)
  assert.deepEqual(calls,['GET','POST','GET'])
})
test('Pages deployment stops on permission errors, connected Git projects and wrong branches',async()=>{
  for (const result of [new Response(null,{status:403}),response({...project,source:{type:'github'}}),
    response({...project,production_branch:'release'})]) {
    let requests=0
    await assert.rejects(ensureProject(account,'fake',async()=>{requests++;return result}))
    assert.equal(requests,1)
  }
})
