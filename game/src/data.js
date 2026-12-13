// Last Light Lagoon — the lagoon's cast of characters.
//
// Every species is invented for this game. A fish is more than a sprite:
// it has a depth it calls home, a bait it cannot resist, an hour when it
// feeds, a temper when hooked, and a price the dockside shop will pay.
// The weighted picker in main.js reads all of that, so where you cast,
// how deep the lure sinks, which bait is on the hook and how late in the
// evening it has grown all change what comes up on the line.

export const RARITY = {
  common:    { label: 'Common',    color: '#b8c7d9', stars: 1 },
  uncommon:  { label: 'Uncommon',  color: '#7fe0a8', stars: 2 },
  rare:      { label: 'Rare',      color: '#62c7ff', stars: 3 },
  epic:      { label: 'Epic',      color: '#c792ff', stars: 4 },
  legendary: { label: 'Legendary', color: '#ffd166', stars: 5 },
};

// depth: 0 = just under the surface skin, 1 = down among the ruins.
// fight: how hard it runs. temper: how often it changes direction.
// shape: which silhouette the painter draws (see art.js drawFish).
export const SPECIES = [
  { id: 'minnow',   name: 'Ember Minnow',     rarity: 'common',    depth: 0.12, bait: 'crumb',  hour: 0.0, weight: [0.05, 0.3],  value: 4,   fight: 0.25, temper: 0.4, size: 0.55, shape: 'sleek',  body: '#f2a65a', belly: '#ffe3b3', fin: '#d97b36', pattern: 'stripe', blurb: 'A spark with fins. The lagoon is full of them at dusk.' },
  { id: 'perch',    name: 'Lantern Perch',    rarity: 'common',    depth: 0.30, bait: 'worm',   hour: 0.2, weight: [0.3, 1.1],   value: 9,   fight: 0.45, temper: 0.6, size: 0.8,  shape: 'deep',   body: '#e8b64c', belly: '#fff0c4', fin: '#c47f2a', pattern: 'bands',  blurb: 'Its flank catches the lantern light and throws it back.' },
  { id: 'goby',     name: 'Pebble Goby',      rarity: 'common',    depth: 0.82, bait: 'worm',   hour: 0.4, weight: [0.1, 0.5],   value: 7,   fight: 0.35, temper: 0.9, size: 0.6,  shape: 'round',  body: '#8d9b7a', belly: '#d8dfc2', fin: '#64734f', pattern: 'spots',  blurb: 'Lives under one particular stone. Which stone is a secret.' },
  { id: 'mullet',   name: 'Silver Mullet',    rarity: 'common',    depth: 0.18, bait: 'crumb',  hour: 0.1, weight: [0.4, 1.6],   value: 11,  fight: 0.55, temper: 0.5, size: 0.95, shape: 'sleek',  body: '#aebfd0', belly: '#eef4f8', fin: '#7d93a8', pattern: 'stripe', blurb: 'Leaps for no reason anyone has ever explained.' },
  { id: 'bream',    name: 'Copper Bream',     rarity: 'uncommon',  depth: 0.45, bait: 'corn',   hour: 0.3, weight: [0.8, 2.6],   value: 22,  fight: 0.65, temper: 0.5, size: 1.05, shape: 'deep',   body: '#c97b4a', belly: '#f6cfa3', fin: '#9c5527', pattern: 'scales', blurb: 'Old, round and deeply unimpressed by most bait.' },
  { id: 'pikelet',  name: 'Reed Pikelet',     rarity: 'uncommon',  depth: 0.35, bait: 'shrimp', hour: 0.5, weight: [0.6, 2.2],   value: 26,  fight: 0.85, temper: 1.1, size: 1.15, shape: 'long',   body: '#5f8f5a', belly: '#d9e8b8', fin: '#3f6b3a', pattern: 'spots',  blurb: 'All teeth and patience, hiding where the reeds lean in.' },
  { id: 'koi',      name: 'Dusk Koi',         rarity: 'uncommon',  depth: 0.25, bait: 'corn',   hour: 0.6, weight: [1.0, 3.4],   value: 34,  fight: 0.6,  temper: 0.35, size: 1.2, shape: 'round',  body: '#f4f0e6', belly: '#ffffff', fin: '#e86a4e', pattern: 'patches', blurb: 'Painted by whoever paints the sunset. Probably.' },
  { id: 'eel',      name: 'Velvet Eel',       rarity: 'rare',      depth: 0.88, bait: 'shrimp', hour: 0.8, weight: [0.7, 2.8],   value: 48,  fight: 0.95, temper: 1.4, size: 1.3,  shape: 'eel',    body: '#4a4e7a', belly: '#9aa3d6', fin: '#2e3157', pattern: 'none',   blurb: 'It ties itself in knots to prove a point.' },
  { id: 'trout',    name: 'Moonfall Trout',   rarity: 'rare',      depth: 0.4,  bait: 'fly',    hour: 0.7, weight: [0.9, 3.2],   value: 55,  fight: 1.0,  temper: 1.2, size: 1.15, shape: 'sleek',  body: '#7a6fc0', belly: '#e6defc', fin: '#55489c', pattern: 'spots',  blurb: 'Only rises when the first star is brave enough.' },
  { id: 'ray',      name: 'Paper Ray',        rarity: 'rare',      depth: 0.75, bait: 'shrimp', hour: 0.65, weight: [1.5, 5.0],  value: 68,  fight: 0.8,  temper: 0.3, size: 1.45, shape: 'ray',    body: '#8fb8c9', belly: '#eaf6fa', fin: '#5d8ba0', pattern: 'spots',  blurb: 'A kite that decided the water was better.' },
  { id: 'angler',   name: 'Starlamp Angler',  rarity: 'epic',      depth: 0.95, bait: 'fly',    hour: 0.95, weight: [1.2, 4.0],  value: 120, fight: 1.15, temper: 1.0, size: 1.25, shape: 'round',  body: '#33355e', belly: '#6a6fa8', fin: '#22244a', pattern: 'glow',   blurb: 'Carries its own small moon. Do not follow it down.' },
  { id: 'serpent',  name: 'Glass Serpent',    rarity: 'epic',      depth: 0.6,  bait: 'fly',    hour: 0.85, weight: [2.0, 6.5],  value: 150, fight: 1.3,  temper: 1.6, size: 1.6,  shape: 'eel',    body: '#9fe8dd', belly: '#eafffb', fin: '#4fb8a8', pattern: 'glow',   blurb: 'You see the lagoon through it, and it sees you.' },
  { id: 'aurum',    name: 'Aurum, Last Light', rarity: 'legendary', depth: 0.5, bait: 'fly',    hour: 1.0,  weight: [4.0, 9.9],  value: 400, fight: 1.55, temper: 1.8, size: 1.9,  shape: 'deep',   body: '#ffd166', belly: '#fff3cf', fin: '#e89b2e', pattern: 'scales', blurb: 'The fish the lagoon is named for. One per evening, if that.' },
];

export const BAITS = [
  { id: 'crumb',  name: 'Sun Crumb',   key: '1', price: 0,  color: '#f2c14e', note: 'Surface feeders love it.' },
  { id: 'worm',   name: 'Dock Worm',   key: '2', price: 6,  color: '#e88ca0', note: 'Honest bait for honest fish.' },
  { id: 'corn',   name: 'Honey Corn',  key: '3', price: 10, color: '#ffd93b', note: 'Bream and koi cannot resist.' },
  { id: 'shrimp', name: 'Glass Shrimp', key: '4', price: 16, color: '#ffb3a0', note: 'For hunters and deep things.' },
  { id: 'fly',    name: 'Star Fly',    key: '5', price: 28, color: '#b8a7ff', note: 'Tied from dusk itself. Rare fish rise.' },
];

// Shop stock: each line upgrades once per purchase, three tiers deep.
export const SHOP = [
  { id: 'rod',     name: 'Willow Rod',    icon: 'rod',     prices: [40, 90, 180],  note: 'Reel faster, tire fish sooner.' },
  { id: 'line',    name: 'Silk Line',     icon: 'line',    prices: [35, 80, 160],  note: 'A wider safe-tension band.' },
  { id: 'lantern', name: 'Bright Lantern', icon: 'lantern', prices: [30, 70, 140], note: 'Rare fish drift toward the light.' },
  { id: 'bucket',  name: 'Big Bucket',    icon: 'bucket',  prices: [25, 60, 120],  note: '+15% on every fish you sell.' },
];

export const WEATHERS = [
  { id: 'clear',  name: 'Clear dusk',   bite: 1.0,  rare: 1.0 },
  { id: 'breeze', name: 'Soft breeze',  bite: 1.15, rare: 1.0 },
  { id: 'mist',   name: 'Lagoon mist',  bite: 0.9,  rare: 1.5 },
  { id: 'rain',   name: 'Warm rain',    bite: 1.35, rare: 1.2 },
];

// One quest per evening, drawn in order; finishing pays a bonus and the
// next one is chalked onto the dock board.
export const QUESTS = [
  { id: 'three',  text: 'Land 3 fish before dark',        goal: 3,   kind: 'catch',  reward: 25 },
  { id: 'heavy',  text: 'Land a fish over 2.0 kg',        goal: 2.0, kind: 'weight', reward: 35 },
  { id: 'rare',   text: 'Land a Rare fish or better',     goal: 3,   kind: 'stars',  reward: 60 },
  { id: 'rich',   text: 'Earn 150 coins in one evening',  goal: 150, kind: 'earn',   reward: 50 },
  { id: 'perfect', text: 'Hook 2 Perfect bites',          goal: 2,   kind: 'perfect', reward: 45 },
  { id: 'seven',  text: 'Land 7 fish before dark',        goal: 7,   kind: 'catch',  reward: 80 },
];

export const TIPS = [
  'Hold to charge the cast. The sweet spot is rarely full power.',
  'Let the lure sink: deep water hides different fish.',
  'Nibbles are lies. Strike on the splash and the !',
  'Reel while the fish rests. Ease off while it runs.',
  'Lean with A and D against the run to spare the line.',
  'Mist and late light bring the rare ones up.',
  'The cat, Miso, judges every fish. Impress Miso.',
  'Aurum only rises at last light, for a Star Fly, far out.',
];
