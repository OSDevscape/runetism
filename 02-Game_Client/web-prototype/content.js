// Art tables for the 0.19 content (new metals, trees, gems, combo runes, crops, monsters). Plain data, read by art.js and client.js.
export const NEW_METAL = { steel: 0xb8c4d0, cinder: 0xc2602a, gloom: 0x5a5a8a, emberite: 0xe8502a, voidsteel: 0x6a2a9a, starsteel: 0xe8e07a, dawnsteel: 0xffa860, aether: 0x7ae8ff };
export const NEW_ORE = Object.fromEntries(Object.entries(NEW_METAL).map(([k, v]) => [k + '_ore', v]));
export const NEW_TREE = { // trunk + three leaf colours, and the log colour
  bogwillow: { trunk: 0x4a5a3a, leaf: [0x5a7a4a, 0x6a8a58, 0x4a6a3c], log: '#6a7a50' }, emberbark: { trunk: 0x7a3a22, leaf: [0xb04a2a, 0xc85a30, 0x9a3a22], log: '#b04a2a' },
  gloomyew: { trunk: 0x2a2038, leaf: [0x3a2a5a, 0x4a3a6a, 0x2e2248], log: '#4a3a6a' }, starelm: { trunk: 0x8a8498, leaf: [0xc8c0e0, 0xd8d0f0, 0xb8b0d0], log: '#c8c0e0' },
  dawnbirch: { trunk: 0xd8c8a8, leaf: [0xffd890, 0xffe8a8, 0xf0c878], log: '#ffd890' } };
export const NEW_GEM = { moonstone: '#d8e8ff', sunstone: '#ffc030', starstone: '#fff088', voidstone: '#8a30d0', dawnstone: '#ffa0a0' };
export const NEW_ENCH_GEM = { moon: 'moonstone', sun: 'sunstone', star: 'starstone', void: 'voidstone', dawn: 'dawnstone' };
export const COMBO_COL = { mist: ['#cfe8f5', '#3a7bd8'], dust: ['#cfe8f5', '#8a6a3a'], mud: ['#3a7bd8', '#8a6a3a'], smoke: ['#cfe8f5', '#e8601c'], steam: ['#3a7bd8', '#e8601c'], lava: ['#8a6a3a', '#e8601c'] };
export const NEW_CROP = { marshcabbage: '#7ab86a', gloompumpkin: '#d98a3a', emberbeet: '#a02a4a', moonsquash: '#d8e8c0', firepepper: '#e8402a', starberry: '#f0e070', sunmelon: '#f0a830', voidlotus: '#9a50d0', dawnbloom: '#ff9aa8' };
export const SEED_TO_CROP = { seed_cabbage: 'marshcabbage', seed_pumpkin: 'gloompumpkin', seed_beet: 'emberbeet', seed_squash: 'moonsquash', seed_pepper: 'firepepper', seed_berry: 'starberry', seed_melon: 'sunmelon', seed_lotus: 'voidlotus', seed_bloom: 'dawnbloom' };
export const NEW_ROCK = { // base stone + fleck colours
  sand_pit: [0xdcc486, 0xf4e6b0],
  ...Object.fromEntries(Object.entries(NEW_METAL).map(([k, v]) => [k + '_rock', [0x6a6a70, v]])),
  moonstone_rock: [0x6a6a72, 0xd8e8ff], sunstone_rock: [0x6a6a72, 0xffc030], starstone_rock: [0x6a6a72, 0xfff088], voidstone_rock: [0x5a5a64, 0x8a30d0], dawnstone_rock: [0x6a6a72, 0xffa0a0] };
// monsters: kind = body shape; col = body colour; eye = eye glow; s = scale
export const MON_ART = {
  reed_hopper: { kind: 'hopper', col: 0x6a9a4a, eye: 0xffe040, s: 0.9 }, thorn_wolf: { kind: 'beast', col: 0x6a6a60, eye: 0xffa020, s: 0.95 }, cinder_imp: { kind: 'imp', col: 0xb04020, eye: 0xffe060, s: 0.9 },
  basin_bandit: { kind: 'humanoid', col: 0x5a4a3a, eye: 0x202020, s: 1.0 }, hollow_ghoul: { kind: 'humanoid', col: 0x7a8a6a, eye: 0xff4040, s: 1.05 }, ridge_ogre: { kind: 'giant', col: 0x7a8a5a, eye: 0xff4040, s: 1.2 },
  barrow_wight: { kind: 'ghost', col: 0x8aa0a8, eye: 0x80ffff, s: 1.05 }, iron_revenant: { kind: 'humanoid', col: 0x6a707a, eye: 0xff6030, s: 1.1 }, pale_stalker: { kind: 'beast', col: 0xcfd0d8, eye: 0xff2020, s: 1.1 },
  cinder_drake: { kind: 'drake', col: 0xc04a20, eye: 0xffe060, s: 1.2 }, frost_banshee: { kind: 'ghost', col: 0xa8d8f0, eye: 0xffffff, s: 1.1 }, blight_hound: { kind: 'beast', col: 0x4a5a2a, eye: 0xa0ff30, s: 1.15 },
  obsidian_guard: { kind: 'giant', col: 0x2a2a38, eye: 0xff5020, s: 1.25 }, crypt_lord: { kind: 'humanoid', col: 0x4a2a5a, eye: 0xd080ff, s: 1.25 }, storm_harpy: { kind: 'bird', col: 0x5a7aa8, eye: 0xffff60, s: 1.2 },
  magma_beast: { kind: 'giant', col: 0x8a2a10, eye: 0xffd040, s: 1.4 }, dusk_reaper: { kind: 'ghost', col: 0x2a2038, eye: 0xff4060, s: 1.3 }, bone_colossus: { kind: 'giant', col: 0xe0d8c0, eye: 0xff4040, s: 1.6 },
  star_phantom: { kind: 'ghost', col: 0xf0e8a0, eye: 0xffffff, s: 1.3 }, dread_knight: { kind: 'humanoid', col: 0x2a2a30, eye: 0xff2020, s: 1.35 }, abyss_serpent: { kind: 'drake', col: 0x1a4a5a, eye: 0x40ffe0, s: 1.5 },
  elder_wraith: { kind: 'ghost', col: 0x6a3a8a, eye: 0xffffff, s: 1.5 }, hollow_king: { kind: 'humanoid', col: 0x3a1a4a, eye: 0xff40ff, s: 2.0 } };

// ---- 0.20: cloth robes, monster hides, fish and dishes
export const CLOTH_COL = { linen: 0xe8e0c8, wool: 0xd8c8a8, cotton: 0xf0f0f4, spidersilk: 0xc8c8d8, wraithcloth: 0x5a8aa0, emberweave: 0xd05a2a, frostsilk: 0xa8d8f0, stormsilk: 0x5a7ac0, duskweave: 0x3a2a58, starweave: 0xf0e8a0 };
export const HIDE_COL = { wolf_hide: '#7a7a72', ogre_hide: '#7a8a5a', stalker_hide: '#d0d0d8', drake_hide: '#b04a20', hound_hide: '#5a6a30', harpy_hide: '#5a7aa8', magma_hide: '#8a3a18', serpent_hide: '#1a4a5a' };
export const HIDE_ARMOR = { steel: 0x7a7a72, cinder: 0x7a8a5a, gloom: 0xd0d0d8, emberite: 0xb04a20, voidsteel: 0x5a6a30, starsteel: 0x5a7aa8, dawnsteel: 0x8a3a18, aether: 0x1a4a5a };
export const FISH_COL = { carp: ['#8a9a5a', '#c0c890'], eel: ['#4a5a4a', '#8a9a7a'], bass: ['#5a7a6a', '#b0c8b0'], lobster: ['#b04a3a', '#e08a70'], swordfish: ['#5a7a9a', '#a8c0d8'], shark: ['#6a7a88', '#c8d0d8'], manta: ['#3a4a6a', '#98a8c8'], lanternfish: ['#3a6a8a', '#ffe890'] };
export const DISH_COL = { carp_wrap: ['plate', '#7ab86a'], pumpkin_soup: ['bowl', '#d98a3a'], eel_pie: ['pie', '#c8a060'], bass_plate: ['plate', '#a02a4a'], squash_mash: ['bowl', '#d8e8c0'], lobster_roll: ['plate', '#d05a40'], swordfish_steak: ['plate', '#e08040'],
  berry_tart: ['pie', '#d0c040'], shark_curry: ['bowl', '#d09a20'], lotus_tea: ['bowl', '#9a50d0'], manta_feast: ['plate', '#6a8ac0'], bloom_cake: ['pie', '#ff9aa8'], lantern_platter: ['plate', '#ffe890'] };

// ---- 0.21: skill capes and skilling pets
export const CAPE_COL = { blade: 0xc03030, might: 0xd07030, guard: 0x3060c0, ranged: 0x30a050, magic: 0x6040d0, vigor: 0xd04080, prayer: 0xf0f0f0, mining: 0x8a6a4a, woodcutting: 0x3a8a3a, fishing: 0x3a8ac0, smithing: 0x808890,
  cooking: 0xe0a040, firemaking: 0xff6020, farming: 0x70b040, slayer: 0x404048, fletching: 0xa0c040, crafting: 0xc060a0, runecrafting: 0xa070e0, maxed: 0xe3b341 };
export const capeColour = (id) => CAPE_COL[id.replace(/_cape$/, '')] ?? 0xaaaaaa;
Object.assign(MON_ART, {
  pet_rocky: { kind: 'giant', col: 0x8a7a68, eye: 0xffe060, s: 0.3 }, pet_beaver: { kind: 'beast', col: 0x8a5a36, eye: 0x202020, s: 0.4 }, pet_heron: { kind: 'bird', col: 0xb8c8d8, eye: 0x202020, s: 0.4 },
  pet_chick: { kind: 'bird', col: 0xffe070, eye: 0x202020, s: 0.3 }, pet_ember_sprite: { kind: 'ghost', col: 0xff7a20, eye: 0xffffff, s: 0.3 }, pet_sprout: { kind: 'hopper', col: 0x5fb040, eye: 0x202020, s: 0.45 },
  pet_anvil_imp: { kind: 'imp', col: 0x6a707a, eye: 0xffa040, s: 0.45 }, pet_owlet: { kind: 'bird', col: 0xa08060, eye: 0xffe040, s: 0.35 }, pet_stitch: { kind: 'hopper', col: 0xc060a0, eye: 0xffffff, s: 0.45 },
  pet_rune_wisp: { kind: 'ghost', col: 0xa070e0, eye: 0xffffff, s: 0.28 }, pet_halo: { kind: 'ghost', col: 0xf8f4e0, eye: 0x6090ff, s: 0.28 }, pet_skullbat: { kind: 'imp', col: 0x404048, eye: 0xff4040, s: 0.4 } });
