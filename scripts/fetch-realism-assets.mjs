#!/usr/bin/env node
/**
 * Downloads CC0 photographic assets from Poly Haven (https://polyhaven.com, public API,
 * no key, no subscription) into public/assets/realism and writes manifest.json.
 *
 *   node scripts/fetch-realism-assets.mjs            # download what is missing
 *   node scripts/fetch-realism-assets.mjs --soft     # never fail the build (use in "build")
 *   node scripts/fetch-realism-assets.mjs --force    # re-download everything
 *   node scripts/fetch-realism-assets.mjs --list     # only print what would be chosen
 *
 * Asset ids below are preferences. Each one is validated against the live Poly Haven
 * catalogue; if an id does not exist, the script picks the best catalogue match with the
 * regex for that role, and prints exactly what it chose. Roles with no match are simply
 * omitted from the manifest and the app keeps its existing look for them.
 * Every Poly Haven asset is CC0 (public domain): free for commercial use, no attribution.
 */
import { mkdir, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';

const API = (process.env.POLYHAVEN_API || 'https://api.polyhaven.com').replace(/\/$/, '');
const OUT = path.resolve(process.env.REALISM_OUT || 'public/assets/realism');
const args = new Set(process.argv.slice(2));
const SOFT = args.has('--soft');
const FORCE = args.has('--force');
const LIST_ONLY = args.has('--list');
const HEADERS = { 'User-Agent': 'cidol-1999-realism-fetch/1.0 (CC0 asset download for a 3D office tour)' };

// ------------------------------------------------------------------ configuration
const HDRI = {
  candidates: ['kloofendal_48d_partly_cloudy_puresky', 'qwantani_noon_puresky', 'qwantani_noon', 'sunflowers_puresky'],
  pattern: /puresky|noon|clear|sunny|day/i,
  exclude: /night|sunset|sunrise|dusk|dawn|studio|indoor|interior|overcast/i,
  res: ['1k', '2k'],
};
const TEXTURES = {
  floor:   { candidates: ['marble_01', 'large_floor_tiles_02', 'floor_tiles_06'], pattern: /marble|polished|large_floor_tiles|floor_tiles/i, exclude: /dirty|broken|damaged|old|rough|cracked|wet/i },
  wall:    { candidates: ['beige_wall_001', 'plaster_grey_04', 'painted_plaster_wall'], pattern: /limestone|travertine|beige_wall|painted_plaster|plaster/i, exclude: /broken|damaged|peeling|grunge|dirty|brick|moss/i },
  wood:    { candidates: ['dark_wood', 'wood_table_001', 'wood_cabinet_worn_long'], pattern: /walnut|dark_wood|wood_table|wood_veneer|wood_cabinet/i, exclude: /worn|rotten|burnt|weathered|rough/i },
  plaza:   { candidates: ['concrete_pavement', 'cobblestone_pavement', 'sandstone_blocks'], pattern: /paving|pavement|cobble|stone_tiles|sandstone/i, exclude: /broken|moss|wet|dirty|mud/i },
  ceiling: { candidates: ['white_plaster_02', 'plaster_white'], pattern: /white_plaster|plaster_wall|stucco|painted_plaster|concrete_wall/i, exclude: /broken|damaged|peeling|dirty/i },
};
const TEX_RES = ['1k', '2k'];
const MODEL_RES = '1k'; // keep GLB payload reasonable on mobile; textures inside are 1k
// role -> { hints in priority order, fallback pool regex, exclude }
const PLANT_POOL = /plant|palm|fern|monstera|pachira|ficus|rubber|calathea|strelitzia|bird_of_paradise|banana|areca|kentia/i;
const MODELS = {
  'reference-monstera':        { hints: [/monstera/i, /potted_plant/i], pool: PLANT_POOL },
  'reference-areca':           { hints: [/areca|kentia|palm/i, /fern/i], pool: PLANT_POOL },
  'reference-bird-of-paradise':{ hints: [/bird|strelitzia|banana|pachira/i], pool: PLANT_POOL },
  'potted-houseplant':         { hints: [/potted_plant|house_?plant/i], pool: PLANT_POOL },
  'garden-tree':               { hints: [/olive/i, /island_tree|tree_small|acacia|palm_tree|tree_0/i, /tree/i], pool: /tree/i, exclude: /dead|stump|trunk|log|snow|pine/i },
  'garden-shrub':              { hints: [/shrub|bush|hedge/i], pool: /shrub|bush|hedge|fern/i },
  'office-chair':              { hints: [/office_chair|swivel_chair|desk_chair/i], pool: /office|swivel|desk_chair/i, exclude: /garden|outdoor|stool|wheel_?chair/i },
  'lounge-sofa':               { hints: [/sofa|couch/i], pool: /sofa|couch/i, exclude: /outdoor|garden/i },
  'lounge-chair':              { hints: [/arm_?chair|lounge_chair|accent_chair/i], pool: /arm_?chair|lounge|accent/i, exclude: /garden|outdoor|office|wheel/i },
};

// ------------------------------------------------------------------ helpers
const log = (...a) => console.log('[realism]', ...a);
const warn = (...a) => console.warn('[realism][warn]', ...a);

async function getJson(url, tries = 3) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: HEADERS });
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
      return await r.json();
    } catch (e) { lastErr = e; await new Promise((res) => setTimeout(res, 600 * (i + 1))); }
  }
  throw lastErr;
}

async function download(url, dest) {
  if (!FORCE) {
    try { const s = await stat(dest); if (s.size > 0) return false; } catch { /* missing */ }
  }
  await mkdir(path.dirname(dest), { recursive: true });
  let lastErr;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: HEADERS });
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
      await writeFile(dest, Buffer.from(await r.arrayBuffer()));
      return true;
    } catch (e) { lastErr = e; await new Promise((res) => setTimeout(res, 800 * (i + 1))); }
  }
  throw lastErr;
}

function describe(id, meta) {
  return [id, meta?.name, ...(meta?.tags ?? []), ...(meta?.categories ?? [])].filter(Boolean).join(' ');
}
function popularity(meta) { return Number(meta?.download_count ?? 0); }

/** Prefer explicit ids that exist; otherwise the most downloaded catalogue match. */
function pickAsset(catalogue, { candidates = [], pattern, exclude, skip = new Set() }) {
  for (const id of candidates) if (catalogue[id] && !skip.has(id)) return id;
  const ids = Object.keys(catalogue)
    .filter((id) => !skip.has(id))
    .filter((id) => pattern?.test(describe(id, catalogue[id])) && !(exclude && exclude.test(describe(id, catalogue[id]))))
    .sort((a, b) => popularity(catalogue[b]) - popularity(catalogue[a]) || a.localeCompare(b));
  return ids[0] ?? null;
}

function pickModel(catalogue, cfg, used) {
  for (const hint of cfg.hints) {
    const id = pickAsset(catalogue, { pattern: hint, exclude: cfg.exclude, skip: used });
    if (id) return id;
  }
  return pickAsset(catalogue, { pattern: cfg.pool, exclude: cfg.exclude, skip: used });
}

const urlOf = (node, res, fmt) => node?.[res]?.[fmt]?.url ?? null;

// ------------------------------------------------------------------ main
async function main() {
  const manifest = { generated: new Date().toISOString(), source: 'Poly Haven (CC0)', textures: {}, models: {} };
  const [hdris, textures, models] = await Promise.all([
    getJson(`${API}/assets?t=hdris`),
    getJson(`${API}/assets?t=textures`),
    getJson(`${API}/assets?t=models`),
  ]);
  log(`catalogue: ${Object.keys(hdris).length} hdris, ${Object.keys(textures).length} textures, ${Object.keys(models).length} models`);

  // ---- HDRI
  const hdriId = pickAsset(hdris, HDRI);
  if (hdriId) {
    log('HDRI  ->', hdriId);
    if (!LIST_ONLY) {
      try {
        const files = await getJson(`${API}/files/${hdriId}`);
        const entry = { id: hdriId };
        for (const res of HDRI.res) {
          const u = urlOf(files.hdri, res, 'hdr');
          if (!u) continue;
          const rel = `hdri/${hdriId}_${res}.hdr`;
          await download(u, path.join(OUT, rel));
          entry[res] = rel;
        }
        if (entry['1k'] || entry['2k']) manifest.hdri = entry;
      } catch (e) { warn('HDRI failed:', e.message); }
    }
  } else warn('no HDRI matched; the procedural sky stays');

  // ---- textures
  for (const [role, cfg] of Object.entries(TEXTURES)) {
    const id = pickAsset(textures, cfg);
    if (!id) { warn(`texture ${role}: no match; procedural surface stays`); continue; }
    log(`TEX   ${role.padEnd(8)} ->`, id);
    if (LIST_ONLY) continue;
    try {
      const files = await getJson(`${API}/files/${id}`);
      const set = { id };
      for (const res of TEX_RES) {
        const maps = {};
        const want = [['diff', 'Diffuse'], ['nor', 'nor_gl'], ['rough', 'Rough'], ['ao', 'AO']];
        for (const [key, ph] of want) {
          const u = urlOf(files[ph], res, 'jpg');
          if (!u) continue;
          const rel = `textures/${role}/${id}_${res}_${key}.jpg`;
          await download(u, path.join(OUT, rel));
          maps[key] = rel;
        }
        // Many Poly Haven sets ship a packed ARM map (R=AO, G=roughness, B=metalness)
        // instead of separate Rough / AO files. three.js reads G for roughness and R for AO.
        if ((!maps.rough || !maps.ao) && files.arm) {
          const u = urlOf(files.arm, res, 'jpg');
          if (u) {
            const rel = `textures/${role}/${id}_${res}_arm.jpg`;
            await download(u, path.join(OUT, rel));
            if (!maps.rough) maps.rough = rel;
            if (!maps.ao) maps.ao = rel;
            set.packedArm = true;
          }
        }
        if (maps.diff) set[res] = maps;
      }
      if (set['1k'] || set['2k']) manifest.textures[role] = set;
    } catch (e) { warn(`texture ${role} failed:`, e.message); }
  }

  // ---- models
  const used = new Set();
  for (const [role, cfg] of Object.entries(MODELS)) {
    const id = pickModel(models, cfg, used);
    if (!id) { warn(`model ${role}: no match; existing model/procedural stays`); continue; }
    used.add(id);
    log(`MODEL ${role.padEnd(26)} ->`, id);
    if (LIST_ONLY) continue;
    try {
      const files = await getJson(`${API}/files/${id}`);
      const node = files.gltf?.[MODEL_RES]?.gltf ?? files.gltf?.['2k']?.gltf;
      if (!node?.url) throw new Error('no glTF download for this model');
      const dir = `models/${id}`;
      await download(node.url, path.join(OUT, dir, `${id}.gltf`));
      for (const [rel, inc] of Object.entries(node.include ?? {})) {
        await download(inc.url, path.join(OUT, dir, rel));
      }
      manifest.models[role] = { id, url: `${dir}/${id}.gltf` };
    } catch (e) { warn(`model ${role} failed:`, e.message); }
  }

  if (!LIST_ONLY) {
    await mkdir(OUT, { recursive: true });
    await writeFile(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
    const got = [manifest.hdri ? 1 : 0, Object.keys(manifest.textures).length, Object.keys(manifest.models).length];
    log(`manifest written: hdri=${got[0]} textures=${got[1]} models=${got[2]} -> ${OUT}`);
    if (!SOFT && got.every((n) => n === 0)) process.exit(1);
  }
}

main().catch((e) => {
  warn('fetch failed:', e.message);
  if (SOFT) { log('--soft: continuing; the site keeps its existing look'); process.exit(0); }
  process.exit(1);
});
