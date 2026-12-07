// The guns on offer: the imported weapon pack (real models, sounds and recoil), else one built-in rifle.
import { api } from '@/lib/api';
import { lines, flat } from '@/features/range/engine/curve';
import { RIFLE_DAMAGE, type ArmorTable, type DamageTable } from '@/features/range/engine/damage';
import type { MoveErrorTable } from '@/features/range/engine/move/inaccuracy';
import type { Movement } from '@/features/range/engine/move/physics';
import type { GameGun } from '@/features/range/engine/recoil/game';
import type { Stability } from '@/features/range/engine/weapon';

export type GunModel = 'view' | 'world' | null;

export interface Gun {
  id: string;
  name: string;
  /** Fires while the button is held. */
  auto: boolean;
  /** The pack's model for it: the game's first-person file, its world model, or none (plain block gun). */
  model: GunModel;
  stability: Stability;
  /** The game's recoil table for this gun (and its scoped one, snipers); null = the older curve recoil. */
  recoil: GameGun | null;
  scoped: GameGun | null;
  /** Damage by distance and body part. */
  damage: DamageTable;
  /** Inaccuracy while moving (openvaim's per gun table); null = none. */
  moveError: MoveErrorTable | null;
  /** Run speed, metres per second. */
  runSpeed: number;
}

/** Range art from the pack (file names under range/ and sounds/). */
export interface RangeArt {
  sky: string | null;
  spawnSound: string | null;
  headshots: string[];
}

const NO_ART: RangeArt = { sky: null, spawnSound: null, headshots: [] };

/** Game-wide rules from the pack: movement physics, eye heights, armour. Null parts fall back to defaults. */
export interface Rules {
  movement: Movement | null;
  eye: { stand: number; crouch: number } | null;
  armor: ArmorTable | null;
}

const NO_RULES: Rules = { movement: null, eye: null, armor: null };

export interface Pack {
  guns: Gun[];
  rules: Rules;
  hitSounds: string[];
  range: RangeArt;
  /** False when no pack is imported (only the built-in rifle). */
  imported: boolean;
}

/** One click per shot in the game. */
const SEMI = new Set(['classic', 'shorty', 'sheriff', 'ghost', 'bucky', 'guardian', 'marshal', 'outlaw', 'operator']);
/** Shop order, roughly. */
const ORDER = ['vandal', 'phantom', 'spectre', 'stinger', 'bulldog', 'guardian', 'odin', 'ares', 'sheriff', 'ghost', 'classic',
  'frenzy', 'shorty', 'bucky', 'judge', 'marshal', 'outlaw', 'operator'];

export const BUILT_IN: Gun = {
  id: 'rifle', name: 'Rifle', auto: true, model: null,
  stability: {
    firingRatePerSecond: 9.75, magazineSize: 25, reloadSeconds: 2.5,
    errorCurve: lines([[0, 0.25], [1, 0.25], [5, 1.5], [25, 3]]), recoveryCurve: lines([[0, 0.025], [6, 0.375]]),
    pitchCurve: lines([[0, 0], [1, 0.6], [4, 3], [10, 8], [25, 11]]), yawCurve: lines([[0, 0], [6, 0], [25, 4]]),
    yawSwitch: { protectedBulletCount: 6, timeToSwitchSeconds: 0.6, baseSwitchChance: 0.1 },
    ads: null, pelletsPerShot: 1,
  },
  recoil: null, scoped: null, damage: RIFLE_DAMAGE, moveError: null, runSpeed: 5.4,
};

interface PackFile {
  guns: Record<string, {
    name: string; model: unknown; stability: Stability; runSpeed?: number;
    recoil?: GameGun | null; scoped?: GameGun | null; damage?: DamageTable | null; moveError?: MoveErrorTable | null;
  }>;
  rules?: Partial<Rules>;
  hitSounds?: string[];
  range?: Partial<RangeArt>;
}

/** Older packs (version 1) held converted models that newer imports remove: treat those as none. */
const modelOf = (m: unknown): GunModel => (m === 'view' || m === 'world' ? m : null);

export function parsePack(raw: unknown): Pack {
  const file = raw as PackFile | null;
  if (!file?.guns || Object.keys(file.guns).length === 0) return { guns: [BUILT_IN], rules: NO_RULES, hitSounds: [], range: NO_ART, imported: false };
  const rank = (id: string) => (ORDER.includes(id) ? ORDER.indexOf(id) : ORDER.length);
  const guns = Object.entries(file.guns)
    .map(([id, g]) => ({
      id, name: g.name, auto: !SEMI.has(id), model: modelOf(g.model), stability: { ...g.stability, errorCurve: g.stability.errorCurve ?? flat(0) },
      recoil: g.recoil ?? null, scoped: g.scoped ?? null, damage: g.damage ?? RIFLE_DAMAGE, moveError: g.moveError ?? null, runSpeed: g.runSpeed ?? 5.4,
    }))
    .sort((a, b) => rank(a.id) - rank(b.id));
  return { guns, rules: { ...NO_RULES, ...file.rules }, hitSounds: file.hitSounds ?? [], range: { ...NO_ART, ...file.range }, imported: true };
}

let cached: Promise<Pack> | null = null;

/** Loads the pack once. */
export function loadPack(): Promise<Pack> {
  cached ??= api.weaponPack().then(parsePack, () => parsePack(null));
  return cached;
}
