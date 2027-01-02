import {chromium} from 'playwright';
import sharp from 'sharp';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const dir='artifacts/pokemon-rpg-art-overhaul/meowth-frame-analysis';
const browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:960,height:800}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto('http://127.0.0.1:3189/pokemon-video/meowth-nano-kling-v3/?crop=2',{waitUntil:'networkidle'});
 await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2);assert.equal(await page.locator('canvas').count(),4);
 const samples=[];
 for(let frame=0;frame<96;frame+=4){await page.evaluate(async frame=>{const v=document.querySelector('video');v.pause();await new Promise(resolve=>{v.onseeked=resolve;v.currentTime=(frame+.05)/24;});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));},frame);
  const uri=await page.locator('canvas').nth(1).evaluate(c=>c.toDataURL('image/png'));const uri2=await page.locator('canvas').nth(2).evaluate(c=>c.toDataURL('image/png'));
  samples.push({input:Buffer.from(uri.split(',')[1],'base64'),left:(samples.length%8)*128,top:Math.floor(samples.length/8)*128});
  samples.push({input:Buffer.from(uri2.split(',')[1],'base64'),left:(samples.length%8)*128,top:Math.floor(samples.length/8)*128});
 }
 const compos=[];for(const item of samples){compos.push({...item,input:await sharp(item.input).resize(128,128).png().toBuffer()});}
 await sharp({create:{width:1024,height:Math.ceil(compos.length/8)*128,channels:4,background:'#17272d'}}).composite(compos).png().toFile(dir+'/review-all-samples.png');
 await page.locator('#next').click();await page.setViewportSize({width:390,height:844});await page.waitForTimeout(100);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.deepEqual(errors,[]);console.log(JSON.stringify({sampledFrames:24,views:4,desktopAndMobile:true,errors,contactSheet:dir+'/review-all-samples.png'}));
}finally{await browser.close()}
