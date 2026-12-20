// Run against a disposable test store only.
import {chromium,expect} from '@playwright/test'
import {readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
const [url,folder,fixture]=process.argv.slice(2)
if(url!=='http://127.0.0.1:8766') throw Error('Use the isolated QA server.')
const tag='isolated'
const pair=JSON.parse(await readFile(fixture,'utf8'))
const browser=await chromium.launch({channel:process.env.ROSHAN_BROWSER || 'msedge',headless:true})
const proof=[]
try {
 for(const width of [1366,390]){
  const context=await browser.newContext({viewport:{width,height:width===390?844:880},hasTouch:width===390,isMobile:width===390,reducedMotion:'reduce',colorScheme:width===390?'dark':'light',acceptDownloads:true})
  const p=await context.newPage()
  p.setDefaultTimeout(45000)
  const errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
  const b=name=>p.getByRole('button',{name,exact:true})
  const area=p.getByTestId('verified-pair')
  const layout=async()=>expect(await p.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  const shot=async slug=>p.screenshot({path:join(folder,tag+'-'+width+'-'+slug+'.png'),animations:'disabled'})
  const original=async ()=>{
    await b('Original replies').click()
    const data=area.getByTestId('original-answer')
    await expect(data).toHaveCount(2)
    expect(await data.allTextContents()).toEqual([pair.chatgpt,pair.gemini])
    await layout()
  }
  const download=async ()=>{
    const [dl]=await Promise.all([p.waitForEvent('download'),b('Download report').click()])
    const file=await readFile(await dl.path(),'utf8')
    expect(file.includes('<script')).toBe(false)
    const quoted=await p.evaluate(html=>[...new DOMParser().parseFromString(html,'text/html').querySelectorAll('pre')].map(x=>x.textContent),file)
    expect(quoted).toEqual([pair.prompt,pair.chatgpt,pair.gemini])
    expect(file).toContain('−4.93%')
    expect(file).toContain('Not measured')
    return Buffer.byteLength(file)
  }
  await p.goto(url+'/#benchmark',{waitUntil:'domcontentloaded'})
  await area.waitFor()
  await expect(area.getByText('4 / 4 correct',{exact:true})).toHaveCount(2)
  await expect(area.getByText('Instruction following',{exact:true})).toHaveCount(2)
  await layout()
  await shot('review')
  await b('Reply length').click()
  await expect(area).toContainText('2,828 characters')
  await expect(area).toContainText('690 characters')
  await area.getByText('Original prompt and scoring method').click()
  expect(await area.locator('details .pre').textContent()).toBe(pair.prompt)
  await area.getByText('Original prompt and scoring method').click()
  await b('Check the maths').click()
  await expect(area).toContainText('8,119')
  for(let i=0;i<4;i++){
    await area.getByLabel('Compare the evidence').selectOption(String(i))
    const quotes=await area.locator('.models').last().locator('.pre').allTextContents()
    expect(quotes.length).toBe(2)
    expect(pair.chatgpt.includes(quotes[0])&&pair.gemini.includes(quotes[1])).toBe(true)
  }
  await layout()
  await area.getByText('Four checks against inventory.csv').scrollIntoViewIfNeeded()
  await shot('math')
  await original()
  const bytes=await download()
  await b('Manual testing').click()
  await b('Copy prompt').waitFor()
  const replies=p.getByLabel('Actual answer')
  if(width===1366){
    await b('New test').click()
    const modal=p.getByRole('dialog')
    await modal.getByLabel('Test name').fill('Q01 manual verification')
    await modal.locator('textarea').fill('ChatGPT\nGoogle Gemini')
    await b('Save test').click()
    await modal.waitFor({state:'hidden'})
    await expect(replies).toHaveCount(2)
    await p.getByLabel('Topic').selectOption('Operations')
    await p.getByLabel('Question · 20 available').selectOption('1')
    await p.getByText('Reference answer · four accuracy points').click()
    await expect(p.getByText('The count matches the expected balance.',{exact:false})).toBeVisible()
    await p.getByText('How scores work',{exact:true}).click()
    const saved=p.getByText('Saved draft',{exact:true})
    for(const [i,v] of [pair.chatgpt,pair.gemini].entries()){
      await replies.nth(i).fill(v)
      await b('Save answer').nth(i).click()
      await expect(saved).toHaveCount(i+1,{timeout:20000})
    }
    await expect(p.getByText(/Timed scores unavailable/)).toBeVisible()
    expect(await download()).toBe(bytes)
    await p.reload({waitUntil:'domcontentloaded'})
    await b('Manual testing').click()
    await expect(replies).toHaveCount(2)
    expect(await replies.evaluateAll(xs=>xs.map(x=>x.value))).toEqual([pair.chatgpt,pair.gemini])
    await b('Remove').last().click()
    await b('Confirm removal').click()
    await expect(saved).toHaveCount(1,{timeout:20000})
    await b('Verified comparison').click()
    await original()
  } else {
    // A second browser on this PC sees the same single-user test database.
    await expect(replies).toHaveCount(2)
    expect(await replies.evaluateAll(xs=>xs.map(x=>x.value))).toEqual([pair.chatgpt,''])
  }
  await layout()
  expect(errors).toEqual([])
  proof.push({tag,width,bytes,originals:true,matched:[4,4],notes:6,errors,manual:width===1366?'create, save both, export, reload, remove one, originals intact':'manual view'})
  console.log('PASS',proof.at(-1))
  await context.close()
 }
 await writeFile(join(folder,tag+'.json'),JSON.stringify(proof,null,2))
}finally{await browser.close()}
