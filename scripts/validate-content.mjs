#!/usr/bin/env node
/**
 * Checks everything under /content before it can ship. Runs automatically before `npm run build`.
 * Exits non-zero (and lists every problem) if anything is wrong.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
const errors = [];
const bad = (where, msg) => errors.push(`${where}: ${msg}`);
const str = (v) => typeof v === "string" && v.trim().length > 0;

// ---- subjects
const subjects = read("content/subjects.json");
const ids = subjects.map((s) => s.id);
if (new Set(ids).size !== ids.length) bad("subjects.json", "duplicate ids");

// the TypeScript Subject type must list exactly the same ids
const typeSrc = fs.readFileSync(path.join(root, "types/mobic.ts"), "utf8");
const union = /export type Subject =([^;]+);/.exec(typeSrc)?.[1] ?? "";
const typed = [...union.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
for (const id of ids) if (!typed.includes(id)) bad("types/mobic.ts", `Subject type is missing "${id}" (add it to the union)`);
for (const id of typed) if (!ids.includes(id)) bad("types/mobic.ts", `Subject type lists "${id}" but content/subjects.json has no record for it`);

for (const s of subjects) {
  const w = `subjects.json[${s.id}]`;
  for (const k of ["id", "name", "fullName", "code", "specLabel"]) if (!str(s[k])) bad(w, `"${k}" is missing`);
  if (!/^#[0-9A-Fa-f]{6}$/.test(s.colour ?? "")) bad(w, `"colour" must be a #RRGGBB value`);
  for (const y of ["12", "13"]) if (!str(s.examTitle?.[y])) bad(w, `examTitle.${y} is missing`);
  const b = s.boundaries;
  if (!Array.isArray(b) || b.length < 3) bad(w, "boundaries must list the grades, highest first");
  else {
    for (let i = 0; i < b.length; i++) {
      if (!str(b[i][0]) || typeof b[i][1] !== "number" || b[i][1] < 0 || b[i][1] > 100) bad(w, `boundaries[${i}] must be ["grade", percentage 0-100]`);
      if (i && b[i][1] >= b[i - 1][1]) bad(w, `boundaries must fall from one grade to the next (${b[i - 1][0]} then ${b[i][0]})`);
    }
  }
  if (typeof s.boundariesProvisional !== "boolean") bad(w, `"boundariesProvisional" must be true or false`);
  if (!str(s.game?.word) || !str(s.game?.scene)) bad(w, `game.word and game.scene are required`);
}

// ---- prompts
const prompts = read("content/prompts.json");
for (const id of ids) {
  const list = prompts[id];
  if (!Array.isArray(list) || list.length < 8) bad(`prompts.json[${id}]`, "needs at least 8 starter prompts");
  else if (list.some((p) => !str(p))) bad(`prompts.json[${id}]`, "has an empty prompt");
  else if (new Set(list).size !== list.length) bad(`prompts.json[${id}]`, "has a duplicate prompt");
}
for (const id of Object.keys(prompts)) if (!ids.includes(id)) bad("prompts.json", `unknown subject "${id}"`);

// ---- topics (the spine: questions, terms, processes and notes all point at these)
const topicIds = {};
const topicNames = {};
for (const id of ids) {
  const file = `content/topics/${id}.json`;
  if (!fs.existsSync(path.join(root, file))) {
    bad(file, "missing (every subject needs a topic list)");
    topicIds[id] = new Set();
    continue;
  }
  const list = read(file);
  topicIds[id] = new Set();
  topicNames[id] = new Set();
  (Array.isArray(list) ? list : []).forEach((t, i) => {
    const w = `${file}[${i}${t?.id ? ` ${t.id}` : ""}]`;
    if (!/^[a-z0-9-]+$/.test(t.id ?? "")) bad(w, "id must be lower-case letters, numbers and hyphens");
    if (topicIds[id].has(t.id)) bad(w, "duplicate id");
    topicIds[id].add(t.id);
    if (!str(t.name)) bad(w, "name is missing");
    if (!str(t.code)) bad(w, "code is missing (the specification number)");
    else if (!t.name.startsWith(t.code + " ")) bad(w, `name must start with the code ("${t.code} ...")`);
    if (!str(t.unit)) bad(w, "unit is missing (the group it belongs to)");
    if (!Array.isArray(t.keywords)) bad(w, "keywords must be a list (it can be empty)");
    if (topicNames[id].has(t.name)) bad(w, "duplicate name");
    topicNames[id].add(t.name);
    if (![12, 13].includes(t.year)) bad(w, "year must be 12 or 13");
    if (!Array.isArray(t.aliases)) bad(w, "aliases must be a list (it can be empty)");
    const notePath = `content/notes/${id}/${t.id}.md`;
    if (!fs.existsSync(path.join(root, notePath))) bad(w, `notes file missing: ${notePath} (an empty file is fine)`);
  });
  if (!topicIds[id].size) bad(file, "needs at least one topic");
  const dir = path.join(root, `content/notes/${id}`);
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) if (f.endsWith(".md") && !topicIds[id].has(f.slice(0, -3))) bad(`content/notes/${id}/${f}`, "note belongs to no topic in topics.json");
}

// ---- questions
const daily = read("content/daily.json");
const seen = new Set();
const counts = {};
for (const id of ids) {
  const topics = read(`content/topics/${id}.json`);
  const course = id.split("-").slice(1).join("");
  const rows = daily[id] ?? [];
  if (new Set(rows.map(q => q.prompt)).size !== rows.length) bad(id, "duplicate daily question");
  if (rows.filter(q => topics.some(t => t.id === q.topic && t.year === 12)).length < 10)
    bad(id, "need at least ten Year 12 daily questions");
  for (const q of rows) {
    const choices = [q.correct, ...q.distractors];
    if (!topicIds[id].has(q.topic) || !str(q.prompt) || !str(q.explanation) ||
        choices.length !== 4 || !choices.every(str) || new Set(choices).size !== 4)
      bad(id, "invalid daily question: " + q.prompt);
  }
  const file = `content/questions/${id}.json`;
  if (!fs.existsSync(path.join(root, file))) {
    bad(file, "missing (every subject needs a question file, even if empty)");
    continue;
  }
  const qs = read(file);
  if (!Array.isArray(qs)) {
    bad(file, "must be a list");
    continue;
  }
  counts[id] = qs.length;
  for (const topic of topics) {
    const linked = qs.filter(q => q.topic === topic.name);
    if (!linked.some(q => q.year <= topic.year)) bad(file, "no question in first eligible year for " + topic.name);
    if (linked.some(q => !!q.optIn !== !!topic.optIn)) bad(file, "inconsistent option flag for " + topic.name);
  }
  qs.forEach((q, i) => {
    const w = `${file}[${i}${q?.id ? ` ${q.id}` : ""}]`;
    if (!str(q.id)) bad(w, "id is missing");
    else if (seen.has(q.id)) bad(w, `duplicate id "${q.id}"`);
    else seen.add(q.id);
    if (q.subject !== course) bad(w, "incorrect subject");
    if (topics.find(t => t.name === q.topic)?.year > q.year) bad(w, "question predates its topic");
    if (!str(q.topic)) bad(w, "topic is missing");
    else if (topicNames[id] && !topicNames[id].has(q.topic)) bad(w, `topic "${q.topic}" is not in content/topics/${id}.json`);
    if (!str(q.question)) bad(w, "question text is missing");
    if (!str(q.modelAnswer)) bad(w, "modelAnswer is missing");
    if (![12, 13].includes(q.year)) bad(w, "year must be 12 or 13");
    if (!Number.isInteger(q.marks) || q.marks < 1 || q.marks > 30) bad(w, "marks must be a whole number from 1 to 30");
    if (!Array.isArray(q.markScheme) || q.markScheme.length === 0 || q.markScheme.some((m) => !str(m))) bad(w, "markScheme needs at least one non-empty point");
    for (const k of ["question", "modelAnswer"]) {
      const dollars = (String(q[k] ?? "").replace(/\\\$/g, "").match(/\$/g) ?? []).length;
      if (dollars % 2) bad(w, `${k} has an unmatched $ (maths delimiter)`);
    }
  });
}

// ---- glossary (Match, Gravity, Hangman)
const gcounts = {};
for (const id of ids) {
  const file = `content/glossary/${id}.json`;
  if (!fs.existsSync(path.join(root, file))) {
    bad(file, "missing (the term games need at least 20 terms per subject)");
    continue;
  }
  const list = read(file);
  gcounts[id] = list.length;
  if (!Array.isArray(list) || list.length < 20) bad(file, "needs at least 20 terms");
  const terms = new Set();
  (Array.isArray(list) ? list : []).forEach((t, i) => {
    const w = `${file}[${i}${t?.term ? ` ${t.term}` : ""}]`;
    if (!str(t.term) || !str(t.definition)) return bad(w, "needs a term and a definition");
    if (terms.has(t.term.toLowerCase())) bad(w, "duplicate term");
    terms.add(t.term.toLowerCase());
    if (!/[A-Za-z]/.test(t.term)) bad(w, "term must contain letters (Hangman)");
    if (t.term.length > 30) bad(w, "term is over 30 characters (too long for Hangman)");
    // the definition must not give the answer away
    const bare = t.term.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (bare.length > 3 && t.definition.toLowerCase().replace(/[^a-z0-9]+/g, " ").includes(bare)) bad(w, "definition contains the term itself");
    if (t.definition.length > 260) bad(w, "definition is over 260 characters");
    if (!topicIds[id]?.has(t.topic)) bad(w, `topic "${t.topic}" is not in content/topics/${id}.json`);
  });
}

// ---- sequences (Order the Steps)
for (const id of ids) {
  const file = `content/sequences/${id}.json`;
  if (!fs.existsSync(path.join(root, file))) {
    bad(file, "missing (Order the Steps needs at least 3 sequences per subject)");
    continue;
  }
  const list = read(file);
  if (!Array.isArray(list) || list.length < 3) bad(file, "needs at least 3 sequences");
  const sids = new Set();
  (Array.isArray(list) ? list : []).forEach((q, i) => {
    const w = `${file}[${i}${q?.title ? ` ${q.title}` : ""}]`;
    if (!str(q.id) || sids.has(q.id)) bad(w, "needs a unique id");
    sids.add(q.id);
    if (!str(q.title)) bad(w, "title is missing");
    if (q.topic !== undefined && !topicIds[id]?.has(q.topic)) bad(w, `topic "${q.topic}" is not in content/topics/${id}.json`);
    if (!Array.isArray(q.steps) || q.steps.length < 4 || q.steps.length > 8) bad(w, "needs 4 to 8 steps");
    else if (q.steps.some((x) => !str(x)) || new Set(q.steps).size !== q.steps.length) bad(w, "steps must be non-empty and different from each other");
  });
}

// ---- games
const games = read("content/games.json");
const gids = games.map((g) => g.id);
if (new Set(gids).size !== gids.length) bad("games.json", "duplicate ids");
for (const g of games) {
  const w = `games.json[${g.id}]`;
  for (const k of ["id", "title", "blurb", "minutes", "mode", "group"]) if (!str(g[k])) bad(w, `"${k}" is missing`);
  if (!["builtin", "content"].includes(g.kind)) bad(w, `kind must be "builtin" or "content"`);
  if (!["available", "soon"].includes(g.status)) bad(w, `status must be "available" or "soon"`);
  if (g.subjects !== "all" && !(Array.isArray(g.subjects) && g.subjects.every((x) => ids.includes(x)))) bad(w, `subjects must be "all" or a list of subject ids`);
}

if (errors.length) {
  console.error(`\nContent check FAILED (${errors.length} problem${errors.length === 1 ? "" : "s"}):\n`);
  for (const e of errors.slice(0, 60)) console.error("  - " + e);
  if (errors.length > 60) console.error(`  ...and ${errors.length - 60} more`);
  process.exit(1);
}
console.log(`Content OK: ${ids.length} subjects, ${Object.values(counts).reduce((a, b) => a + b, 0)} questions (${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(", ")}), ${games.length} games, ${Object.values(gcounts).reduce((a, b) => a + b, 0)} glossary terms.`);
