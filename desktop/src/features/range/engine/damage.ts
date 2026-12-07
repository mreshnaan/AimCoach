// Damage as openvaim does it: each gun's damage by distance band and body part, and armour that soaks a share
// of each hit until its points run out. Health is 100.

export type Zone = 'head' | 'body' | 'legs';

/** One distance band of a gun's damage table. */
export interface Band { startMeters: number; endMeters: number; head: number; body: number; legs: number }
export type DamageTable = Band[];

export interface ArmorKind { points: number; absorb: number; pool: number }
export type ArmorTable = Record<string, ArmorKind>;

export const HEALTH = 100;

/** For the built-in rifle (no pack): a rifle that one-taps the head. */
export const RIFLE_DAMAGE: DamageTable = [{ startMeters: 0, endMeters: 50, head: 160, body: 40, legs: 34 }];
export const HEAVY: ArmorKind = { points: 50, absorb: 0.66, pool: 0 };

/** Damage of one bullet hitting `zone` from `meters` away (the last band covers anything farther). */
export function damageAt(table: DamageTable, zone: Zone, meters: number): number {
  const band = table.find((b) => meters < b.endMeters) ?? table[table.length - 1];
  return band[zone];
}

/** A target's health and armour. */
export interface Vitals { health: number; armor: number }

export const fresh = (armor: ArmorKind | null): Vitals => ({ health: HEALTH, armor: armor?.points ?? 0 });

/** Applies `amount` damage: armour soaks its share first. Returns the damage dealt. */
export function hurt(v: Vitals, kind: ArmorKind | null, amount: number): number {
  if (!(amount > 0) || v.health <= 0) return 0;
  const soaked = kind && v.armor > 0 ? Math.min(v.armor, amount * kind.absorb) : 0;
  const taken = Math.min(v.health, amount - soaked);
  v.armor -= soaked;
  v.health -= taken;
  return soaked + taken;
}

/** Target tags for bot hit volumes. */
export const TAG = { body: 0, head: 1, legs: 2 } as const;
export const zoneOf = (tag: number): Zone => (tag === TAG.head ? 'head' : tag === TAG.legs ? 'legs' : 'body');
