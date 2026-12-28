// Skills are folders with a SKILL.md. The AI sees only names and descriptions until it opens one.
import fs from 'node:fs';
import path from 'node:path';
import { parseFrontmatter } from '@earendil-works/pi-coding-agent';
import { lab } from './school.mjs';

const dir = path.join(lab, 'skills');
export const skills = fs.readdirSync(dir, { withFileTypes: true }).filter(entry => entry.isDirectory() && fs.existsSync(path.join(dir, entry.name, 'SKILL.md'))).map(entry => {
  const { frontmatter, body } = parseFrontmatter(fs.readFileSync(path.join(dir, entry.name, 'SKILL.md'), 'utf8'));
  return { name: entry.name, label: frontmatter.label || entry.name, description: frontmatter.description, body: body.trim() };
});
