import assert from 'node:assert/strict'

// Hosted runners have no discrete graphics card. Exercise the production
// shader on SwiftShader over bounded ranges, including the last u32.
export async function checkCompute(browser,url) {
  const page=await browser.newPage()
  await page.goto(url)
  await page.waitForSelector('.ingredient')
  const passed=await page.evaluate(async()=>{
    const {openGPU}=await import('/core/gpu.js')
    const {identify}=await import('/core/opening.js')
    const {first}=await import('/core/rng.js')
    const gpu=await openGPU({allowSoftware:true})
    let count=0
    try {
      const repeat=Array.from({length:120},(_,i)=>i).find(i=>first(i).scene>203)
      for (const n of [0,repeat,1976728501,3255355521,4294967295]) {
        const start=Math.max(0,Math.min(2**32-1024,n-399))
        const input=first(n).plates.join('')
        const found=await gpu.check(input,start,1024)
        const cpu=await identify(input,{device:'cpu',start,stop:start+1024})
        if (found.length!==1||found[0]!==cpu.seeds[0]||found[0]!== (n|0))
          throw Error('Scanner disagreement for seed '+n)
        count++
      }
    } finally { gpu.close() }
    return {count,isolated:crossOriginIsolated}
  })
  assert.deepEqual(passed,{count:5,isolated:true})
  for (const f of '061301513525') await page.locator('[data-act=fish][data-val="'+f+'"]').click()
  await page.locator('[data-act=submit]').click()
  await page.locator('[data-act=cancel-scan]').click()
  await page.waitForSelector('.notice.error')
  assert.equal(await page.locator('.cell:not(.empty)').count(),12)
  await page.close()
  console.log('Verified GPU shader, CPU worker, origin isolation and cancellation.')
}
