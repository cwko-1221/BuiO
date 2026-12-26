import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const out='exports/google-sites/microbe-lab/verification';await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'msedge',headless:true}),page=await browser.newPage({viewport:{width:1440,height:960}}),events=[];
page.on('pageerror',e=>events.push(e.message));await page.addInitScript(()=>window.__MICROBE_LAB_QA__=true);await page.goto('http://127.0.0.1:8789/');await page.locator('[data-action="wonder"]').click();await page.locator('[data-action="hypothesis"]').click();await page.locator('[data-prediction="0"]').click();await page.locator('[data-action="begin"]').click();
const state=()=>page.evaluate(()=>window.__microbeLabTest.state());
async function drag(p,q){await page.mouse.move(p.x,p.y);await page.mouse.down();await page.mouse.move(q.x,q.y,{steps:30});await page.mouse.up();}
const p=await page.evaluate(()=>window.__microbeLabTest.toolPoint('spoon')),q=await page.evaluate(()=>window.__microbeLabTest.sourcePoint('flour'));
events.push({stage:'scoop-points',p,q});await drag(p,q);await page.waitForTimeout(1000);events.push({stage:'scooped',state:await state()});await page.screenshot({path:out+'/debug-loaded-spoon.png'});
const a=await page.evaluate(()=>window.__microbeLabTest.toolPoint('spoon')),b=await page.evaluate(()=>window.__microbeLabTest.screenPoint('A'));events.push({stage:'pour-points',a,b});
await page.mouse.move(a.x,a.y);await page.mouse.down();events.push({stage:'down-pour',state:await state()});await page.mouse.move(b.x,b.y,{steps:30});events.push({stage:'move-pour',state:await state()});await page.mouse.up();await page.waitForTimeout(1600);events.push({stage:'poured',state:await state()});await page.screenshot({path:out+'/debug-pour-spoon.png'});
await writeFile(out+'/debug-tools.json',JSON.stringify(events,null,2));console.log(JSON.stringify(events.map(e=>({stage:e.stage,tools:e.state?.tools,p:e.p,a:e.a,q:e.q,b:e.b,samples:e.state?.samples.map(s=>({id:s.id,ingredients:s.ingredients}))})),null,2));await browser.close();
