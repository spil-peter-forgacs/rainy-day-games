/* Free Cells on the page of shared/patience.js. */
window.Game = window.createPatience({
  store: 'free-cells-v1',
  columns: 8,
  top: 'cells',
  most: 25000,
  tell: (level) => (level.number === 1 ? 'Tap a card and it goes where it fits' : ''),
  note: () => '',
});
