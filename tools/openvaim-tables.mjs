// Reads openvaim's game tables from its scripts: the recoil model ("game3", its default) per gun and the scoped
// sniper tables, damage by distance, armour, movement inaccuracy per gun, and the movement physics.
// They are object literals inside the game scripts; each is cut out and evaluated in an empty sandbox (with
// only the plain constants it names), so nothing else in the scripts runs.
import fs from 'node:fs';
import vm from 'node:vm';

const BACKSLASH = String.fromCharCode(92);

/** The bracketed literal that starts at `from` ({...} or [...]), skipping strings. */
function literalAt(text, from) {
  const open = text[from];
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let quote = null;
  for (let i = from; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === BACKSLASH) i++;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === open) depth++;
    else if (c === close && --depth === 0) return text.slice(from, i + 1);
  }
  return null;
}

/** The value assigned to `name` in a declaration list (`,name=...`): a number or a literal. */
function definition(text, name) {
  const at = text.search(new RegExp(`[,;{ ]${name.replace(/[$]/g, '[$]')}=(?!=)`));
  if (at < 0) return null;
  const start = at + name.length + 2;
  if (text[start] === '{' || text[start] === '[') return literalAt(text, start);
  const m = /^[-+.0-9e*/()]+/.exec(text.slice(start));
  return m ? m[0] : null;
}

/** Evaluates a literal; constants it names (numbers, small objects) are looked up in the same script. */
function evaluate(text, lit) {
  const ctx = Object.create(null);
  for (let tries = 0; tries < 12; tries++) {
    try {
      return vm.runInNewContext(`(${lit})`, ctx, { timeout: 1000 });
    } catch (e) {
      const name = /^(\S+) is not defined/.exec(e.message)?.[1];
      const def = name ? definition(text, name) : null;
      if (!def) throw e;
      ctx[name] = vm.runInNewContext(`(${def})`, ctx, { timeout: 1000 });
    }
  }
  throw new Error('too many names in a table');
}

/** Every literal assigned right after one of the `starts` patterns ("name={vandal:{rate:" style). */
function tablesIn(text, start) {
  const out = [];
  for (const m of text.matchAll(start)) {
    const lit = literalAt(text, m.index + m[1].length + 1);
    if (lit) out.push(evaluate(text, lit));
  }
  return out;
}

const isRecoil = (t) => t && Object.values(t).every((g) => g && g.errorPowers && g.pitch?.curve && g.yawDir);

/** Reads every table it can find; missing ones are null (an older openvaim). */
export function readGameTables(scripts) {
  const out = { recoil: null, scoped: {}, damage: null, armor: null, moveError: null, movement: null, eye: null };
  for (const file of scripts) {
    const text = fs.readFileSync(file, 'utf8');
    if (!out.recoil && text.includes('errorPowers') && text.includes('tapEff')) {
      const tables = tablesIn(text, /([A-Za-z0-9_$]{1,4})=\{([a-z]+):\{rate:/g).filter(isRecoil);
      out.recoil = tables.find((t) => t.vandal) ?? null;
      out.scoped = tables.find((t) => !t.vandal && t.operator) ?? {};
    }
    if (!out.damage && text.includes('startMeters')) out.damage = tablesIn(text, /([A-Za-z0-9_$]{1,4})=\{vandal:\[\{startMeters:/g)[0] ?? null;
    if (!out.armor && text.includes('absorb:')) out.armor = tablesIn(text, /([A-Za-z0-9_$]{1,4})=\{light:\{points:/g)[0] ?? null;
    if (!out.moveError && text.includes('walkDelay')) out.moveError = tablesIn(text, /([A-Za-z0-9_$]{1,4})=\{classic:\{move:/g)[0] ?? null;
    if (!out.movement && text.includes('aboveMaxDecay')) out.movement = tablesIn(text, /([A-Za-z0-9_$]{1,4})=\{base:\{accel:/g).find((k) => k.jump?.landSlow) ?? null;
    if (!out.eye) {
      const m = /eye:\{stand:([0-9.]+),crouch:([0-9.]+)\}/.exec(text);
      if (m) out.eye = { stand: Number(m[1]), crouch: Number(m[2]) };
    }
  }
  return out;
}
