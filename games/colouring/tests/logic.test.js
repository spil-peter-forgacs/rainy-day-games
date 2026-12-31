'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { PAGES, coded } = require('../js/pages.js');

test('every page can be told apart area by area', () => {
  assert.equal(new Set(PAGES.map((p) => p.name)).size, PAGES.length);
  for (const page of PAGES) {
    const { svg, areas, code } = coded(page);
    assert.ok(areas.length > 2 && areas.length < 343, `${page.name}: ${areas.length}`);
    assert.equal(new Set(areas.map((_, i) => code(i))).size, areas.length); // no made-up colour twice
    assert.ok(!/rgba|url\(|opacity|NaN|undefined/.test(svg), page.name);
    const known = new Set(areas.map((_, i) => code(i)));
    for (const [, color] of svg.matchAll(/(?:fill|stroke)="(#[^"]+)"/g)) assert.ok(known.has(color), `${page.name}: ${color}`);
    assert.ok(areas.every(({ color }) => /^#[0-9a-f]{6}$/i.test(color)));
  }
});

test('a page looks the same every time', () => {
  for (const page of PAGES) assert.equal(coded(page).svg, coded(page).svg);
});

test('the old pages are all still there, and the first ones are easy', () => {
  assert.deepEqual(PAGES.map((p) => p.old).filter(Boolean).sort((a, b) => a - b), Array.from({ length: 36 }, (_, i) => i + 1));
  for (const page of PAGES.slice(0, 12)) assert.ok(coded(page).areas.length < 25, page.name);
});
