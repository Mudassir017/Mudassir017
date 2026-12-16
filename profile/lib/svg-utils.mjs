import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import * as simpleIcons from 'simple-icons';
import subsetFont from 'subset-font';

const require = createRequire(import.meta.url);
const FONTSOURCE_DIR = path.dirname(require.resolve('@fontsource/jetbrains-mono/package.json'));

const FONT_FILE_REGULAR = path.join(FONTSOURCE_DIR, 'files', 'jetbrains-mono-latin-400-normal.woff2');
const FONT_FILE_BOLD = path.join(FONTSOURCE_DIR, 'files', 'jetbrains-mono-latin-700-normal.woff2');

let cachedRegularBuffer = null;
let cachedBoldBuffer = null;

async function loadFontBuffers() {
  if (!cachedRegularBuffer) {
    cachedRegularBuffer = await fs.readFile(FONT_FILE_REGULAR);
  }
  if (!cachedBoldBuffer) {
    cachedBoldBuffer = await fs.readFile(FONT_FILE_BOLD);
  }
  return { regular: cachedRegularBuffer, bold: cachedBoldBuffer };
}

export function escapeXml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function shortHash(input, length = 7) {
  return crypto.createHash('sha256').update(String(input)).digest('hex').slice(0, length);
}

export function createSeededRng(seedInput) {
  let h = 2166136261 >>> 0;
  const str = String(seedInput);
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function wrapText(text, maxCharsPerLine, maxLines = 3) {
  const words = String(text ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) {
        // Consume remaining words for last line and truncate if needed
        const rest = words.slice(words.indexOf(word)).join(' ');
        if (rest.length > maxCharsPerLine) {
          lines.push(`${rest.slice(0, Math.max(1, maxCharsPerLine - 3)).trimEnd()}...`);
        } else {
          lines.push(rest);
        }
        return lines;
      }
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

export function formatNumber(num) {
  const n = Number(num) || 0;
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 10000) return `${(n / 1000).toFixed(1)}k`;
  return n.toLocaleString('en-US');
}

export async function buildEmbeddedFontCss(textContent) {
  const { regular, bold } = await loadFontBuffers();
  const uniqueChars = Array.from(
    new Set(`${textContent}ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,:-_/+()->@#%&*!?[]{}'"`)
  ).join('');

  const [subRegular, subBold] = await Promise.all([
    subsetFont(regular, uniqueChars, { targetFormat: 'woff2' }),
    subsetFont(bold, uniqueChars, { targetFormat: 'woff2' }),
  ]);

  const b64Regular = Buffer.from(subRegular).toString('base64');
  const b64Bold = Buffer.from(subBold).toString('base64');

  return `
@font-face {
  font-family: 'JetBrains Mono';
  font-style: normal;
  font-weight: 400;
  src: url('data:font/woff2;base64,${b64Regular}') format('woff2');
}
@font-face {
  font-family: 'JetBrains Mono';
  font-style: normal;
  font-weight: 700;
  src: url('data:font/woff2;base64,${b64Bold}') format('woff2');
}`;
}

const SIMPLE_ICON_BY_SLUG = new Map();
for (const value of Object.values(simpleIcons)) {
  if (value && typeof value === 'object' && value.slug && value.path) {
    SIMPLE_ICON_BY_SLUG.set(value.slug, value);
  }
}

// Minimal 24x24 line icons when a logo is unavailable in simple-icons
const MINIMAL_LINE_ICONS = {
  jdbc: {
    mode: 'stroke',
    elements: `<ellipse cx="12" cy="6" rx="7" ry="2.6"/><path d="M5 6v6c0 1.44 3.13 2.6 7 2.6s7-1.16 7-2.6V6"/><path d="M5 12v6c0 1.44 3.13 2.6 7 2.6s7-1.16 7-2.6v-6"/><path d="M9 11.5h6M9 17.5h6"/>`,
  },
  servlets: {
    mode: 'stroke',
    elements: `<rect x="4" y="4" width="16" height="6" rx="1.5"/><rect x="4" y="14" width="16" height="6" rx="1.5"/><path d="M8 7h.01M8 17h.01M12 10v4"/>`,
  },
  jsp: {
    mode: 'stroke',
    elements: `<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9 9l-2.5 3L9 15M15 9l2.5 3-2.5 3M13 8.5l-2 7"/>`,
  },
  linkedin: {
    mode: 'fill',
    elements: `<path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/>`,
  },
  email: {
    mode: 'stroke',
    elements: `<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>`,
  },
};

export function renderIconSvg(slug, { x = 0, y = 0, size = 24, color = '#1E0B0C' } = {}) {
  const icon = SIMPLE_ICON_BY_SLUG.get(slug);
  const scale = size / 24;
  if (icon) {
    return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})"><path d="${icon.path}" fill="${escapeXml(color)}"/></g>`;
  }

  const custom = MINIMAL_LINE_ICONS[slug] || MINIMAL_LINE_ICONS.email;
  if (custom.mode === 'fill') {
    return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})" fill="${escapeXml(color)}">${custom.elements}</g>`;
  }
  return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})" fill="none" stroke="${escapeXml(color)}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${custom.elements}</g>`;
}

export async function wrapSvgDocument({
  width,
  height,
  title,
  theme,
  cardRadius = 14,
  css = '',
  defs = '',
  body,
  plainTextForFontSubset = '',
}) {
  const fontCss = await buildEmbeddedFontCss(`${title} ${plainTextForFontSubset}`);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(title)}">
  <title>${escapeXml(title)}</title>
  <defs>
    ${defs}
    <style>
      ${fontCss}
      svg {
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      }
      .t-primary { fill: ${theme.textPrimary}; }
      .t-secondary { fill: ${theme.textSecondary}; }
      .t-accent { fill: ${theme.accent}; }
      .sq {
        transform-box: fill-box;
        transform-origin: center;
      }
      ${css}
      @media (prefers-reduced-motion: reduce) {
        * {
          animation: none !important;
          transition: none !important;
        }
      }
    </style>
  </defs>
  <rect x="0.75" y="0.75" width="${width - 1.5}" height="${height - 1.5}" rx="${cardRadius}" fill="${theme.background}" stroke="${theme.border}" stroke-width="1.5"/>
  ${body}
</svg>
`;
}

// 5x7 pixel font bitmaps (each row is 5 bits, top to bottom)
const PIXEL_FONT_5X7 = {
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

export function renderPixelTextMatrix(text) {
  const chars = String(text || 'NEZAMUL').toUpperCase().split('');
  const height = 7;
  const rows = Array.from({ length: height }, () => []);

  chars.forEach((ch, idx) => {
    const glyph = PIXEL_FONT_5X7[ch] || PIXEL_FONT_5X7[' '];
    for (let r = 0; r < height; r += 1) {
      for (let c = 0; c < 5; c += 1) {
        rows[r].push(glyph[r][c] === '1' ? 1 : 0);
      }
      if (idx < chars.length - 1) {
        rows[r].push(0); // 1-column letter spacing
      }
    }
  });

  return rows;
}
