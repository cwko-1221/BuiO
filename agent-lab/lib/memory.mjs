// What the teacher wants remembered between conversations. Kept on this computer only.
import fs from 'node:fs';
import path from 'node:path';
import { work } from './school.mjs';
const MOST = 30;
export function openMemory(file = path.join(work, 'memory.json')) {
  let notes = [];
  try { notes = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* nothing yet */ }
  const save = () => fs.writeFileSync(file, JSON.stringify(notes, null, 1));
  return {
    all: () => [...notes],
    add(text) { const note = String(text).trim().slice(0, 200); if (note && !notes.includes(note)) { notes.push(note); notes = notes.slice(-MOST); save(); } },
    remove(at) { notes.splice(at, 1); save(); },
  };
}
