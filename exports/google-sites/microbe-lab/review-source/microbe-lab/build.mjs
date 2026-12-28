// Rebuildable, readable, self-contained competition artifact. No runtime CDN.
import { build } from 'vite';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
const source=path.dirname(fileURLToPath(import.meta.url));
const image=`data:image/webp;base64,${(await readFile(path.join(source,'assets/dough-comparison.webp'))).toString('base64')}`;
const result=await build({configFile:false,root:source,publicDir:false,logLevel:'warn',plugins:[{name:'inline-microbe-observation',enforce:'pre',async load(id){if(id.replaceAll('\\','/').endsWith('/app.js'))return(await readFile(path.join(source,'app.js'),'utf8')).replace("new URL('./assets/dough-comparison.webp', import.meta.url).href",JSON.stringify(image));}}],build:{write:false,target:'es2020',minify:false,sourcemap:false,lib:{entry:path.join(source,'app.js'),name:'MicrobeLab',formats:['iife']},rolldownOptions:{output:{codeSplitting:false}}}});
const chunks=(Array.isArray(result)?result:[result]).flatMap(r=>r.output);assert.equal(chunks.length,1);assert.equal(chunks[0].type,'chunk');assert.deepEqual(chunks[0].imports,[]);
const css=(await Promise.all(['style.css','microbe.css','tools.css'].map(f=>readFile(path.join(source,f),'utf8')))).join('\n');
let html=await readFile(path.join(source,'index.html'),'utf8');html=html.replace('</head>',`<style>\n${css}\n</style>\n</head>`).replace('<script type="module" src="./app.js"></script>',`<script>\n${chunks[0].code.replace(/<\/script/gi,'<\\/script')}\n</script>`);
assert.ok(!/<script[^>]+src=|<link[^>]+href=|<img[^>]+src=["']https?:/i.test(html));assert.ok(html.includes('data:image/webp;base64,'));
const output=process.argv[2]?path.resolve(process.argv[2]):path.join(source,'dist');await mkdir(output,{recursive:true});
await Promise.all(['microbe-lab.html','microbe-lab-embed.txt'].map(f=>writeFile(path.join(output,f),html)));
const report={title:'看不見的麵包師｜微生物研究所',characters:html.length,utf8Bytes:Buffer.byteLength(html),sha256:createHash('sha256').update(html).digest('hex'),externalRuntimeFiles:0,minified:false,languages:['zh-Hant','en'],googleSitesPasteVerified:false,buildTime:new Date().toISOString()};
await writeFile(path.join(output,'build-report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
