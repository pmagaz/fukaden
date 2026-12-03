#!/usr/bin/env node
// Docs tool (not game code): renders doc/16-card-prompts.md from doc/art/card-prompts.json,
// and doc/18-boss-prompts.md from doc/art/boss-prompts.json (same template, framings and avoid list).
// The common prompt text is written once in "template" (and "board.template", "cardBack.template"); each entry only adds its own values.
// Usage: node doc/tools/render-card-prompts.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const docDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = JSON.parse(readFileSync(join(docDir, 'art', 'card-prompts.json'), 'utf8'));

const fill = (text, vars) =>
  text.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (vars[key] == null) throw new Error(`Missing value for {{${key}}}`);
    return vars[key];
  });
const slug = (t) => t.toLowerCase().replace(/[^\w\s-]/g, '').trim().replace(/\s/g, '-');

const promptFor = (group, card) => {
  const framing = card.framing ?? group.framing;
  const extra = src.avoidExtra?.[framing];
  return fill(src.template, {
    ACCENT: card.accent ?? group.accent,
    FRAMING: src.framing[framing],
    SUBJECT: card.subject,
    AVOID: [src.avoid, extra, card.avoidExtra].filter(Boolean).join(', '),
  });
};

const { width, height } = src.size;
const back = src.cardBack;
const total = src.groups.reduce((n, g) => n + g.cards.length, 0);
const out = [
  '# 16 — Card prompts (full, ready to copy)',
  '',
  '> **Generated file — do not edit by hand.** Source: `doc/art/card-prompts.json` (common text written once in `template`, `board.template`, `cardBack.template` and `endTurnButton.template`). After editing it, run `node doc/tools/render-card-prompts.mjs`.',
  '',
  `Copy the block for a card, paste it into the image tool, set the output size to **width ${width}, height ${height}**, and save the image under the file name shown below the block.`,
  '',
  `Style: ${src.style}. Heroes are head-and-shoulders portraits; hero powers show only the effect or weapon.`,
  '',
  '## Index',
  '',
  ...src.groups.map(
    (g) => `- **[${g.title}](#${slug(g.title)})** (${g.cards.length}): ` + g.cards.map((c) => `[${c.name}](#${slug(c.name)})`).join(', '),
  ),
];
for (const [key, title] of [['board', 'Game boards'], ['cardBack', 'Card backs'], ['endTurnButton', 'End turn button']]) {
  if (src[key]) out.push(`- **[${title}](#${slug(title)})** (${src[key].options.length} option${src[key].options.length === 1 ? "" : "s"}): ` + src[key].options.map((o) => `[${o.name}](#${slug(o.name)})`).join(', '));
}
out.push('', `Total: ${total} card prompts, ${src.board?.options.length ?? 0} board, ${back?.options.length ?? 0} card back and ${src.endTurnButton?.options.length ?? 0} End Turn button options.`, '');
for (const g of src.groups) {
  out.push(`## ${g.title}`, '');
  for (const c of g.cards) {
    out.push(`### ${c.name}`, '', '```', promptFor(g, c), '```', '', `**File:** \`${c.file}\``, '');
  }
}
const extras = [
  ['board', 'Game boards'],
  ['cardBack', 'Card backs'],
  ['endTurnButton', 'End turn button'],
].filter(([key]) => src[key]);
const optionVars = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.toUpperCase(), v]));
for (const [key, title] of extras) {
  const sec = src[key];
  out.push(`## ${title}`, '', `${sec.note} Output size: **width ${sec.size.width}, height ${sec.size.height}**.`, '');
  for (const o of sec.options) {
    out.push(`### ${o.name}`, '', '```', fill(sec.template, { ...optionVars(o), AVOID: sec.avoid }), '```', '', `**File:** \`${o.file}\``, '');
  }
}
writeFileSync(join(docDir, '16-card-prompts.md'), out.join('\n'));
console.log(`Rendered ${total} card prompts, ${src.board?.options.length ?? 0} boards, ${back?.options.length ?? 0} card backs and ${src.endTurnButton?.options.length ?? 0} End Turn buttons into doc/16-card-prompts.md`);

const bossPath = join(docDir, 'art', 'boss-prompts.json');
if (existsSync(bossPath)) {
  const boss = JSON.parse(readFileSync(bossPath, 'utf8'));
  const bossTotal = boss.groups.reduce((n, g) => n + g.cards.length, 0);
  const b = [
    '# 18 — Boss prompts (full, ready to copy)',
    '',
    '> **Generated file — do not edit by hand.** Source: `doc/art/boss-prompts.json` (subjects) + the common `template`, framings and avoid list in `doc/art/card-prompts.json`. After editing, run `node doc/tools/render-card-prompts.mjs`.',
    '',
    `Art for the three bosses in \`17-bosses.md\`, in the same style as \`16-card-prompts.md\`. Copy a block, paste it into the image tool, set the output size to **width ${width}, height ${height}**, and save the image under the file name shown below the block.`,
    '',
    'Boss portraits are head-and-shoulders portraits; super powers, spells and tokens show only the effect or object, no people.',
    '',
    '## Index',
    '',
    ...boss.groups.map((g) => `- **[${g.title}](#${slug(g.title)})** (${g.cards.length}): ` + g.cards.map((c) => `[${c.name}](#${slug(c.name)})`).join(', ')),
    '',
    `Total: ${bossTotal} prompts.`,
    '',
  ];
  for (const g of boss.groups) {
    b.push(`## ${g.title}`, '');
    for (const c of g.cards) b.push(`### ${c.name}`, '', '```', promptFor(g, c), '```', '', `**File:** \`${c.file}\``, '');
  }
  writeFileSync(join(docDir, '18-boss-prompts.md'), b.join('\n'));
  console.log(`Rendered ${bossTotal} boss prompts into doc/18-boss-prompts.md`);
}
