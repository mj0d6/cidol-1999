/**
 * Pure (three-free) HDR pixel pass, so it can be unit-tested in Node.
 * 1) finds the sun (brightest compact region) -> azimuth/elevation in the image,
 * 2) clamps extreme radiance so the PMREM/LightProbe are not blown out and the
 *    sun is not counted twice (the scene already has a DirectionalLight sun).
 */
export interface HdrAnalysis {
  maxLuminance: number;
  clampedPixels: number;
  /** Azimuth in the equirect/reflection convention, radians: (u - 0.5) * 2π. NaN when no sun found. */
  sunAzimuth: number;
  /** Absolute elevation in radians (sign is ambiguous across loader flipY settings). NaN when no sun. */
  sunElevation: number;
}

export function analyseAndClampHdr(
  data: Uint16Array | Float32Array,
  width: number,
  height: number,
  opts: {
    cap: number;
    fromHalf?: (v: number) => number;
    toHalf?: (v: number) => number;
  }
): HdrAnalysis {
  const channels = Math.round(data.length / (width * height));
  const read = (v: number) => (opts.fromHalf ? opts.fromHalf(v) : v);
  const write = (v: number) => (opts.toHalf ? opts.toHalf(v) : v);
  if (channels < 3) {
    return { maxLuminance: 0, clampedPixels: 0, sunAzimuth: NaN, sunElevation: NaN };
  }

  let max = 0;
  for (let i = 0, n = width * height; i < n; i++) {
    const g = read(data[i * channels + 1]);
    if (g > max) max = g;
  }

  const sunThreshold = max * 0.5;
  const hasSun = max > 50; // a clear sun disc is far above sky radiance
  let sx = 0, sz = 0, sw = 0, sElev = 0;
  let clamped = 0;

  for (let y = 0; y < height; y++) {
    const elev = (0.5 - (y + 0.5) / height) * Math.PI;
    for (let x = 0; x < width; x++) {
      const base = (y * width + x) * channels;
      const g = read(data[base + 1]);
      if (hasSun && g >= sunThreshold) {
        const az = ((x + 0.5) / width - 0.5) * Math.PI * 2;
        sx += g * Math.cos(az);
        sz += g * Math.sin(az);
        sElev += g * Math.abs(elev);
        sw += g;
      }
      if (g > opts.cap) {
        const k = opts.cap / g;
        for (let c = 0; c < 3; c++) data[base + c] = write(read(data[base + c]) * k);
        clamped++;
      }
    }
  }

  return {
    maxLuminance: max,
    clampedPixels: clamped,
    sunAzimuth: sw > 0 ? Math.atan2(sz, sx) : NaN,
    sunElevation: sw > 0 ? sElev / sw : NaN,
  };
}
