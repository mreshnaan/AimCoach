// One-time import of a weapon pack (gun table with recoil curves, gun models, textures, sounds) from a local
// openvaim-tauri checkout into the app's data folder. Nothing is copied into this repository.
//
// Usage: node tools/import-weapon-pack.mjs [path\to\openvaim-tauri]
// Output: %APPDATA%\local.aimcoach.desktop\weapon-pack\
//   weapons.json              { guns: { id: { name, runSpeed, hasAds, model, stability, recoil, scoped, damage, moveError } }, rules }
//                             stability: fire rate, magazine, reload, ADS; recoil/scoped: the game recoil model's tables;
//                             damage: by distance and body part; moveError: inaccuracy while moving;
//                             rules: movement physics, eye heights, armour
//   viewmodels\<id>.json/.bin the game's first-person gun files, unchanged (gun mesh, arms rig, animations)
//   models\<id>.json/.bin     the game's world model files, unchanged (only for guns with no first-person file)
//   textures\*.png|jpg, sounds\<id>.ogg, sounds\head-N.ogg, sounds\body-N.ogg, sounds\spawn.ogg
//   range\sky.jpg, range\headshot-*.png   (range art; listed under "range" in weapons.json)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { readGameTables } from './openvaim-tables.mjs';

const SOURCE = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, '..', '..', 'openvaim-tauri'));
const WEB = path.join(SOURCE, 'resources', 'web');
const ROOTS = ['base', 'site', 'studio'].map((d) => path.join(WEB, d));
const OUT = path.join(process.env.APPDATA ?? '.', 'local.aimcoach.desktop', 'weapon-pack');
const NAMES = {
  vandal: 'Vandal', phantom: 'Phantom', bulldog: 'Bulldog', guardian: 'Guardian', classic: 'Classic', sheriff: 'Sheriff',
  ghost: 'Ghost', frenzy: 'Frenzy', shorty: 'Shorty', spectre: 'Spectre', stinger: 'Stinger', bucky: 'Bucky', judge: 'Judge',
  marshal: 'Marshal', outlaw: 'Outlaw', operator: 'Operator', ares: 'Ares', odin: 'Odin',
};

/** First existing file among the roots, for a path relative to a root. */
const find = (...rel) => ROOTS.map((r) => path.join(r, ...rel)).find((p) => fs.existsSync(p)) ?? null;
const files = (dir) => ROOTS.flatMap((r) => (fs.existsSync(path.join(r, dir)) ? fs.readdirSync(path.join(r, dir)).map((f) => path.join(r, dir, f)) : []));

async function gunTable() {
  const js = files('js').filter((f) => f.endsWith('.js'));
  for (const file of js) {
    const text = fs.readFileSync(file, 'utf8');
    if (!text.includes('firingRatePerSecond') || !text.includes('pickerLabel')) continue;
    const mod = await import(pathToFileURL(file).href);
    const table = Object.values(mod).find((v) => v && typeof v === 'object' && v.vandal?.stability && v.classic?.stability);
    if (table) return table;
  }
  throw new Error('gun table not found in the game scripts');
}

/** First of the files that exists, newest site files first. */
const findFirst = (dir, names) =>
  ['site', 'base', 'studio'].flatMap((r) => names.map((n) => path.join(WEB, r, dir, n))).find((p) => fs.existsSync(p)) ?? null;

/** Copies a model's .json and .bin unchanged as `<kind>/<id>.json|.bin`, and the textures it names. */
function copyModel(kind, id, meta, textures) {
  const j = JSON.parse(fs.readFileSync(meta, 'utf8'));
  fs.copyFileSync(meta, path.join(OUT, kind, `${id}.json`));
  fs.copyFileSync(meta.replace(/\.json$/, '.bin'), path.join(OUT, kind, `${id}.bin`));
  for (const t of textures(j).filter(Boolean)) {
    const src = path.join(path.dirname(meta), t);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(OUT, 'textures', t));
  }
}

/** The first-person gun file (gun + arms rig + animations), else the world model. Returns which one was copied. */
function copyGunModel(id) {
  const view = findFirst('aim-viewmodel', [`${id}.json`, `default-${id}.json`]);
  if (view) {
    copyModel('viewmodels', id, view, (j) => [j.gun.texture, j.gun.normalTexture, j.gun.ormTexture, j.gun.emissiveTexture]);
    return 'view';
  }
  const world = findFirst('aim-weapons', [`${id}.json`]);
  if (world) {
    copyModel('models', id, world, (j) => j.parts.map((p) => p.texture));
    return 'world';
  }
  return null;
}

function copySounds(ids) {
  const media = files('media');
  const copy = (prefix, name) => {
    const src = media.find((f) => path.basename(f).startsWith(`${prefix}.`) && f.endsWith('.ogg'));
    if (src) fs.copyFileSync(src, path.join(OUT, 'sounds', name));
    return Boolean(src);
  };
  const guns = ids.filter((id) => copy(id, `${id}.ogg`));
  const hits = [];
  for (const kind of ['head', 'body']) for (let n = 1; n <= 4; n++) if (copy(`${kind}-${n}`, `${kind}-${n}.ogg`)) hits.push(`${kind}-${n}.ogg`);
  return { guns, hits };
}

/** Range art: the sky photo, the target spawn sound and the headshot burst sprites. */
function copyRange() {
  const out = { sky: null, spawnSound: null, headshots: [] };
  const sky = files(path.join('local', 'skies')).find((f) => /\.(jpe?g|png|webp)$/i.test(f));
  if (sky) fs.copyFileSync(sky, path.join(OUT, 'range', (out.sky = `sky${path.extname(sky).toLowerCase()}`)));
  const spawn = files(path.join('aim-audio', 'grid-targets')).find((f) => f.endsWith('.ogg'));
  if (spawn) fs.copyFileSync(spawn, path.join(OUT, 'sounds', (out.spawnSound = 'spawn.ogg')));
  for (const f of files(path.join('aim-impact', 'headshots')).filter((f) => f.endsWith('.png'))) {
    const name = `headshot-${path.basename(f)}`;
    fs.copyFileSync(f, path.join(OUT, 'range', name));
    out.headshots.push(name);
  }
  return out;
}

if (!fs.existsSync(WEB)) throw new Error(`no game files at ${WEB}`);
// start clean: older imports wrote converted models
fs.rmSync(path.join(OUT, 'models'), { recursive: true, force: true });
for (const d of ['models', 'viewmodels', 'textures', 'sounds', 'range']) fs.mkdirSync(path.join(OUT, d), { recursive: true });
const table = await gunTable();
const tables = readGameTables(files('js').filter((f) => f.endsWith('.js')));
if (!tables.recoil) console.warn('No game recoil tables found: guns use the older curve recoil.');
const guns = {};
for (const [id, g] of Object.entries(table)) {
  if (!g.canFire || !g.stability) continue;
  guns[id] = {
    name: NAMES[id] ?? id, runSpeed: g.baseRunSpeedMetersPerSecond, hasAds: g.hasAdsPose, model: copyGunModel(id), stability: g.stability,
    recoil: tables.recoil?.[id] ?? null, scoped: tables.scoped[id] ?? null,
    damage: tables.damage?.[id] ?? null, moveError: tables.moveError?.[id] ?? null,
  };
}
const sounds = copySounds(Object.keys(guns));
const range = copyRange();
fs.writeFileSync(path.join(OUT, 'weapons.json'), JSON.stringify({ version: 4, guns, rules: { movement: tables.movement, eye: tables.eye, armor: tables.armor }, hitSounds: sounds.hits, range }, null, 1));
const count = (kind) => Object.values(guns).filter((g) => g.model === kind).length;
console.log(`Imported ${Object.keys(guns).length} guns (${count('view')} first-person models, ${count('world')} world models, ${sounds.guns.length} with sounds) to ${OUT}`);
const has = (k) => Object.values(guns).filter((g) => g[k]).length;
console.log(`Tables: recoil ${has('recoil')} (scoped ${has('scoped')}), damage ${has('damage')}, movement error ${has('moveError')}; movement physics ${tables.movement ? 'yes' : 'no'}, armour ${tables.armor ? 'yes' : 'no'}`);
console.log(`Range: sky ${range.sky ?? 'none'}, spawn sound ${range.spawnSound ?? 'none'}, ${range.headshots.length} headshot sprites`);
