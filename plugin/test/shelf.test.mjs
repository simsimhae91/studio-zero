// The shelf itself: every lifecycle file reads, and the procedures that make something to sell keep the same four
// stages with the same spec. The stages were written by hand into eight files; on 2026-12-03 `product` had no
// stage between prototype and build while `game` had one, and it was the owner who noticed.

import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from '../engine/core.mjs';

const SHELF = join(dirname(fileURLToPath(import.meta.url)), '..', 'lifecycles');
const MAKING = ['product', 'game', 'novel', 'world', 'concept-art', 'promo-video', 'marketing', 'document'];
const read = (name) => parse(readFileSync(join(SHELF, `${name}.md`), 'utf8'));
const names = readdirSync(SHELF)
  .filter((file) => file.endsWith('.md') && file !== 'LIFECYCLE.md')
  .map((file) => file.slice(0, -'.md'.length));

test('every lifecycle on the shelf reads, says what was run, and points only at files that are there', () => {
  assert.ok(MAKING.every((name) => names.includes(name)));
  for (const name of names) {
    const life = read(name);
    assert.deepEqual(life.errors, [], `${name}.md`);
    assert.equal(life.name, name);
    assert.ok(life.runs, `${name}.md has a runs line`);
    for (const stage of life.stages) {
      for (const ref of stage.refs) assert.ok(existsSync(join(SHELF, ref)), `${name}.md, ${stage.id}: refs ${ref}`);
    }
  }
});

test('a procedure that makes something to sell has brief, prototype, spec and build, and the spec is the same everywhere', () => {
  // The folder differs (a product keeps its spec in .sz/, a novel in novel/); the sentences do not.
  const common = (name) => {
    const life = read(name);
    assert.deepEqual(life.stages.map((stage) => stage.id), ['brief', 'prototype', 'spec', 'build'], `${name}.md`);
    const [, , spec, build] = life.stages;
    const folder = spec.artifact[0].slice(0, -'spec.md'.length);
    assert.deepEqual(spec.artifact, [`${folder}spec.md`, `${folder}spec/**`], `${name}.md keeps a list and a folder of parts`);
    const lines = [...spec.must, ...spec.done].slice(0, 7).map((line) => `${line.kind}: ${line.text}`);
    const owner = [...spec.must, ...spec.done].find((line) => line.kind === 'ask');
    assert.deepEqual(owner.on, [`${folder}spec.md`], `${name}.md: the owner's yes is for the list`);
    const both = build.must.concat(build.done).find((line) => line.text.startsWith('명세와 '));
    assert.ok(both, `${name}.md: the build is held against the spec`);
    assert.ok(both.on.includes(`${folder}spec.md`) && both.on.includes(`${folder}spec/**`), `${name}.md: a changed spec asks for that look again`);
    return { goal: spec.goal.replaceAll(folder, '<folder>/'), lines };
  };
  const first = common(MAKING[0]);
  assert.equal(first.lines.length, 7);
  for (const name of MAKING.slice(1)) assert.deepEqual(common(name), first, `${name}.md`);
});
