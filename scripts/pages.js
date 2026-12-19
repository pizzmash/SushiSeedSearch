import {pathToFileURL} from 'node:url'

// Only called by a main build, after the tested artifact has been downloaded.
// Fail closed on authorization issues. Do not change any existing Git project.
export async function ensureProject(account,token,request=fetch) {
  if (!/^[a-f0-9]{32}$/i.test(account??'') || !token) throw Error('Check Cloudflare Actions secrets.')
  const collection='https://api.cloudflare.com/client/v4/accounts/'+account+'/pages/projects'
  const name='sushiseedsearch'
  const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'}
  let response=await request(collection+'/'+name,{headers})
  if (response.status===404) {
    response=await request(collection,{headers,method:'POST',
      body:JSON.stringify({name,production_branch:'main'})})
  }
  if (!response.ok) throw Error('Cloudflare Pages returned HTTP '+response.status+'. Check the account and Pages permissions.')
  const {result,success}=await response.json()
  if (!success || result?.name!==name || result.production_branch!=='main' ||
      (result.source?.type && result.source.type!=='direct_upload'))
    throw Error('Expected a Direct Upload project for main. Check the Pages configuration.')
  console.log('Pages project ready: '+result.subdomain)
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
  await ensureProject(process.env.CLOUDFLARE_ACCOUNT_ID,process.env.CLOUDFLARE_API_TOKEN)
