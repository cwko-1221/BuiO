'use strict';

// Several small arenas inside one classroom, each with teams. Pupils pick a seat while they wait, and all arenas start together.
// A game asks for this with `fields(settings)` in its rules: { most, teams, shown, places, fixed }.
// With `seats` ({ teams: pupils in each }) instead of `most`, the teacher may change the number of arenas and teams while waiting. `auto` opens
// arenas as the class needs them; otherwise the number stays and the teams grow until everybody fits.
const { fail } = require('./questions');
const LIMIT = 8;

const seated = (room, id) => [...room.players.values()].filter(player => player.field === id && (player.connected || room.phase !== 'lobby'));
const side = (room, id, team) => seated(room, id).filter(player => player.team === team);
const placeFor = ({ places, fixed }, n) => fixed || places[n % places.length];

function open(rules, settings) {
  const plan = rules.fields?.(settings); if (!plan) return null;
  const each = plan.seats ? plan.seats[plan.teams] : plan.most / (plan.teams || 1);
  return { teams: 1, ...plan, each, most: each * (plan.teams || 1), list: Array.from({ length: plan.shown }, (_, n) => ({ id: n + 1, place: placeFor(plan, n) })) };
}
function add(room, place) {
  const { fields } = room; if (fields.list.length >= LIMIT) fail(409, '不能再加場了。');
  const field = { id: fields.list.length + 1, place: fields.fixed || (fields.places.includes(place) ? place : placeFor(fields, fields.list.length)) }; fields.list.push(field); return field;
}
/** How many seats a team has now. */
function fit(room) {
  const { fields } = room; if (!fields.seats) return; const people = [...room.players.values()].filter(player => player.connected || room.phase !== 'lobby').length;
  const largest = Math.max(0, ...fields.list.flatMap(field => teamsOf(room).map(team => side(room, field.id, team).length)));
  fields.each = Math.max(fields.seats[fields.teams], largest, fields.auto ? 0 : Math.ceil(people / fields.list.length / fields.teams)); fields.most = fields.each * fields.teams;
}
const running = room => room.fields.seats && room.phase !== 'lobby';       // such arenas are built at the start: nobody can enter an empty one later
const teamsOf = room => Array.from({ length: room.fields.teams }, (_, team) => team);
const smaller = (room, id) => teamsOf(room).reduce((best, team) => (side(room, id, team).length < side(room, id, best).length ? team : best), 0);
let order = 0;
function sit(room, player, field, team) { Object.assign(player, { field: null, team: null }); Object.assign(player, { team: team ?? smaller(room, field.id), field: field.id, place: field.place, satAt: ++order }); }
function join(room, player, id, team) {
  fit(room);
  const field = room.fields.list.find(item => item.id === Number(id)); if (!field) fail(404, '找不到這個場。');
  team = teamsOf(room).includes(team) ? team : null; if (player.field === field.id && (team === null || team === player.team)) return field;
  const others = seated(room, field.id).filter(p => p !== player); if (running(room) && !others.length) fail(409, '這個場沒有開始，請選另一個。'); if (others.length >= room.fields.most) fail(409, '這個場已經滿了，請選另一個。', { code: 'FULL' });
  if (team !== null && others.filter(p => p.team === team).length >= room.fields.each) fail(409, '這一隊已經滿了，請選另一隊。', { code: 'FULL' });
  sit(room, player, field, team); return field;
}
/** Seats everyone who has not picked: in the arenas already in use while there is room, evenly, and opens more only when needed. */
function seatAll(room, players) {
  const { fields } = room, waiting = players.filter(player => !player.field); if (!waiting.length) return false; fit(room);
  const size = field => seated(room, field.id).length, used = fields.list.filter(field => size(field) || (fields.seats && !fields.auto && !running(room))), spare = fields.list.filter(field => !size(field));
  while (!(running(room) && used.length) && used.reduce((sum, field) => sum + fields.most - size(field), 0) < waiting.length) used.push(spare.shift() || add(room));
  for (const player of waiting) sit(room, player, used.reduce((best, field) => (size(field) < size(best) ? field : best)));
  return true;
}
/** Teams never start more than one pupil apart: whoever sat down last changes side. */
function level(room) {
  if (room.fields.teams < 2) return;
  for (const { id } of room.fields.list) for (;;) {
    const sides = teamsOf(room).map(team => side(room, id, team)).sort((a, b) => b.length - a.length), big = sides[0], small = sides[sides.length - 1]; if (big.length - small.length < 2) break;
    big.sort((a, b) => b.satAt - a.satAt)[0].team = teamsOf(room).find(team => side(room, id, team).length === small.length);
  }
}
/** The teacher sets the number of arenas and teams while everybody waits. Pupils keep their seat where it still exists. */
function arrange(room, { arenas, teams }) {
  const { fields } = room; if (!fields?.seats) fail(409, '這個遊戲不能更改場數。');
  if (fields.seats[teams] && Number(teams) !== fields.teams) {
    fields.teams = Number(teams); for (const { id } of fields.list) for (const player of seated(room, id)) if (player.team >= fields.teams) player.team = smaller(room, id); level(room);
  }
  if (Number.isInteger(arenas) && arenas >= 1 && arenas <= LIMIT) {
    fields.auto = false; while (fields.list.length < arenas) add(room); for (const { id } of fields.list.splice(arenas)) for (const player of room.players.values()) if (player.field === id) Object.assign(player, { field: null, team: null, place: null });
  }
}
/** Someone back in the waiting room whose seat was taken meanwhile picks again. */
function back(room, player) { if (room.phase !== 'lobby' || !player.field) return; fit(room); const others = seated(room, player.field).filter(p => p !== player); if (others.length >= room.fields.most || others.filter(p => p.team === player.team).length >= room.fields.each) Object.assign(player, { field: null, team: null, place: null }); }
const view = room => { if (!room.fields) return room.fields; fit(room); return { free: !!room.fields.seats, auto: !!room.fields.auto, seats: room.fields.seats, most: room.fields.most, each: room.fields.each, teams: room.fields.teams, places: room.fields.places, fixed: room.fields.fixed, more: room.fields.list.length < LIMIT && (!room.fields.seats || !!room.fields.auto), list: room.fields.list.filter(field => !running(room) || seated(room, field.id).length).map(field => ({ ...field, players: seated(room, field.id).map(player => ({ key: player.key, name: player.name, team: player.team })) })) }; };
/** Points of each team in an arena. A team that is short of pupils is made up for it, so three can still beat four. */
function points(room, id) { const sides = teamsOf(room).map(team => side(room, id, team)), most = Math.max(...sides.map(list => list.length)); return sides.map(list => (list.length ? Math.round(list.reduce((sum, player) => sum + player.score, 0) * most / list.length) : 0)); }
const scores = room => Object.fromEntries(room.fields.list.filter(field => seated(room, field.id).length).map(field => [field.id, points(room, field.id)]));
module.exports = { LIMIT, open, add, join, seatAll, arrange, level, back, view, seated, points, scores };
