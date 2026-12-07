// One-time import of a weapon pack (gun table with recoil curves, gun models, textures, sounds) from a local
// openvaim-tauri checkout into the app's data folder. Nothing is copied into this repository.
//
// Usage: node tools/import-weapon-pack.mjs [path\to\openvaim-tauri]
// Output: %APPDATA%\local.aimcoach.desktop\weapon-pack\
//   weapons.json            { guns: { id: { name, runSpeed, hasAds, stability } } }
//   models\<id>.json/.bin   parts with planar float32 positions (cm, Z-up, +X forward), normals, uvs, uint32 indices
//   textures\*.png|jpg, sounds\<id>.ogg, sounds\head-N.ogg, sounds\body-N.ogg, sounds\spawn.ogg
//   range\sky.jpg, range\headshot-*.png   (range art; listed under "range" in weapons.json)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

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

/** World model (int16 positions, int16 normals, uint16 uvs, uint16 indices) -> float parts. */
function worldModel(id) {
  const meta = find('aim-weapons', `${id}.json`);
  if (!meta) return null;
  const j = JSON.parse(fs.readFileSync(meta, 'utf8'));
  const b = fs.readFileSync(meta.replace(/\.json$/, '.bin'));
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const parts = j.parts.filter((p) => p.texture).map((p) => ({
    name: p.name, texture: p.texture,
    pos: Float32Array.from({ length: p.verts * 3 }, (_, i) => dv.getInt16(p.pos + i * 2, true) / j.posScale),
    nrm: Float32Array.from({ length: p.verts * 3 }, (_, i) => dv.getInt16(p.nrm + i * 2, true) / 32767),
    uv: Float32Array.from({ length: p.verts * 2 }, (_, i) => (dv.getUint16(p.uv + i * 2, true) / 65535) * j.uvMax),
    idx: Uint32Array.from({ length: p.tris * 3 }, (_, i) => dv.getUint16(p.idx + i * 2, true)),
  }));
  return parts;
}

/** First-person model (only the gun part, bind pose): planar float32 pos, nrm, uv, 8 skin bytes, uint16 indices. */
function viewModel(file) {
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  const b = fs.readFileSync(file.replace(/\.json$/, '.bin'));
  const [start] = j.offsets['gun.mesh'];
  const { verts: V, tris: T, texture } = j.gun;
  const f32 = (off, n) => new Float32Array(b.buffer.slice(b.byteOffset + start + off, b.byteOffset + start + off + n * 4));
  const dv = new DataView(b.buffer, b.byteOffset + start);
  const idx = Uint32Array.from({ length: T * 3 }, (_, i) => dv.getUint16(V * 40 + i * 2, true));
  const tex = find('aim-viewmodel', texture) ? texture : null;
  return [{ name: 'gun', texture: tex, pos: f32(0, V * 3), nrm: f32(V * 12, V * 3), uv: f32(V * 24, V * 2), idx }];
}

function saveModel(id, parts) {
  const chunks = [];
  let offset = 0;
  const meta = parts.map((p) => {
    const entry = { name: p.name, texture: p.texture, verts: p.pos.length / 3, tris: p.idx.length / 3 };
    for (const key of ['pos', 'nrm', 'uv', 'idx']) {
      entry[key] = offset;
      chunks.push(Buffer.from(p[key].buffer, p[key].byteOffset, p[key].byteLength));
      offset += p[key].byteLength;
    }
    return entry;
  });
  fs.writeFileSync(path.join(OUT, 'models', `${id}.bin`), Buffer.concat(chunks));
  fs.writeFileSync(path.join(OUT, 'models', `${id}.json`), JSON.stringify({ units: 'cm', up: 'z', forward: 'x', parts: meta }));
  for (const p of parts) {
    const src = p.texture && (find('aim-viewmodel', p.texture) ?? find('aim-weapons', p.texture));
    if (src) fs.copyFileSync(src, path.join(OUT, 'textures', p.texture));
  }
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
for (const d of ['models', 'textures', 'sounds', 'range']) fs.mkdirSync(path.join(OUT, d), { recursive: true });
const table = await gunTable();
const guns = {};
for (const [id, g] of Object.entries(table)) {
  if (!g.canFire || !g.stability) continue;
  const vm = find('aim-viewmodel', `default-${id}.json`);
  const parts = worldModel(id) ?? (vm ? viewModel(vm) : null);
  if (parts) saveModel(id, parts);
  guns[id] = { name: NAMES[id] ?? id, runSpeed: g.baseRunSpeedMetersPerSecond, hasAds: g.hasAdsPose, model: Boolean(parts), stability: g.stability };
}
const sounds = copySounds(Object.keys(guns));
const range = copyRange();
fs.writeFileSync(path.join(OUT, 'weapons.json'), JSON.stringify({ version: 1, guns, hitSounds: sounds.hits, range }, null, 1));
console.log(`Imported ${Object.keys(guns).length} guns (${Object.values(guns).filter((g) => g.model).length} with models, ${sounds.guns.length} with sounds) to ${OUT}`);
console.log(`Range: sky ${range.sky ?? 'none'}, spawn sound ${range.spawnSound ?? 'none'}, ${range.headshots.length} headshot sprites`);
