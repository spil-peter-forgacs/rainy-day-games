/* The menu shows these games by group, oldest first: add new ones at the end. `id` is the folder name under games/. */
window.GROUPS = {
  puzzle: 'Easy going',
  logic: 'Quiet thinking',
  balls: 'Quick hands',
  cards: 'Cards and stones',
};

window.GAMES = [
  { id: 'water-sort', group: 'puzzle', name: 'Water Sort', about: 'Sort the colours into tubes' },
  { id: 'puddle-blocks', group: 'puzzle', name: 'Puddle Blocks', about: 'Tap groups until the board is empty' },
  { id: '2048', group: 'puzzle', name: '2048', about: 'Slide and merge equal tiles' },
  { id: 'montana', group: 'cards', name: 'Montana', about: 'Solitaire: put every suit in order' },
  { id: 'rain-pipes', group: 'puzzle', name: 'Rain Pipes', about: 'Turn the pipes, water the flowers' },
  { id: 'sun-shower', group: 'balls', name: 'Sun Shower', about: 'Pop the cloud, let the sun out' },
  { id: 'mossy-stones', group: 'cards', name: 'Mossy Stones', about: 'Match stones, grow a garden' },
  { id: 'rainy-rails', group: 'logic', name: 'Rainy Rails', about: 'Work out where the track goes' },
  { id: 'sudoku', group: 'logic', name: 'Sudoku', about: 'No guessing, sometimes in puddles' },
  { id: 'cabbage-patrol', group: 'balls', name: 'Cabbage Patrol', about: 'Shoot berries, stop the caterpillar' },
  { id: 'duckling-march', group: 'puzzle', name: 'Duckling March', about: 'One step for all: lead them to the pond' },
  { id: 'dry-feet', group: 'logic', name: 'Dry Feet', about: 'Cross the meadow, dodge the puddles' },
  { id: 'rain-chain', group: 'puzzle', name: 'Rain Chain', about: 'Link the drops, fill the jars' },
  { id: 'mahjong', group: 'cards', name: 'Mahjong', about: 'Clear the table two by two' },
  { id: 'night-train', group: 'balls', name: 'Night Train', about: 'Set the points, bring trains home' },
  { id: 'pinball', group: 'balls', name: 'Pinball', about: 'Three rainy tables' },
  { id: 'rain-barrel', group: 'balls', name: 'Rain Barrel', about: 'Stack the falling blocks' },
  { id: 'lanterns', group: 'logic', name: 'Lanterns', about: 'Light up the whole house' },
  { id: 'umbrella-code', group: 'logic', name: 'Umbrella Code', about: 'Crack the secret order' },
  { id: 'drip-drop', group: 'balls', name: 'Drip Drop', about: 'Repeat the melody of the rain' },
  { id: 'lettuce-watch', group: 'balls', name: 'Lettuce Watch', about: 'Frogs against hungry snails' },
  { id: 'marble-run', group: 'puzzle', name: 'Marble Run', about: 'Set the ramps, let them roll' },
  { id: 'table-tennis', group: 'balls', name: 'Table Tennis', about: 'Beat the snail, duck, frog and fox' },
];
