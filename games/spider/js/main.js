/* Spider on the page of shared/patience.js. */
window.Game = window.createPatience({
  store: 'spider-v1',
  columns: 10,
  top: 'stock',
  most: 40000,
  tell: (level) => (level.number === 1 ? 'Build rows from king down to ace' : { 1: 'One suit', 2: 'Two suits', 4: 'Four suits: this is a hard one' }[level.suits]),
  note: (level) => (level.suits > 1 ? `${level.suits} suits` : ''),
});
