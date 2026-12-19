// Additional mobile coverage. Exercise browser engines with different fonts,
// controls and Worker implementations on the same production files.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {firefox,webkit} from '@playwright/test'

async function check(engine,url) {
  const browser=await engine.launch()
  try {
    const page=await browser.newPage({locale:'ja-JP',hasTouch:true,viewport:{width:375,height:812}})
    page.setDefaultTimeout(15000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    const tap=(action,value)=>page.locator('[data-act="'+action+'"]'+
      (value===undefined?'':'[data-val="'+value+'"]')+':visible').first().tap()
    await page.goto(url)
    await page.waitForSelector('.ingredient')
    const result=await page.evaluate(async()=>{
      const {identify}=await import('/core/opening.js')
      const n=1976728501
      return identify('061301513525',{device:'cpu',start:n-1024,stop:n+1024})
    })
    assert.deepEqual(result.seeds,[1976728501])
    await tap('sample-order')
    await tap('submit')
    await tap('match-retry','116 152 655 346')
    await page.locator('#content [data-act=nav][data-val=planner].primary').tap()
    await tap('strategy','visible')
    await page.locator('#field-retries').fill('1')
    await page.locator('#field-plates').fill('2')
    await tap('search')
    await page.waitForSelector('.visible-summary')
    assert.match(await page.locator('.opening').innerText(),/14\s*\/\s*14/)
    await tap('preset',2)
    assert.equal(await page.locator('#field-retries').inputValue(),'500')
    // Include the point where the sidebar first appears with the longer
    // re-search label and both counters set to the highest supported values.
    for(const width of [320,375,390,631,760,761,900,901,940,1024,1101,1280]) {
      await page.setViewportSize({width,height:812})
      const overflow=await page.evaluate(()=>Array.from(document.querySelectorAll(
        '#main,.limits,.limit,.counter,.counter input,.limits button'
      )).filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2)
        .map(el=>[el.id||el.className,el.clientWidth,el.scrollWidth]))
      assert.deepEqual(overflow,[],engine.name()+' at '+width+'px: '+JSON.stringify(overflow))
    }
    await page.setViewportSize({width:375,height:812})
    await tap('decrement','retries')
    assert.equal(await page.locator('#field-retries').inputValue(),'499')
    await tap('increment','retries')
    assert.equal(await page.locator('#field-retries').inputValue(),'500')
    await tap('strategy','plan')
    await page.locator('#field-retries').fill('1')
    await page.locator('#field-plates').fill('2')
    await tap('search')
    await page.waitForSelector('.recommendation')
    assert.match(await page.locator('.recommendation').innerText(),/8,580/)
    await tap('preview-plan')
    await page.waitForSelector('.study-tabs')
    await tap('phase','study')
    await tap('completion')
    assert.match(await page.locator('.move').innerText(),/皿2にウニ/)
    assert.deepEqual(errors,[])
    console.log('Verified CPU scan, touch, layout, visible and Foresight searches on '+engine.name()+'.')
  } finally {
    await browser.close()
  }
}

process.env.PORT='0'
const {server}=await import('../scripts/serve.js')
try {
  await once(server,'listening')
  for(const engine of [firefox,webkit]) await check(engine,'http://127.0.0.1:'+server.address().port+'/')
} finally {
  server.close()
}
