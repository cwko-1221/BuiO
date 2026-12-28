'use strict';

// Every game the arcade can host. The hub draws its cards, settings and room list from this, so a new game needs an
// entry here, a rules file in server/games and a folder in public/games.
const MINUTES = { key: 'minutes', label: ['遊戲時間', 'Game time'], options: [[6, ['6 分鐘', '6 minutes']], [8, ['8 分鐘', '8 minutes']], [10, ['10 分鐘', '10 minutes']], [15, ['15 分鐘', '15 minutes']]], initial: 10 };
const SECONDS = { key: 'seconds', label: ['每題時間', 'Time per question'], options: [[15, ['15 秒', '15 seconds']], [20, ['20 秒', '20 seconds']], [30, ['30 秒', '30 seconds']], [45, ['45 秒', '45 seconds']], [0, ['不限時', 'No limit']]], initial: 30 };

const GAMES = [
  {
    id: 'dive', name: ['深海尋寶隊', 'Deep Sea Salvage'], tag: ['紅藍兩隊鬥尋寶，答題補充氧氣', 'Two teams race for treasure; answers refill your air'], kicker: 'EXPLORE & SALVAGE', art: 'arcade-dive',
    lead: ['每場最多 8 人，分紅、藍兩隊。把寶物帶回自己的船，組別就加分。', 'Up to 8 pupils in each arena, in a red and a blue team. Bring treasure back to your own ship to score for the team.'],
    settings: [
      { key: 'site', label: ['潛水地點', 'Dive site'], options: [['choice', ['學生自選', 'Pupils choose']], ['reef', ['珊瑚灣（易）', 'Coral Bay (easy)']], ['wreck', ['沉船峽谷（中）', 'Wreck Canyon (medium)']], ['temple', ['海神遺跡（難）', 'Sea God Ruins (hard)']]], initial: 'choice' },
      { key: 'battle', label: ['射擊對手搶寶', 'Shooting at the other team'], options: [[1, ['可以', 'On']], [0, ['不可以', 'Off']]], initial: 1 },
      MINUTES, SECONDS,
    ],
  },
  {
    id: 'ink', name: ['墨彩大作戰', 'Ink Splash Battle'], tag: ['分隊噴墨搶地盤，答題補充墨水', 'Teams race to paint the floor; answers refill your ink'], kicker: 'TEAM TURF WAR', art: 'arcade-ink',
    lead: ['分隊把地面噴成自己的顏色。場數和隊數可以自由選，等候時也能再改。', 'Cover the floor in your team’s colour. Choose how many arenas and teams; you can still change both while pupils join.'],
    settings: [
      { key: 'map', label: ['場地', 'Arena'], options: [['random', ['每場不同', 'A different one each']], ['studio', ['畫室大桌（易）', 'Studio Desk (easy)']], ['park', ['糖果樂園（中）', 'Candy Park (medium)']], ['roof', ['月光天台（難）', 'Moonlit Roof (hard)']]], initial: 'random' },
      { key: 'arenas', label: ['同時開幾場', 'Arenas at once'], options: [[0, ['自動（每場約 8 人）', 'Automatic (about 8 pupils each)']], ...[1, 2, 3, 4, 5, 6, 7, 8].map(n => [n, [`${n} 場`, `${n} arena${n > 1 ? 's' : ''}`]])], initial: 0 },
      { key: 'teams', label: ['每場幾隊', 'Teams in each arena'], options: [[2, ['2 隊', '2 teams']], [3, ['3 隊', '3 teams']], [4, ['4 隊', '4 teams']]], initial: 2 },
      MINUTES, SECONDS,
    ],
  },
];

const byId = new Map(GAMES.map(game => [game.id, game]));
/** Only the choices a game offers get through; anything else becomes the starting value. */
function cleanSettings(game, raw = {}) {
  return Object.fromEntries(game.settings.map(({ key, options, initial }) => [key, (options.find(([value]) => String(value) === String(raw?.[key])) || [initial])[0]]));
}
module.exports = { GAMES, byId, cleanSettings };
