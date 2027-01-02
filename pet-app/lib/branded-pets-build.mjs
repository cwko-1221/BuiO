// Build tools of the ORIGINAL_PETS_ONLY switch (see branded-pets.cjs). The browser can
// read every file we publish, so the released version may not even name the pets owned
// by others. The records are cut out of the sources while Vite reads them, and the
// finished folder is searched for every name afterwards. Nothing here is published.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import path from 'node:path';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';

const { BRANDED_PET_IDS, isBrandedArt } = createRequire(import.meta.url)('./branded-pets.cjs');
const ids = [...BRANDED_PET_IDS];
/** 'pikachu', and also 'pikachu-1-back' or 'pikachu:4:hat', the way pictures and sizes are listed. */
const named = text => typeof text === 'string' && ids.some(id => text === id || (text.startsWith(id) && /^[-:./_]/.test(text.slice(id.length))));

/** A copy of plain data without anything that belongs to one of them. */
export function withoutBranded(value) {
  if (Array.isArray(value)) return value.filter(v => !named(v) && !named(v?.id)).map(withoutBranded);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => !named(key)).map(([key, v]) => [key, withoutBranded(v)]));
}

const literal = node => node?.type === 'Literal' && typeof node.value === 'string' ? node.value : undefined;
const keyOf = property => property.computed ? undefined : property.key?.name ?? literal(property.key);
/** {id:'pikachu'}, {...{id:'pikachu'}}, fighter('pikachu', ...) and 'pikachu' itself. */
function isRecord(node) {
  if (!node) return false;
  if (node.type === 'Literal') return named(node.value);
  if (node.type === 'CallExpression') return named(literal(node.arguments[0]));
  return node.type === 'ObjectExpression' && node.properties.some(p => p.type === 'SpreadElement' ? isRecord(p.argument) : keyOf(p) === 'id' && named(literal(p.value)));
}
const children = node => Object.values(node).flatMap(v => Array.isArray(v) ? v : [v]).filter(v => v && typeof v.type === 'string');

const roster = async () => (await import(/* @vite-ignore */ new URL('./brawl/catalog.mjs', import.meta.url).href)).ALL_FIGHTERS;
/** What the shared fighting code still says of the skills only they have: [text, replacement]. */
async function theirSkills() {
  const ALL_FIGHTERS = await roster();
  const theirs = ALL_FIGHTERS.filter(f => BRANDED_PET_IDS.has(f.id)).flatMap(f => f.skills);
  const kept = JSON.stringify(ALL_FIGHTERS.filter(f => !BRANDED_PET_IDS.has(f.id)));
  const only = texts => [...new Set(texts)].filter(text => !kept.includes(text)).sort((a, b) => b.length - a.length);
  return {
    kinds: only(theirs.map(k => k.kind)).map(kind => [kind, 's' + createHash('sha256').update(kind).digest('hex').slice(0, 10)]),
    names: only(theirs.flatMap(k => Object.values(k.name))).map(name => [name, '']),
  };
}
const swap = (text, pairs) => pairs.reduce((t, [from, to]) => t.replaceAll(from, to), text);

/** Vite plugin: only add it to a build made with the switch on. */
export function withoutBrandedPets() {
  let skills;
  return {
    name: 'original-pets-only',
    apply: 'build',
    enforce: 'pre',
    async buildStart() { skills = await theirSkills(); },
    transform(code, id) {
      const file = id.split('?')[0].replaceAll('\\', '/');
      if (file.includes('/node_modules/') || id.includes('?')) return null;
      if (file.endsWith('/coast/pet-model.ts') && code.includes("import.meta.glob<string>('./assets/*.glb'")) {
        const patterns = JSON.stringify(['./assets/*.glb', ...ids.map(name => `!./assets/${name}.glb`)]);
        code = code.replace("'./assets/*.glb'", patterns);
        return { code, map: null };
      }
      const mine = ids.some(name => code.includes(name));
      if (file.endsWith('.json')) return mine ? { code: JSON.stringify(withoutBranded(JSON.parse(code))), map: null } : null;
      const lang = /\.([mc]?[jt]s)x?$/.exec(file)?.[1].slice(-2);
      const drawing = file.includes('/brawl/') && [...skills.kinds, ...skills.names].some(([text]) => code.includes(text));
      if (!lang || (!mine && !drawing)) return null;
      const edits = [];
      const cut = (list, wanted) => list.forEach((node, i) => {
        if (!node || !wanted(node)) return visit(node);
        const next = list[i + 1], end = next ? next.start : node.end + /^\s*,?/.exec(code.slice(node.end))[0].length;
        edits.push([node.start, end, '']);
      });
      const visit = node => {
        if (!node) return;
        if (node.type === 'ObjectExpression') return cut(node.properties, p => p.type !== 'SpreadElement' && named(keyOf(p)));
        if (node.type === 'ArrayExpression') return cut(node.elements, isRecord);
        if (/^(Import|ExportAll)/.test(node.type)) return;
        const text = literal(node);
        if (text !== undefined && drawing) {
          const other = swap(text, skills.kinds);
          if (other !== text) edits.push([node.start, node.end, JSON.stringify(other)]);
        }
        if (node.type === 'TemplateElement' && drawing) {
          const raw = code.slice(node.start, node.end), other = swap(raw, [...skills.kinds, ...skills.names]);
          if (other !== raw) edits.push([node.start, node.end, other]);
        }
        children(node).forEach(visit);
      };
      visit(this.parse(code, { lang }));
      if (!edits.length) return null;
      let out = code;
      for (const [from, to, text] of edits.sort((a, b) => b[0] - a[0])) out = out.slice(0, from) + text + out.slice(to);
      return { code: out, map: null };
    },
  };
}

// Everything they are known by. findBranded refuses to run if a name in the roster is
// not covered here, so a new one cannot be forgotten. Latin words count only when they stand
// alone: 'fluffy' is not Luffy, and packed data is full of accidental letters.
const LATIN = ['nezuko', 'kamado', 'goku', 'kamehameha', 'spirit bomb', 'shin-?chan', 'cheeky cyclone', 'action beam', 'action mask', 'doraemon', 'take-?copter', 'anywhere door',
  'hello[ -]?kitty', 'argentina(?: no\\. ?10|-number-10)', 'portugal(?: no\\. ?7|-number-7)', 'pikachu', 'pikapi', 'electro ball', 'frieza', 'freeza', 'luffy', 'gum-gum', 'straw hat captain',
  'anya forger', 'spy-family', 'saitama', 'one[ -]punch(?: man)?', 'naruto', 'uzumaki', 'rasengan', 'shadow clones?(?: squad)?', 'monchh?ichi', 'zhao[ -]?yun', 'dynasty[ -]warriors',
  'kirito', 'sword[ -]art[ -]online', 'starburst stream', 'gundam', 'rx-78(?:-2)?', 'dragon[ -]ball', 'one[ -]piece[ -]luffy', 'blood demon art',
  'circus[ -]clown', 'jolly jester', 'wonder pierrot', 'starlight ringmaster', 'wooden[ -]humanoid', 'wooden drummer', 'rhythm timber', 'ancient bat golem', 'legend of the log', 'executive[ -]suit'];
const CHINESE = ['禰豆子', '竈門', '孫悟空', '龜波', '元氣玉', '蠟筆小新', '動感光線', '動感超人', '屁屁龍捲風', '多啦A夢', '哆啦A夢', '隨意門', '吉蒂貓', '阿根廷10號', '葡萄牙7號',
  '比卡超', '皮卡丘', '十萬伏特', '弗利沙', '(?<![一分沿])路飛', '橡膠手槍', '橡膠機關槍', '草帽船長', '安妮亞', '埼玉', '一拳超人', '鳴人', '影分身', '螺旋丸', '木葉忍者', '趙雲', '常山銀龍', '桐人', '星爆氣流斬', '元祖高達', '光束軍刀', '血鬼術',
  '馬戲小丑', '歡樂小丑', '奇幻丑角', '星光大丑角', '木棍人', '節拍木偶', '古木棒手', '傳說木棍王', '職場精英', '商務顧問', '首席專員', '傳奇總監'];
const NAMES = new RegExp(`(?<![A-Za-z0-9+/=])(?:${LATIN.join('|')}|${ids.join('|')})(?![A-Za-z0-9+/=])|${CHINESE.join('|')}`, 'gi');
const plain = text => text.replace(/\\u\{?([0-9a-f]{4,5})\}?/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)));
export const brandedNamesIn = text => [...new Set((plain(String(text)).match(NAMES) || []).map(name => name.toLowerCase()))];

/** Reads every published file, packed copies too, and lists where a name is left. */
export async function findBranded(folder) {
  for (const pet of (await roster()).filter(f => BRANDED_PET_IDS.has(f.id))) for (const name of [pet.id, ...Object.values(pet.name)]) {
    if (!brandedNamesIn(name).length) throw Error('The check does not know the name ' + name);
  }
  const found = [];
  let files = 0;
  for (const entry of await fs.readdir(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    files++;
    const file = path.join(entry.parentPath, entry.name), shown = path.relative(folder, file).replaceAll('\\', '/');
    if (isBrandedArt(entry.name) || brandedNamesIn(entry.name).length) found.push(shown + ': its file name');
    let bytes = await fs.readFile(file), kind = entry.name;
    if (/\.br$/.test(kind)) bytes = brotliDecompressSync(bytes);
    else if (/\.gz$/.test(kind)) bytes = gunzipSync(bytes);
    kind = kind.replace(/\.(?:br|gz)$/, '');
    // Pictures, models and sounds: only whole ids and clear words, among the raw bytes.
    const names = /\.(?:m?js|css|json|html?|svg|txt|md|map|xml|webmanifest)$/i.test(kind) ? brandedNamesIn(bytes.toString('utf8'))
      : [...ids, 'Pikachu', 'Doraemon', 'Gundam', 'Naruto', 'Saitama', 'Monchhichi'].filter(name => bytes.includes(name));
    if (names.length) found.push(shown + ': ' + names.join(', '));
  }
  return { files, found };
}
