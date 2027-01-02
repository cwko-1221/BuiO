// Plays 墨彩大作戰 without a screen: used by the rule tests and to weigh the numbers.
// node arcade-app/test/ink-bot.mjs [map] [pupils] [minutes] [teams]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); export const { Battle } = require('../server/games/ink.js'), R = require('../server/games/ink-rules.js');
/** Everyone steers alike; habits say how often each one is right, how long an answer takes, and who taps without reading. */
export function play({ map = 'studio', size = 'l', teams = 2, minutes = 10, habits = Array(8).fill({ right: .6, seconds: 10 }), weapon = null, watch = null }) {
  const battle = new Battle({ map, teams, size }); battle.begin(minutes * 60); const heroes = [...battle.heroes.values()].sort((a, b) => a.id - b.id);
  while (heroes.length < habits.length) heroes.push(battle.hero('x' + heroes.length, ['x', 'x'], heroes.length % teams + 1, true));
  const byTeam = Array.from({ length: teams }, (_, t) => heroes.filter(h => h.team === t + 1)), order = habits.map((_, i) => byTeam[i % teams][Math.floor(i / teams)]); order.forEach((h, i) => { h.habit = habits[i]; h.weapon = weapon?.[i] || Object.keys(R.WEAPONS)[(Math.floor(i / teams)) % 4]; });
  const boss = [], seen = {}; let kbytes = 0, frames = 0, from = 0;
  for (let i = 0; i < minutes * 480; i++) { const was = battle.boss; battle.step(.125); if (!was && battle.boss) from = battle.t; if (was && !battle.boss) { const over = battle.out.find(([e]) => e === 'ink:bossOver')[1]; boss.push({ seconds: Math.round(battle.t - from), team: over.team, moves: was.n }); } kbytes += battle.frame().length / 1024; frames++; for (const [event, data] of battle.out.splice(0)) seen[event === 'ink:event' ? data.kind : event] = (seen[event === 'ink:event' ? data.kind : event] || 0) + 1; watch?.(battle); }
  return { share: Array.from({ length: teams }, (_, t) => +battle.share(t + 1).toFixed(3)), boss, seen, frame: +(kbytes / frames * 1024).toFixed(0), heroes: order.map((h, i) => ({ habit: habits[i], weapon: h.weapon, score: Math.round(h.score), painted: h.painted, outs: h.outs, downs: h.downs, rights: h.rights, playing: +(1 - (h.mind?.asked || 0) / (minutes * 60)).toFixed(2) })) };
}
if (process.argv[1]?.endsWith('ink-bot.mjs')) { const [map = 'studio', n = 8, minutes = 10, teams = 2, size] = process.argv.slice(2); const from = Date.now(), out = play({ map, size: size || R.sizeFor(+n), minutes: +minutes, teams: +teams, habits: Array(+n).fill({ right: .6, seconds: 10 }) }); console.table(out.heroes.map(({ habit, ...h }) => h)); console.log(out.share, out.boss, out.seen, out.frame + ' bytes a frame', Date.now() - from + ' ms'); }
