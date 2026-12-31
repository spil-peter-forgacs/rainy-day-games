/* Words to find, by theme. Every theme has its name first. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.THEMES = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return `In the garden: rose tulip daisy hedge spade rake lawn fence worm snail seeds petal bench gate wheelbarrow greenhouse sunflower
On a rainy day: cloud storm drizzle puddle umbrella thunder rainbow boots gutter splash raincoat lightning window blanket
In the kitchen: spoon plate kettle oven whisk bowl grater ladle fridge teapot apron saucepan toaster cupboard
Fruit: apple pear plum cherry lemon mango peach banana melon grape orange apricot raspberry pineapple
Vegetables: carrot onion leek potato pepper radish turnip celery spinach pumpkin lettuce cabbage broccoli cucumber
Forest animals: deer mouse otter badger rabbit weasel beetle hedgehog squirrel spider woodpecker marten
Birds: robin swan eagle heron raven magpie pigeon parrot stork finch swallow blackbird kingfisher
By the sea: beach wave shell sand crab island harbour anchor dune seagull lighthouse starfish seaweed towel
Clothes: scarf shirt jacket sock trousers glove dress jumper sandal button cardigan pocket slipper
Colours: yellow green purple orange scarlet violet brown white silver golden turquoise crimson
Music: piano violin trumpet guitar melody rhythm drum flute choir concert singer clarinet orchestra
At school: pencil ruler teacher chalk paper lesson eraser library homework notebook desk scissors playground
In space: planet comet rocket galaxy moon orbit meteor saturn star telescope astronaut universe
Winter: snowman frost sledge icicle mitten skates chimney blizzard fireplace penguin candle
Transport: train bicycle tractor ferry balloon lorry scooter tram submarine helicopter canoe motorway
Trees: birch maple willow beech poplar cedar chestnut spruce hazel walnut larch linden
At home: sofa carpet lamp curtain mirror pillow attic cellar doorbell armchair bookshelf stairs
Toys: puzzle marble kite teddy robot blocks skittles doll whistle spinning rocking balloon
Breakfast: bread butter honey cereal coffee omelette yoghurt pancake porridge croissant juice marmalade
Farm: horse chicken barn tractor sheep donkey goose haystack stable orchard meadow piglet
Weather: sunny breeze foggy hail thunder cloudy storm drought misty rainbow snowflake temperature
Insects: beetle moth wasp cricket hornet mosquito dragonfly ladybird butterfly bumblebee earwig caterpillar
Tools: hammer pliers chisel ladder wrench drill spanner anvil screwdriver toolbox bucket paintbrush
Cakes and sweets: muffin biscuit toffee cupcake caramel nougat waffle brownie doughnut chocolate liquorice strudel
Feelings: happy proud calm brave curious lonely excited grateful worried cheerful surprised jealous
In the water: trout dolphin whale salmon turtle octopus shark jellyfish oyster lobster seahorse
Mountains: valley summit glacier cabin ridge hiker avalanche backpack compass waterfall cliff chamois
Games: chess cards dice domino marbles checkers puzzle riddle solitaire hopscotch skittles
Books: page chapter author title story novel poem cover library bookmark adventure dictionary
Jobs: baker doctor farmer pilot nurse plumber gardener builder painter librarian carpenter firefighter`.split('\n').map((line) => { const [name, words] = line.split(': '); return { name, words: words.split(' ') }; });
});
