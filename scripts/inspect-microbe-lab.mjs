import { chromium } from 'playwright';
import { mkdir,writeFile } from 'node:fs/promises';
const dir='exports/google-sites/microbe-lab/verification';await mkdir(dir,{recursive:true});
const browser=await chromium.launch({channel:'msedge',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>window.__MICROBE_LAB_QA__=true);await page.goto('http://127.0.0.1:8789');await page.waitForSelector('.observation-figure img');await page.screenshot({path:dir+'/01-observation-desktop.png'});
await page.locator('[data-action="wonder"]').click();await page.locator('[data-action="hypothesis"]').click();await page.waitForSelector('[data-prediction]');await page.locator('[data-prediction="0"]').click();await page.locator('[data-action="begin"]').click();await page.waitForTimeout(600);await page.screenshot({path:dir+'/02-lab-desktop.png'});
await writeFile(dir+'/initial-inspection.json',JSON.stringify({errors,state:await page.evaluate(()=>window.__microbeLabTest.state())},null,2));
await browser.close();console.log(JSON.stringify({errors}));
