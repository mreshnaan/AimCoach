// Reads openvaim's game recoil tables (the "game" model it runs by default: per gun spray curves, decay,
// spread power, yaw switching, tap banking, camera follow and pop; plus the scoped tables for snipers).
// They are plain object literals inside a game script; each is cut out and evaluated in an empty sandbox,
// so nothing else in the script runs.
import fs from 'node:fs';
import vm from 'node:vm';

/** The object literal that starts at `from` (balanced braces, skipping strings). */
function literalAt(text, from) {
  let depth = 0;
  let quote = null;
  for (let i = from; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === String.fromCharCode(92)) i++;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return text.slice(from, i + 1);
  }
  return null;
}

/** A recoil table: guns keyed by id, each with the game model's fields. */
const isTable = (t) => t && typeof t === 'object' && Object.values(t).every((g) => g && g.errorPowers && g.pitch?.curve && g.yawDir);

/**
 * Finds the recoil tables in the given scripts: `game` (every gun) and `scoped` (snipers when scoped).
 * Returns null when the scripts have none (an older openvaim).
 */
export function readRecoilTables(scripts) {
  const start = /([A-Za-z0-9_$]{1,4})=\{([a-z]+):\{rate:/g;
  for (const file of scripts) {
    const text = fs.readFileSync(file, 'utf8');
    if (!text.includes('errorPowers') || !text.includes('tapEff')) continue;
    const tables = [];
    for (const m of text.matchAll(start)) {
      const lit = literalAt(text, m.index + m[1].length + 1);
      if (!lit) continue;
      const table = vm.runInNewContext(`(${lit})`, Object.create(null), { timeout: 1000 });
      if (isTable(table)) tables.push(table);
    }
    const game = tables.find((t) => t.vandal);
    const scoped = tables.find((t) => !t.vandal && t.operator);
    if (game) return { game, scoped: scoped ?? {} };
  }
  return null;
}
