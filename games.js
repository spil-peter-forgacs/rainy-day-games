/* The menu shows these games by group, oldest first: add new ones at the end. `id` is the folder name under games/.
   `like` holds more words to search for, `names` says a game has named tables instead of levels. */
window.GROUPS = {
  puzzle: 'Easy going',
  logic: 'Quiet thinking',
  balls: 'Quick hands',
  cards: 'Cards and stones',
};

window.GAMES = [
  { id: 'water-sort', group: 'puzzle', name: 'Water Sort', about: 'Sort the colours into tubes', like: 'tubes colours bottles' },
  { id: 'puddle-blocks', group: 'puzzle', name: 'Puddle Blocks', about: 'Tap groups until the board is empty', like: 'clickomania same game blast' },
  { id: '2048', group: 'puzzle', name: '2048', about: 'Slide and merge equal tiles', like: 'numbers tiles', names: true },
  { id: 'montana', group: 'cards', name: 'Montana', about: 'Solitaire: put every suit in order', like: 'gaps cards solitaire patience' },
  { id: 'rain-pipes', group: 'puzzle', name: 'Rain Pipes', about: 'Turn the pipes, water the flowers', like: 'water plumber' },
  { id: 'sun-shower', group: 'balls', name: 'Sun Shower', about: 'Pop the cloud, let the sun out', like: 'bubble shooter balls' },
  { id: 'mossy-stones', group: 'cards', name: 'Mossy Stones', about: 'Match stones, grow a garden', like: 'ishido tiles' },
  { id: 'rainy-rails', group: 'logic', name: 'Rainy Rails', about: 'Work out where the track goes', like: 'train tracks' },
  { id: 'sudoku', group: 'logic', name: 'Sudoku', about: 'No guessing, sometimes in puddles', like: 'numbers' },
  { id: 'cabbage-patrol', group: 'balls', name: 'Cabbage Patrol', about: 'Shoot berries, stop the caterpillar', like: 'zuma marbles balls frog' },
  { id: 'duckling-march', group: 'puzzle', name: 'Duckling March', about: 'One step for all: lead them to the pond', like: 'clones ducks' },
  { id: 'dry-feet', group: 'logic', name: 'Dry Feet', about: 'Cross the meadow, dodge the puddles', like: 'mines minesweeper' },
  { id: 'rain-chain', group: 'puzzle', name: 'Rain Chain', about: 'Link the drops, fill the jars', like: 'best fiends dots link' },
  { id: 'mahjong', group: 'cards', name: 'Mahjong', about: 'Clear the table two by two', like: 'tiles solitaire' },
  { id: 'night-train', group: 'balls', name: 'Night Train', about: 'Set the points, bring trains home', like: 'points switches rails' },
  { id: 'pinball', group: 'balls', name: 'Pinball', about: 'Three rainy tables', like: 'balls flipper', names: true },
  { id: 'rain-barrel', group: 'balls', name: 'Rain Barrel', about: 'Stack the falling blocks', like: 'tetris blocks', names: true },
  { id: 'lanterns', group: 'logic', name: 'Lanterns', about: 'Light up the whole house', like: 'akari light up lamps' },
  { id: 'umbrella-code', group: 'logic', name: 'Umbrella Code', about: 'Crack the secret order', like: 'mastermind' },
  { id: 'drip-drop', group: 'balls', name: 'Drip Drop', about: 'Repeat the melody of the rain', like: 'simon memory music', names: true },
  { id: 'lettuce-watch', group: 'balls', name: 'Lettuce Watch', about: 'Frogs against hungry snails', like: 'tower defence snails' },
  { id: 'marble-run', group: 'puzzle', name: 'Marble Run', about: 'Set the ramps, let them roll', like: 'balls ramps' },
  { id: 'table-tennis', group: 'balls', name: 'Table Tennis', about: 'Beat the snail, duck, frog and fox', like: 'ping pong balls sport', names: true },
  { id: 'stained-glass', group: 'cards', name: 'Stained Glass', about: 'Fit the panes, clear the cracked ones', like: 'passage ishido tiles' },
  { id: 'wizard-beads', group: 'balls', name: 'Wizard Beads', about: 'Swap the bead in your hand with one in the dragon and set it free', like: 'dynasty zuma marbles wizard dragon' },
  { id: 'rain-chain-deluxe', group: 'puzzle', name: 'Rain Chain Deluxe', about: 'Chain drops, wake the animals, set off rockets', like: 'best fiends match link boxes ice bombs frog duck' },
  { id: 'puddle-blocks-deluxe', group: 'puzzle', name: 'Puddle Blocks Deluxe', about: 'Pop groups, combine rockets, bombs and suns', like: 'toon blast clickomania same game boxes ducks bombs' },
  { id: 'sunny-spots', group: 'logic', name: 'Sunny Spots', about: 'Push the flower pots into the sun', like: 'sokoban box pushing warehouse mole flowers' },
];
