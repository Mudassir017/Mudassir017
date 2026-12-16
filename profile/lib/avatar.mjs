import fs from 'node:fs/promises';
import sharp from 'sharp';
import { createSeededRng } from './svg-utils.mjs';

/**
 * Converts profile photo into a 40x40 grid of shade indices:
 * -1 = empty/background square
 * 0..6 = 7 shades of the accent color (0 lightest, 6 darkest/richest)
 */
export async function buildAvatarGrid(avatarPath, size = 40) {
  try {
    await fs.access(avatarPath);
  } catch {
    return buildFallbackAvatarGrid(size);
  }

  try {
    const { data, info } = await sharp(avatarPath)
      .rotate()
      .resize(size, size, {
        fit: 'cover',
        position: sharp.strategy.attention,
      })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const luminances = new Float32Array(size * size);
    const saturations = new Float32Array(size * size);

    for (let i = 0; i < size * size; i += 1) {
      const r = data[i * info.channels];
      const g = data[i * info.channels + 1];
      const b = data[i * info.channels + 2];
      const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
      luminances[i] = lum;
      saturations[i] = sat;
    }

    // Estimate corner background brightness to carve out clean empty squares around silhouette/corners
    const cornerIndices = [
      0,
      1,
      size - 2,
      size - 1,
      size,
      size * 2 - 1,
      (size - 1) * size,
      size * size - 1,
    ];
    const avgCornerLum =
      cornerIndices.reduce((acc, idx) => acc + luminances[idx], 0) / cornerIndices.length;

    // Collect interior luminances for contrast-stretched quantization across 7 shades
    const activeValues = [];
    const center = (size - 1) / 2;

    const isEmptyCell = (x, y, idx) => {
      const dx = (x - center) / (size / 2);
      const dy = (y - center) / (size / 2);
      const dist = Math.sqrt(dx * dx + dy * dy);
      // Rounded-square frame mask on extreme outer corners
      if (Math.abs(dx) > 0.88 && Math.abs(dy) > 0.88 && dist > 1.24) {
        return true;
      }
      // If background corners are very bright/uniform, drop near-white background squares outside central face region
      const lum = luminances[idx];
      const sat = saturations[idx];
      if (avgCornerLum > 0.82 && lum > 0.91 && sat < 0.09 && dist > 0.65) {
        return true;
      }
      if (avgCornerLum < 0.14 && lum < 0.07 && dist > 0.92) {
        return true;
      }
      return false;
    };

    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const idx = y * size + x;
        if (!isEmptyCell(x, y, idx)) {
          activeValues.push(luminances[idx]);
        }
      }
    }

    const sorted = [...activeValues].sort((a, b) => a - b);
    const minLum = sorted[Math.floor(sorted.length * 0.03)] ?? 0.05;
    const maxLum = sorted[Math.floor(sorted.length * 0.97)] ?? 0.95;
    const span = Math.max(0.15, maxLum - minLum);

    const grid = [];
    for (let y = 0; y < size; y += 1) {
      const row = [];
      for (let x = 0; x < size; x += 1) {
        const idx = y * size + x;
        if (isEmptyCell(x, y, idx)) {
          row.push(-1);
          continue;
        }
        // Normalize and invert luminance so facial features/shadows stand out with richer accent shades
        const norm = Math.min(1, Math.max(0, (luminances[idx] - minLum) / span));
        const intensity = 1 - norm;
        const shade = Math.min(6, Math.max(0, Math.floor(intensity * 6.999)));
        row.push(shade);
      }
      grid.push(row);
    }

    return { grid, isFallback: false };
  } catch (err) {
    console.warn(`[render] Failed to process avatar image (${err.message}); using square placeholder.`);
    return buildFallbackAvatarGrid(size);
  }
}

export function buildFallbackAvatarGrid(size = 40) {
  const rng = createSeededRng('Mudassir017-avatar-fallback');
  const grid = [];
  const half = Math.ceil(size / 2);

  for (let y = 0; y < size; y += 1) {
    const row = new Array(size).fill(-1);
    for (let x = 0; x < half; x += 1) {
      const dx = (x - (size - 1) / 2) / (size / 2);
      const dy = (y - (size - 1) / 2) / (size / 2);
      const dist = Math.sqrt(dx * dx + dy * dy);

      let shade = -1;
      if (dist <= 0.92) {
        // Stylized avatar silhouette + symmetrical geometric pixel pattern
        const headDist = Math.sqrt(dx * dx + Math.pow((y - size * 0.36) / (size * 0.22), 2));
        const shoulders =
          y > size * 0.6 && Math.abs(dx) < 0.72 && Math.pow(dx / 0.72, 2) + Math.pow((y - size) / (size * 0.42), 2) < 1;

        if (headDist < 0.46 || shoulders) {
          shade = 4 + Math.floor(rng() * 3);
        } else if (rng() > 0.42) {
          shade = Math.floor(rng() * 3);
        }
      }
      row[x] = shade;
      row[size - 1 - x] = shade;
    }
    grid.push(row);
  }

  return { grid, isFallback: true };
}
