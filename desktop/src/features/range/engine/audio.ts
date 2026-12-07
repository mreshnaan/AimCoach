// Gun and hit sounds from the weapon pack (silent when none is imported).
import { api } from '@/lib/api';

export class Sounds {
  private ctx = new AudioContext();
  private buffers = new Map<string, Promise<AudioBuffer | null>>();
  private master = this.ctx.createGain();
  private heads: string[] = [];
  private bodies: string[] = [];

  private spawnAt = 0;

  constructor(hitSounds: string[], private readonly spawnSound: string | null = null, volume = 0.5) {
    this.master.gain.value = volume;
    this.master.connect(this.ctx.destination);
    this.heads = hitSounds.filter((s) => s.startsWith('head'));
    this.bodies = hitSounds.filter((s) => s.startsWith('body'));
    for (const s of hitSounds) this.load(s);
    if (spawnSound) this.load(spawnSound);
  }

  /** A target appeared (once per burst of spawns). */
  spawn(): void {
    const now = this.ctx.currentTime;
    if (!this.spawnSound || now - this.spawnAt < 0.06) return;
    this.spawnAt = now;
    this.play(this.spawnSound, 0.45);
  }

  private load(name: string): Promise<AudioBuffer | null> {
    let b = this.buffers.get(name);
    if (!b) {
      b = api.weaponPackFile(`sounds/${name}`).then((buf) => this.ctx.decodeAudioData(buf)).catch(() => null);
      this.buffers.set(name, b);
    }
    return b;
  }

  preloadGun(id: string): void {
    void this.load(`${id}.ogg`);
  }

  private play(name: string, gain = 1): void {
    void this.load(name).then((buf) => {
      if (!buf) return;
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const g = this.ctx.createGain();
      g.gain.value = gain;
      src.connect(g).connect(this.master);
      src.start();
    });
  }

  shot(gunId: string): void {
    this.play(`${gunId}.ogg`, 0.7);
  }

  hit(head: boolean): void {
    const pool = head ? this.heads : this.bodies;
    if (pool.length) this.play(pool[Math.floor(Math.random() * pool.length)], 0.9);
  }

  close(): void {
    void this.ctx.close();
  }
}
