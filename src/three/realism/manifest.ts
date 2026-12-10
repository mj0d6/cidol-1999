/**
 * Manifest written by scripts/fetch-realism-assets.mjs into
 * public/assets/realism/manifest.json. Every consumer treats a missing
 * manifest / missing entry as "keep the existing procedural look".
 */
export interface RealismTextureSet {
  id: string;
  /** Paths are relative to /assets/realism/. Keys: diff, nor, rough, ao. */
  '1k'?: Partial<Record<'diff' | 'nor' | 'rough' | 'ao', string>>;
  '2k'?: Partial<Record<'diff' | 'nor' | 'rough' | 'ao', string>>;
  /** true when `rough` / `ao` are the packed "arm" map (R=AO, G=rough, B=metal). */
  packedArm?: boolean;
}
export interface RealismModel {
  id: string;
  /** Path to the .gltf, relative to /assets/realism/. */
  url: string;
}
export interface RealismManifest {
  generated?: string;
  hdri?: { id: string; '1k'?: string; '2k'?: string };
  textures?: Partial<Record<'floor' | 'wall' | 'wood' | 'plaza' | 'ceiling', RealismTextureSet>>;
  models?: Record<string, RealismModel>;
}

export const REALISM_BASE = '/assets/realism/';

/** Add ?realism=0 to the page URL to disable every realism upgrade (A/B comparison, rollback). */
export function realismEnabled(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('realism') !== '0';
  } catch {
    return true;
  }
}

let cached: Promise<RealismManifest | null> | null = null;
export function loadRealismManifest(): Promise<RealismManifest | null> {
  if (!cached) {
    cached = fetch(REALISM_BASE + 'manifest.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? (r.json() as Promise<RealismManifest>) : null))
      .catch(() => null);
  }
  return cached;
}
