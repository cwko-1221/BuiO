// The platform's own look-up tools over a make-believe school. The settings below are put
// in place before any platform file is loaded, so the live database is never opened.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

export const lab = path.resolve(import.meta.dirname, '..');
export const root = path.resolve(lab, '..');
export const work = path.join(root, 'tmp', 'agent-lab');
fs.mkdirSync(work, { recursive: true });

const require = createRequire(path.join(root, 'package.json'));
const file = path.join(work, `school-${process.pid}.json`);
Object.assign(process.env, { BUIO_JSON_DB_FILE: file, SUPABASE_DB_URL: '', DATABASE_URL: '', NODE_ENV: 'test' });
fs.writeFileSync(file, JSON.stringify(require('./tests/fixtures/school.cjs').make()));
process.on('exit', () => fs.rmSync(file, { force: true }));
if (require('./config').db.mode !== 'json') throw new Error('The trial must not use a real database');

export const TEACHER = 'T1';
const tools = require('./ai-chat-app/tools');
const data = require('./ai-chat-app/school-data');
const { createVeil } = require('./ai-chat-app/privacy');
export const { needsRecords, unsupported } = require('./ai-chat-app/grounding');

/** Everything one conversation needs: names behind codes, and the look-ups open to this teacher. */
export async function openSchool() {
  const people = await data.everybody();
  const veil = createVeil(people, [], [], true);
  const context = await tools.context(TEACHER, veil, people);
  /** Pupils who go by the same name: the AI is told who they are. */
  const twins = () => veil.shared().map(([code, keys]) => { const same = keys.map(key => people.find(person => person.key === key)).filter(Boolean); return `（系統提示：${code} 是 ${same.length} 位同名學生的共用代號：${same.map(person => `${veil.code(person)}（${person.className || '已離校'}${person.className ? ` 班 ${person.classNo ?? ''} 號` : ''}）`).join('、')}。老師指明了班別就只用該班那一位，之後改用他自己的代號。）`; }).join('\n');
  const teaches = await tools.teaches(TEACHER).catch(() => []);
  return { veil, teaches, twins, lookups: tools.list().map(item => item.function), look: (name, args) => tools.run(context, name, JSON.stringify(args ?? {})) };
}
