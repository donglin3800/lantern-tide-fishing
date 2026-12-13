// The twelve fish of Lantern Tide, each tied to a depth band in the harbour.
// depth is 0 at the surface film and 1 down on the harbour floor; a bait
// hanging inside a fish's band is what draws it in. Rarity runs 1 (everyday)
// to 5 (the one the old hands talk about), and value is coins per kilogram.

export const SPECIES = [
  { id: 'sprat',    name: 'Silver Sprat',    depth: [0.02, 0.22], rarity: 1, value: 6,   kg: [0.08, 0.35], body: '#c8d6dd', belly: '#eef4f2', fin: '#8fb3bd', pattern: 'plain',   fight: 0.35, blurb: 'A harbour staple. Fries up crisp.' },
  { id: 'mackerel', name: 'Harbour Mackerel', depth: [0.08, 0.34], rarity: 1, value: 11,  kg: [0.3, 1.1],   body: '#4d7f96', belly: '#dfe9e4', fin: '#2e5468', pattern: 'bars',    fight: 0.55, blurb: 'Striped, quick, and always hungry.' },
  { id: 'perch',    name: 'Lantern Perch',   depth: [0.18, 0.45], rarity: 2, value: 17,  kg: [0.4, 1.8],   body: '#d99a4e', belly: '#f4dfae', fin: '#a86a2c', pattern: 'bars',    fight: 0.7,  blurb: 'Named for the glow along its flank at dusk.' },
  { id: 'bream',    name: 'Copper Bream',    depth: [0.3, 0.58],  rarity: 2, value: 21,  kg: [0.6, 2.6],   body: '#b4713f', belly: '#ecc9a0', fin: '#7e4a26', pattern: 'scales',  fight: 0.8,  blurb: 'Deep-bodied and stubborn on the line.' },
  { id: 'pike',     name: 'Reed Pike',       depth: [0.22, 0.5],  rarity: 3, value: 34,  kg: [1.2, 4.5],   body: '#5d7a4a', belly: '#d8e0b8', fin: '#3c5530', pattern: 'spots',   fight: 1.15, blurb: 'An ambush hunter from the weed beds.' },
  { id: 'trout',    name: 'Glass Trout',     depth: [0.35, 0.62], rarity: 3, value: 42,  kg: [0.8, 3.2],   body: '#7fa8b8', belly: '#f2e3d5', fin: '#c47b5a', pattern: 'spots',   fight: 1.0,  blurb: 'So clear you can count its heartbeats.' },
  { id: 'catfish',  name: 'Mud Catfish',     depth: [0.68, 0.98], rarity: 3, value: 38,  kg: [2.0, 8.0],   body: '#5a5e6e', belly: '#b9bcc4', fin: '#3a3e4c', pattern: 'whiskers', fight: 1.3, blurb: 'All whiskers and bad temper.' },
  { id: 'eel',      name: 'Ribbon Eel',      depth: [0.55, 0.9],  rarity: 3, value: 47,  kg: [0.9, 3.6],   body: '#3f6b5e', belly: '#a8c8b0', fin: '#2a4a40', pattern: 'ribbon',  fight: 1.2,  blurb: 'It ties the line in knots for fun.' },
  { id: 'koi',      name: 'Ember Koi',       depth: [0.12, 0.4],  rarity: 4, value: 95,  kg: [1.0, 4.0],   body: '#e8e2d4', belly: '#f7f2e4', fin: '#d96f3c', pattern: 'patches', fight: 0.9,  blurb: 'An escaped ornamental. The market pays silly money.' },
  { id: 'sturgeon', name: 'Old Sturgeon',    depth: [0.78, 1.0],  rarity: 4, value: 88,  kg: [5.0, 16.0],  body: '#6e6a5e', belly: '#cfc9b4', fin: '#4a463c', pattern: 'plates',  fight: 1.6,  blurb: 'Older than the pier. Treat it gently.' },
  { id: 'moonfish', name: 'Moonfish',        depth: [0.45, 0.75], rarity: 4, value: 120, kg: [1.5, 5.5],   body: '#a8b8d8', belly: '#eef0fa', fin: '#7186b0', pattern: 'disc',    fight: 1.1,  blurb: 'Round as a coin, bright as the moon.' },
  { id: 'levi',     name: 'The Harbour Leviathan', depth: [0.6, 1.0], rarity: 5, value: 260, kg: [9.0, 22.0], body: '#2e4a66', belly: '#7e9ab4', fin: '#1c3247', pattern: 'glow', fight: 2.1, blurb: 'One per generation. Maybe today is the day.' },
];

export const BAITS = [
  { id: 'worm',   name: 'Worm',        price: 0,  rareBoost: 0,    biteSpeed: 1.0,  note: 'Free, honest, wriggly.' },
  { id: 'shrimp', name: 'Shrimp',      price: 18, rareBoost: 0.35, biteSpeed: 1.35, note: 'Everything in the harbour loves shrimp.' },
  { id: 'glow',   name: 'Glow Lure',   price: 45, rareBoost: 0.8,  biteSpeed: 1.15, note: 'Shines in the deep water where the big ones wait.' },
  { id: 'corn',   name: 'Golden Corn', price: 90, rareBoost: 1.5,  biteSpeed: 1.6,  note: 'The tackle shop swears by it. So do the koi.' },
];

export const UPGRADES = [
  { id: 'rod',     name: 'Rod',     tiers: ['Bamboo Rod', 'Cane Rod', 'Carbon Rod', 'Harbourmaster Rod'], prices: [0, 40, 110, 240], note: 'Reels faster.' },
  { id: 'line',    name: 'Line',    tiers: ['Twine', 'Braided Line', 'Steel Leader', 'Dragon Silk'],        prices: [0, 35, 95, 210],  note: 'Higher strain limit.' },
  { id: 'lantern', name: 'Lantern', tiers: ['No Lantern', 'Oil Lantern', 'Storm Lantern', 'Moon Lantern'], prices: [0, 30, 80, 180],  note: 'Draws rare fish in.' },
];

// Pick a species whose depth band contains the bait, weighted so common fish
// dominate unless the bait and lantern are pulling rarities in.
export function speciesAtDepth(depth, rareBoost, rand) {
  const pool = SPECIES.filter((s) => depth >= s.depth[0] - 0.06 && depth <= s.depth[1] + 0.06);
  const list = pool.length ? pool : SPECIES;
  let total = 0;
  const weights = list.map((s) => {
    const base = Math.pow(0.42, s.rarity - 1);
    const w = base * (1 + rareBoost * (s.rarity - 1) * 0.9);
    total += w;
    return w;
  });
  let roll = rand() * total;
  for (let i = 0; i < list.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return list[i];
  }
  return list[list.length - 1];
}

export function rollWeight(species, rand) {
  const [lo, hi] = species.kg;
  // Skew toward the small end; a true monster should feel earned.
  const t = Math.pow(rand(), 1.6);
  return lo + (hi - lo) * t;
}

export function rarityStars(rarity) {
  return '★'.repeat(rarity) + '☆'.repeat(5 - rarity);
}

export function rarityWord(rarity) {
  return ['', 'Everyday', 'Uncommon', 'Fine', 'Rare', 'Legendary'][rarity] || '';
}
