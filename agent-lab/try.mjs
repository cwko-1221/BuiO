// One request from the command line with the real AI:  node try.mjs [--qwen] "P3 成績 PPT"
import fs from 'node:fs';
import path from 'node:path';
import { work } from './lib/school.mjs';
import { ready } from './lib/account.mjs';
import { openAgent, MODELS } from './lib/agent.mjs';
if (!ready) throw new Error('.env has no CLOUDFLARE_ACCOUNT_ID2 / CLOUDFLARE_AI_TOKEN2');
const args = process.argv.slice(2), qwen = args.includes('--qwen'), out = args.find(item => item.startsWith('--out='))?.slice(6) || 'out', questions = args.filter(item => !item.startsWith('--'));
const began = Date.now(), hosts = {}, real = globalThis.fetch;
globalThis.fetch = (input, init) => { const host = new URL(typeof input === 'string' ? input : input.url || input).host; hosts[host] = (hosts[host] || 0) + 1; return real(input, init); };
const agent = await openAgent({ memory: { all: () => [], add() {} }, model: args.find(item => item.startsWith('--model='))?.slice(8) || MODELS[qwen ? 2 : 0].id, seconds: Number(args.find(item => item.startsWith('--seconds='))?.slice(10)) || 75, trace: line => console.log(`${((Date.now() - began) / 1000).toFixed(1).padStart(6)} ${line}`) });
const dir = path.join(work, out); fs.mkdirSync(dir, { recursive: true });
for (const question of questions) {
  const from = Date.now();
  await agent.ask(question);
  const { text, steps, files, neurons, state, warning } = agent.state.messages.at(-1);
  console.log(`\n## ${question}\n${state}, ${Math.round((Date.now() - from) / 1000)} s, ${neurons} neurons${warning ? `\nWARNING ${warning}` : ''}\nsteps: ${steps.map(step => step.label + (step.who ? `(${step.who})` : '')).join(' > ')}\nplan: ${agent.state.plan.map(item => (item.done ? '✓' : '·') + item.text).join(' ')}\n\n${text}`);
  for (const id of files) { const file = agent.file(id); fs.writeFileSync(path.join(dir, file.name), file.data); console.log(`FILE ${file.name} v${file.version} ${file.count} problems=${JSON.stringify(file.problems)}`); }
}
fs.writeFileSync(path.join(dir, 'transcript.json'), JSON.stringify(agent.session.messages, null, 1));
console.log('\nhosts', hosts, 'memory MB', Math.round(process.memoryUsage().rss / 1048576));
await agent.close(); process.exit(0);
