'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const sandbox = {};
new Function('window', read('games.js'))(sandbox);
const ids = sandbox.GAMES.map((game) => game.id);

test('the menu lists exactly the games that exist', () => {
  assert.deepEqual([...ids].sort(), fs.readdirSync(path.join(root, 'games')).sort());
  for (const id of ids) {
    for (const file of ['index.html', 'icons/icon.svg', 'icons/picture.webp']) {
      assert.ok(fs.existsSync(path.join(root, 'games', id, file)), `${id}/${file}`);
    }
  }
});

test('every game links back to the menu', () => {
  for (const id of ids) assert.match(read(`games/${id}/index.html`), /href="\.\.\/\.\.\/index\.html"/, id);
});

test('every game is in a group and explains itself', () => {
  for (const game of sandbox.GAMES) {
    assert.ok(sandbox.GROUPS[game.group], game.id);
    assert.match(read(`games/${game.id}/index.html`), /id="open-help"[^]*<dialog id="help"/, game.id);
  }
});

test('npm test covers every game that has tests', () => {
  const { scripts } = JSON.parse(read('package.json'));
  for (const id of ids) {
    if (fs.existsSync(path.join(root, 'games', id, 'tests'))) assert.ok(scripts.test.includes(`games/${id}/tests/`), id);
  }
});

test('sw.js caches every file the games need, and nothing that is gone', () => {
  const listed = read('sw.js').match(/const FILES = \[([^\]]*)\]/)[1].match(/'[^']+'/g).map((s) => s.slice(1, -1));
  for (const file of listed) assert.ok(fs.existsSync(path.join(root, file)), `${file} does not exist`);
  for (const dir of ['games', 'shared']) {
    for (const entry of fs.readdirSync(path.join(root, dir), { recursive: true, withFileTypes: true })) {
      const file = path.relative(root, path.join(entry.parentPath || entry.path, entry.name)).split(path.sep).join('/');
      if (entry.isDirectory() || file.includes('/tests/') || file.endsWith('.txt')) continue;
      assert.ok(listed.includes(file), `${file} is missing from sw.js`);
    }
  }
});

test('the page about the games is in the menu, offline and in the app', () => {
  assert.match(read('index.html'), /href="about\.html"/);
  assert.match(read('sw.js'), /'about\.html'[^]*'css\/about\.css'/);
  assert.match(read('android/build.gradle'), /'about\.html'/);
});

test('README.md lists every game', () => {
  const text = read('README.md');
  assert.ok(text.includes(`**${ids.length} games**`), 'run tools/readme.py');
  for (const { id, name, about } of sandbox.GAMES) assert.ok(text.includes(`[${name}](https://spil-peter-forgacs.github.io/rainy-day-games/games/${id}/) | ${about} |`), `${id}: run tools/readme.py`);
});
