import {
  createSeededRng,
  escapeXml,
  formatNumber,
  renderIconSvg,
  renderPixelTextMatrix,
  shortHash,
  wrapText,
} from './svg-utils.mjs';

function sampleBadge(theme, x, y) {
  return `
    <g transform="translate(${x}, ${y})">
      <rect x="0" y="0" width="96" height="22" rx="5" fill="${theme.surface}" stroke="${theme.border}" stroke-width="1"/>
      <rect x="7" y="7" width="8" height="8" rx="2" fill="${theme.shades[3]}"/>
      <text x="21" y="15" font-size="10.5" font-weight="700" class="t-secondary">Sample data</text>
    </g>
  `;
}

function sectionHeader(theme, title, rightText, y = 36, width = 1280) {
  const squares = [0, 1, 2, 3].map((i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const fill = i === 3 ? theme.accent : theme.shades[i + 1] || theme.shades[1];
    return `<rect x="${34 + col * 8}" y="${y - 14 + row * 8}" width="6" height="6" rx="1.5" fill="${fill}"/>`;
  });

  return `
    ${squares.join('')}
    <text x="58" y="${y - 1}" font-size="14" font-weight="700" letter-spacing="1" class="t-primary">${escapeXml(title)}</text>
    ${
      rightText
        ? `<text x="${width - 34}" y="${y - 1}" text-anchor="end" font-size="11.5" class="t-secondary">${escapeXml(rightText)}</text>`
        : ''
    }
    <line x1="34" y1="${y + 16}" x2="${width - 34}" y2="${y + 16}" stroke="${theme.border}" stroke-width="1"/>
  `;
}

function contributionLegend(theme, x, y) {
  const boxes = theme.shades
    .map(
      (shade, idx) =>
        `<rect x="${x + 34 + idx * 15}" y="${y - 10}" width="11" height="11" rx="2.5" fill="${shade}"/>`
    )
    .join('');

  return `
    <text x="${x}" y="${y}" font-size="10.5" class="t-secondary">Less</text>
    ${boxes}
    <text x="${x + 114}" y="${y}" font-size="10.5" class="t-secondary">More</text>
  `;
}

function allocateHundredSquares(languages) {
  const top = (languages || []).slice(0, 5).filter((l) => (l.percentage || 0) > 0);
  if (top.length === 0) return [];

  const totalPct = top.reduce((s, l) => s + l.percentage, 0);
  const raw = top.map((l) => {
    const exact = (l.percentage / totalPct) * 100;
    const floorVal = Math.floor(exact);
    return {
      name: l.name,
      percentage: Number(((l.percentage / totalPct) * 100).toFixed(1)),
      count: floorVal,
      remainder: exact - floorVal,
    };
  });

  let remaining = 100 - raw.reduce((s, item) => s + item.count, 0);
  const byRemainder = [...raw].sort((a, b) => b.remainder - a.remainder);
  let i = 0;
  while (remaining > 0 && byRemainder.length > 0) {
    byRemainder[i % byRemainder.length].count += 1;
    remaining -= 1;
    i += 1;
  }

  return raw.filter((item) => item.count > 0);
}

// ============================================================================
// Card 1: Header (1280 x 420)
// ============================================================================
export function renderHeaderCard(config, theme, avatarGridData) {
  const width = config.layout.fullWidth;
  const height = config.layout.headerHeight;
  const duration = config.animation.durationSeconds;
  const rng = createSeededRng('header-pixel-bg');

  // Left 40x40 avatar mosaic
  const avatarGrid = avatarGridData.grid;
  const cellSize = 7;
  const cellGap = 2;
  const pitch = cellSize + cellGap; // 9
  const avatarOriginX = 34;
  const avatarOriginY = Math.round((height - (40 * pitch - cellGap)) / 2); // 31

  const avatarRects = [];
  for (let r = 0; r < 40; r += 1) {
    for (let c = 0; c < 40; c += 1) {
      const shadeIdx = avatarGrid[r]?.[c] ?? -1;
      const x = avatarOriginX + c * pitch;
      const y = avatarOriginY + r * pitch;
      if (shadeIdx < 0) {
        avatarRects.push(
          `<rect x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="2" fill="${theme.background}"/>`
        );
      } else {
        const fill = theme.avatarShades[shadeIdx] || theme.shades[4];
        const delay = (((c + r) / 78) * 1.4).toFixed(2);
        avatarRects.push(
          `<rect x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="2" fill="${fill}" class="sq sq-cell" style="animation-delay:${delay}s"/>`
        );
      }
    }
  }

  // Right: 5x7 pixel font NEZAMUL inside symmetric contribution grid
  const matrix = renderPixelTextMatrix(config.profile.headerName || 'NEZAMUL');
  const matRows = matrix.length; // 7
  const matCols = matrix[0]?.length || 41;
  const padColsLeft = 4;
  const padColsRight = 4;
  const gridCols = matCols + padColsLeft + padColsRight; // 49
  const gridRows = matRows + 4; // 2 rows padding top/bottom -> 11
  const pxCell = 13;
  const pxGap = 3;
  const pxPitch = pxCell + pxGap; // 16
  const pxGridWidth = gridCols * pxPitch - pxGap; // 781
  const pxGridX = 420 + Math.round((832 - pxGridWidth) / 2);
  const pxGridY = 38;

  const pixelRects = [];
  for (let r = 0; r < gridRows; r += 1) {
    for (let c = 0; c < gridCols; c += 1) {
      const x = pxGridX + c * pxPitch;
      const y = pxGridY + r * pxPitch;
      const mr = r - 2;
      const mc = c - padColsLeft;
      const isLit = mr >= 0 && mr < matRows && mc >= 0 && mc < matCols && matrix[mr][mc] === 1;

      const bgShade = rng() > 0.78 ? theme.shades[1] : theme.shades[0];
      if (isLit) {
        const colDelay = ((c / gridCols) * 1.35).toFixed(2);
        const sweepDelay = ((c / gridCols) * 1.6 + 1.4).toFixed(2);
        pixelRects.push(
          `<rect x="${x}" y="${y}" width="${pxCell}" height="${pxCell}" rx="3" fill="${theme.accent}" class="sq px-lit" style="animation-delay:${colDelay}s"/>` +
            `<rect x="${x}" y="${y}" width="${pxCell}" height="${pxCell}" rx="3" fill="${theme.shades[4]}" opacity="0" class="sq px-sweep" style="animation-delay:${sweepDelay}s"/>`
        );
      } else {
        const bgDelay = (((c + r) / (gridCols + gridRows)) * 1.1).toFixed(2);
        pixelRects.push(
          `<rect x="${x}" y="${y}" width="${pxCell}" height="${pxCell}" rx="3" fill="${bgShade}" class="sq sq-bg" style="animation-delay:${bgDelay}s"/>`
        );
      }
    }
  }

  const roleLines = wrapText(config.profile.role, 64, 2);
  const fullNameLine = `${config.profile.fullName} · @${config.github.username}`;
  const locationText = config.profile.location;

  const body = `
    <rect x="26" y="23" width="374" height="374" rx="12" fill="${theme.surface}" stroke="${theme.border}" stroke-width="1"/>
    ${avatarRects.join('')}
    <rect x="420" y="23" width="832" height="202" rx="12" fill="${theme.surface}" stroke="${theme.border}" stroke-width="1"/>
    ${pixelRects.join('')}

    <g class="hdr-text">
      <rect x="420" y="244" width="12" height="12" rx="3" fill="${theme.accent}"/>
      <text x="442" y="255" font-size="14" font-weight="700" class="t-primary">${escapeXml(fullNameLine)}</text>
      ${roleLines
        .map(
          (line, idx) =>
            `<text x="420" y="${290 + idx * 24}" font-size="14.5" class="t-primary">${escapeXml(line)}</text>`
        )
        .join('')}
      <g transform="translate(420, 352)">
        <rect x="0" y="2" width="14" height="14" rx="3" fill="${theme.shades[1]}" stroke="${theme.shades[3]}" stroke-width="1.2"/>
        <rect x="4" y="6" width="6" height="6" rx="1.5" fill="${theme.accent}"/>
        <text x="22" y="13.5" font-size="13" class="t-secondary">${escapeXml(locationText)}</text>
      </g>
      ${contributionLegend(theme, 1106, 366)}
    </g>
  `;

  const css = `
    @keyframes sqCycle {
      0%, 100% { opacity: 0.22; transform: scale(0.76); }
      14%, 72% { opacity: 1; transform: scale(1); }
      85% { opacity: 0.22; transform: scale(0.76); }
    }
    @keyframes bgCycle {
      0%, 100% { opacity: 0.35; transform: scale(0.84); }
      14%, 72% { opacity: 0.85; transform: scale(1); }
      85% { opacity: 0.35; transform: scale(0.84); }
    }
    @keyframes pxLitCycle {
      0%, 100% { opacity: 0.16; transform: scale(0.72); }
      14%, 72% { opacity: 1; transform: scale(1); }
      85% { opacity: 0.16; transform: scale(0.72); }
    }
    @keyframes sweepPulse {
      0%, 18%, 68%, 100% { opacity: 0; }
      32% { opacity: 0.85; }
      44% { opacity: 0; }
    }
    @keyframes textSoftCycle {
      0%, 100% { opacity: 0.45; }
      14%, 74% { opacity: 1; }
      88% { opacity: 0.45; }
    }
    @media (prefers-reduced-motion: no-preference) {
      .sq-cell { animation: sqCycle ${duration}s ease-in-out infinite both; }
      .sq-bg { animation: bgCycle ${duration}s ease-in-out infinite both; }
      .px-lit { animation: pxLitCycle ${duration}s ease-in-out infinite both; }
      .px-sweep { animation: sweepPulse ${duration}s ease-in-out infinite both; }
      .hdr-text { animation: textSoftCycle ${duration}s ease-in-out infinite both; }
    }
  `;

  return {
    width,
    height,
    title: `${config.profile.fullName} — ${config.profile.role}`,
    css,
    body,
    plainTextForFontSubset: `${fullNameLine} ${roleLines.join(' ')} ${locationText} Less More`,
  };
}

// ============================================================================
// Card 2: About — Git Commit Log (1280 x 320)
// ============================================================================
export function renderAboutCard(config, theme) {
  const width = config.layout.fullWidth;
  const height = 320;
  const duration = config.animation.durationSeconds;
  const commits = config.about.commits || [];
  const branch = config.about.branch || 'main';

  const rowStartY = 98;
  const rowStep = 54;
  const spineX = 56;
  const sideBranchX = 82;

  const branchPaths = `
    <line x1="${spineX}" y1="${rowStartY}" x2="${spineX}" y2="${rowStartY + (commits.length - 1) * rowStep}" stroke="${theme.shades[2]}" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M ${spineX} ${rowStartY + 2 * rowStep} L ${sideBranchX} ${rowStartY + 2 * rowStep} L ${sideBranchX} ${rowStartY + rowStep} L ${spineX} ${rowStartY}" fill="none" stroke="${theme.shades[1]}" stroke-width="2" stroke-dasharray="4 3"/>
  `;

  const commitRows = commits.map((commit, idx) => {
    const y = rowStartY + idx * rowStep;
    const hash = shortHash(commit.message, 7);
    const isHead = Boolean(commit.isHead) || idx === 0;
    const nodeX = idx === 1 ? sideBranchX : spineX;
    const nodeFill = isHead ? theme.accent : theme.shades[Math.max(1, 3 - idx)] || theme.shades[2];
    const delay = (((commits.length - 1 - idx) / Math.max(1, commits.length)) * 1.1).toFixed(2);

    const headBadge = isHead
      ? `
        <rect x="206" y="${y - 12}" width="116" height="24" rx="5" fill="${theme.shades[0]}" stroke="${theme.accent}" stroke-width="1.2"/>
        <text x="264" y="${y + 4}" text-anchor="middle" font-size="11" font-weight="700" class="t-accent">(HEAD -&gt; ${escapeXml(branch)})</text>
      `
      : '';

    const msgX = isHead ? 336 : 206;

    return `
      <g class="commit-row" style="animation-delay:${delay}s">
        ${
          isHead
            ? `<rect x="${nodeX - 11}" y="${y - 11}" width="22" height="22" rx="5" fill="none" stroke="${theme.accent}" stroke-width="1.2" opacity="0.55"/>`
            : ''
        }
        <rect x="${nodeX - 7}" y="${y - 7}" width="14" height="14" rx="3" fill="${nodeFill}" class="sq"/>
        <rect x="114" y="${y - 12}" width="80" height="24" rx="5" fill="${theme.surface}" stroke="${theme.border}" stroke-width="1"/>
        <text x="154" y="${y + 4}" text-anchor="middle" font-size="11.5" font-weight="700" class="t-secondary">${escapeXml(hash)}</text>
        ${headBadge}
        <text x="${msgX}" y="${y + 4}" font-size="13.5" font-weight="${isHead ? '700' : '400'}" class="t-primary">${escapeXml(commit.message)}</text>
        <rect x="1148" y="${y - 4}" width="8" height="8" rx="2" fill="${theme.shades[Math.max(0, 3 - idx)]}"/>
        <text x="1244" y="${y + 4}" text-anchor="end" font-size="12" class="t-secondary">${escapeXml(commit.date || '')}</text>
      </g>
    `;
  });

  const body = `
    ${sectionHeader(theme, `ABOUT ME // ${config.about.heading || 'git log --graph'}`, `branch: ${branch} · ${commits.length} commits`, 36, width)}
    <g class="branch-lines">${branchPaths}</g>
    ${commitRows.join('')}
  `;

  const css = `
    @keyframes commitReveal {
      0%, 100% { opacity: 0.18; transform: translateX(-8px); }
      14%, 74% { opacity: 1; transform: translateX(0); }
      86% { opacity: 0.18; transform: translateX(-8px); }
    }
    @keyframes linePulse {
      0%, 100% { opacity: 0.25; }
      14%, 74% { opacity: 1; }
      86% { opacity: 0.25; }
    }
    @media (prefers-reduced-motion: no-preference) {
      .commit-row { animation: commitReveal ${duration}s ease-in-out infinite both; }
      .branch-lines { animation: linePulse ${duration}s ease-in-out infinite both; }
    }
  `;

  const allCommitText = commits.map((c) => `${shortHash(c.message, 7)} ${c.message} ${c.date}`).join(' ');
  return {
    width,
    height,
    title: `About ${config.profile.fullName}`,
    css,
    body,
    plainTextForFontSubset: `ABOUT ME ${config.about.heading} branch: ${branch} commits HEAD -> ${allCommitText}`,
  };
}

// ============================================================================
// Card 3: Technology Stack (1280 x 548, 8 tiles per row)
// ============================================================================
export function renderTechStackCard(config, theme) {
  const width = config.layout.fullWidth;
  const cols = config.techStack.columns || 8;
  const items = config.techStack.items || [];
  const rows = Math.ceil(items.length / cols);
  const padX = 34;
  const gap = 16;
  const tileSize = Math.floor((width - padX * 2 - (cols - 1) * gap) / cols); // 137
  const startY = 72;
  const height = startY + rows * tileSize + (rows - 1) * gap + 30;
  const duration = config.animation.durationSeconds;

  const tiles = [];
  const totalSlots = rows * cols;

  for (let i = 0; i < totalSlots; i += 1) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const x = padX + col * (tileSize + gap);
    const y = startY + row * (tileSize + gap);
    const delay = (i * 0.08).toFixed(2);

    if (i < items.length) {
      const item = items[i];
      const iconMarkup = renderIconSvg(item.slug, {
        x: Math.round((tileSize - 40) / 2),
        y: 30,
        size: 40,
        color: theme.accent,
      });

      const cornerSquares = [0, 1, 2]
        .map(
          (k) =>
            `<rect x="${tileSize - 32 + k * 8}" y="10" width="5" height="5" rx="1.5" fill="${theme.shades[k + 1]}"/>`
        )
        .join('');

      tiles.push(`
        <g transform="translate(${x}, ${y})">
          <g class="sq tech-tile" style="animation-delay:${delay}s">
            <rect x="0" y="0" width="${tileSize}" height="${tileSize}" rx="10" fill="${theme.surface}" stroke="${theme.border}" stroke-width="1.2"/>
            ${cornerSquares}
            ${iconMarkup}
            <text x="${tileSize / 2}" y="${tileSize - 22}" text-anchor="middle" font-size="12" font-weight="700" class="t-primary">${escapeXml(item.name)}</text>
          </g>
        </g>
      `);
    } else {
      // Quiet contribution-grid filler tile to preserve the 8-column square aesthetic
      const miniSquares = [];
      for (let mr = 0; mr < 4; mr += 1) {
        for (let mc = 0; mc < 4; mc += 1) {
          const shade = (mr + mc + i) % 3 === 0 ? theme.shades[1] : theme.shades[0];
          miniSquares.push(
            `<rect x="${24 + mc * 24}" y="${24 + mr * 24}" width="18" height="18" rx="4" fill="${shade}" opacity="0.55"/>`
          );
        }
      }
      tiles.push(`
        <g transform="translate(${x}, ${y})">
          <g class="sq tech-tile" style="animation-delay:${delay}s">
            <rect x="0" y="0" width="${tileSize}" height="${tileSize}" rx="10" fill="${theme.background}" stroke="${theme.border}" stroke-width="1" stroke-dasharray="4 4"/>
            ${miniSquares.join('')}
          </g>
        </g>
      `);
    }
  }

  const body = `
    ${sectionHeader(theme, 'TECHNOLOGY STACK', `${items.length} technologies · ${cols} per row`, 36, width)}
    ${tiles.join('')}
  `;

  const css = `
    @keyframes flipTile {
      0%, 100% { opacity: 0.18; transform: scaleX(0.08); }
      14%, 72% { opacity: 1; transform: scaleX(1); }
      86% { opacity: 0.18; transform: scaleX(0.08); }
    }
    @media (prefers-reduced-motion: no-preference) {
      .tech-tile { animation: flipTile ${duration}s ease-in-out infinite both; }
    }
  `;

  return {
    width,
    height,
    title: `${config.profile.fullName} — Technology Stack`,
    css,
    body,
    plainTextForFontSubset: `TECHNOLOGY STACK ${items.length} technologies per row ${items.map((t) => t.name).join(' ')}`,
  };
}

// ============================================================================
// Card 4: GitHub Statistics (630 x 380, logarithmic stacked-square towers)
// ============================================================================
export function renderStatsCard(config, data, theme) {
  const width = config.layout.halfWidth;
  const height = 380;
  const duration = config.animation.durationSeconds;
  const stats = data.stats || {};

  const metrics = [
    { label: 'Commits', value: Number(stats.commits) || 0 },
    { label: 'Pull Requests', value: Number(stats.pullRequests) || 0 },
    { label: 'Issues', value: Number(stats.issues) || 0 },
    { label: 'Stars', value: Number(stats.stars) || 0 },
    { label: 'Public Repos', value: Number(stats.publicRepos) || 0 },
  ];

  const maxStat = Math.max(100, ...metrics.map((m) => m.value));
  const maxSquares = 10;
  const sqSize = 18;
  const sqGap = 4;
  const sqPitch = sqSize + sqGap; // 22
  const baselineY = 308;
  const colWidth = (width - 68) / metrics.length;

  const towers = metrics.map((metric, colIdx) => {
    const cx = Math.round(34 + colWidth * (colIdx + 0.5));
    const filledCount =
      metric.value <= 0
        ? 0
        : Math.min(
            maxSquares,
            Math.max(2, Math.round((Math.log10(metric.value + 1) / Math.log10(maxStat * 1.15 + 1)) * maxSquares))
          );

    const blocks = [];
    if (filledCount === 0) {
      const y = baselineY - sqPitch + sqGap;
      const x = cx - sqSize / 2;
      blocks.push(
        `<rect x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="3.5" fill="${theme.shades[0]}" stroke="${theme.border}" stroke-width="1"/>`
      );
    } else {
      for (let row = 0; row < filledCount; row += 1) {
        const y = baselineY - (row + 1) * sqPitch + sqGap;
        const x = cx - sqSize / 2;
        const shadeIdx = Math.min(
          theme.shades.length - 1,
          Math.max(1, Math.round(((row + 1) / Math.max(1, filledCount)) * (theme.shades.length - 1)))
        );
        const delay = (colIdx * 0.14 + row * 0.06).toFixed(2);
        blocks.push(
          `<rect x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="3.5" fill="${theme.shades[shadeIdx]}" class="sq stat-sq" style="animation-delay:${delay}s"/>`
        );
      }
    }

    const activeTopY = baselineY - Math.max(1, filledCount) * sqPitch;
    const labelY = activeTopY - 8;

    return `
      ${blocks.join('')}
      <text x="${cx}" y="${labelY}" text-anchor="middle" font-size="14" font-weight="700" class="t-primary stat-num" style="animation-delay:${(colIdx * 0.14).toFixed(2)}s">${escapeXml(formatNumber(metric.value))}</text>
      <text x="${cx}" y="${baselineY + 24}" text-anchor="middle" font-size="11" class="t-secondary">${escapeXml(metric.label)}</text>
    `;
  });

  const body = `
    ${sectionHeader(theme, 'GITHUB STATISTICS', data.isSample ? '' : `@${config.github.username}`, 36, width)}
    ${data.isSample ? sampleBadge(theme, width - 130, 17) : ''}
    ${towers.join('')}
    <text x="34" y="360" font-size="10.5" class="t-secondary">Logarithmic tower scale (1–10 squares)</text>
  `;

  const css = `
    @keyframes towerGrow {
      0%, 100% { opacity: 0.15; transform: scale(0.65); }
      14%, 72% { opacity: 1; transform: scale(1); }
      85% { opacity: 0.15; transform: scale(0.65); }
    }
    @keyframes numFade {
      0%, 100% { opacity: 0.35; }
      16%, 72% { opacity: 1; }
      86% { opacity: 0.35; }
    }
    @media (prefers-reduced-motion: no-preference) {
      .stat-sq { animation: towerGrow ${duration}s ease-in-out infinite both; }
      .stat-num { animation: numFade ${duration}s ease-in-out infinite both; }
    }
  `;

  return {
    width,
    height,
    title: `${config.github.username} — GitHub Statistics`,
    css,
    body,
    plainTextForFontSubset: `GITHUB STATISTICS Sample data Logarithmic tower scale squares ${metrics.map((m) => `${m.label} ${formatNumber(m.value)}`).join(' ')}`,
  };
}

// ============================================================================
// Card 5: Programming Languages (630 x 380, 10x10 1%-per-square grid)
// ============================================================================
export function renderLanguagesCard(config, data, theme) {
  const width = config.layout.halfWidth;
  const height = 380;
  const duration = config.animation.durationSeconds;

  const allocated = allocateHundredSquares(data.languages);
  const langPalette =
    theme.name === 'dark'
      ? ['#FF5A5E', '#E1141A', '#F08A80', '#9A1218', '#5A0D12']
      : ['#E1141A', '#F08A80', '#9A0B10', '#F7C6BF', '#7A5E5A'];

  const cells = [];
  allocated.forEach((lang, idx) => {
    const color = langPalette[idx % langPalette.length];
    for (let k = 0; k < lang.count; k += 1) {
      cells.push({ name: lang.name, color });
    }
  });
  while (cells.length < 100) {
    cells.push({ name: 'Other', color: theme.shades[0] });
  }

  const gridX = 34;
  const gridY = 82;
  const sqSize = 22;
  const sqGap = 4;
  const sqPitch = sqSize + sqGap; // 26

  const gridRects = cells.slice(0, 100).map((cell, idx) => {
    const row = Math.floor(idx / 10);
    const col = idx % 10;
    const x = gridX + col * sqPitch;
    const y = gridY + row * sqPitch;
    const delay = (((row + col) / 18) * 1.1).toFixed(2);
    return `<rect x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="4" fill="${cell.color}" class="sq lang-sq" style="animation-delay:${delay}s"/>`;
  });

  const legendX = 326;
  const legendStartY = 114;
  const legendRows = allocated.map((lang, idx) => {
    const y = legendStartY + idx * 44;
    const color = langPalette[idx % langPalette.length];
    const barSquares = Math.max(1, Math.round((lang.percentage / 100) * 12));
    const microBar = Array.from({ length: 12 }, (_, b) => {
      const fill = b < barSquares ? color : theme.shades[0];
      return `<rect x="${legendX + 24 + b * 12}" y="${y + 10}" width="9" height="6" rx="1.5" fill="${fill}"/>`;
    }).join('');

    return `
      <g class="lang-legend" style="animation-delay:${(idx * 0.12).toFixed(2)}s">
        <rect x="${legendX}" y="${y - 12}" width="16" height="16" rx="4" fill="${color}"/>
        <text x="${legendX + 24}" y="${y + 1}" font-size="13" font-weight="700" class="t-primary">${escapeXml(lang.name)}</text>
        <text x="${width - 34}" y="${y + 1}" text-anchor="end" font-size="12.5" font-weight="700" class="t-secondary">${lang.percentage.toFixed(1)}%</text>
        ${microBar}
      </g>
    `;
  });

  const body = `
    ${sectionHeader(theme, 'PROGRAMMING LANGUAGES', data.isSample ? '' : '1 square = 1%', 36, width)}
    ${data.isSample ? sampleBadge(theme, width - 130, 17) : ''}
    ${gridRects.join('')}
    <text x="${legendX}" y="86" font-size="11.5" class="t-secondary">Language Share (10x10 = 100%)</text>
    ${legendRows.join('')}
    <text x="34" y="362" font-size="10.5" class="t-secondary">Sized from repository language bytes</text>
  `;

  const css = `
    @keyframes langCellCycle {
      0%, 100% { opacity: 0.16; transform: scale(0.72); }
      14%, 72% { opacity: 1; transform: scale(1); }
      85% { opacity: 0.16; transform: scale(0.72); }
    }
    @keyframes legendFade {
      0%, 100% { opacity: 0.3; }
      16%, 72% { opacity: 1; }
      86% { opacity: 0.3; }
    }
    @media (prefers-reduced-motion: no-preference) {
      .lang-sq { animation: langCellCycle ${duration}s ease-in-out infinite both; }
      .lang-legend { animation: legendFade ${duration}s ease-in-out infinite both; }
    }
  `;

  return {
    width,
    height,
    title: `${config.github.username} — Programming Languages`,
    css,
    body,
    plainTextForFontSubset: `PROGRAMMING LANGUAGES Sample data Language Share 10x10 100% Sized from repository language bytes ${allocated.map((l) => `${l.name} ${l.percentage}%`).join(' ')}`,
  };
}

// ============================================================================
// Card 6: Contribution Streak (1280 x 340)
// ============================================================================
export function renderStreakCard(config, data, theme) {
  const width = config.layout.fullWidth;
  const height = 340;
  const duration = config.animation.durationSeconds;
  const contrib = data.contributions || {};
  const weeks = (contrib.weeks || []).slice(-53);

  // Determine non-zero quartiles for authentic GitHub contribution shading
  const nonZeroCounts = [];
  for (const w of weeks) {
    for (const d of w.days || []) {
      if (d.count > 0) nonZeroCounts.push(d.count);
    }
  }
  nonZeroCounts.sort((a, b) => a - b);
  const q1 = nonZeroCounts[Math.floor(nonZeroCounts.length * 0.25)] || 1;
  const q2 = nonZeroCounts[Math.floor(nonZeroCounts.length * 0.5)] || 2;
  const q3 = nonZeroCounts[Math.floor(nonZeroCounts.length * 0.75)] || 4;

  const shadeForCount = (count) => {
    if (count <= 0) return theme.shades[0];
    if (count <= q1) return theme.shades[1];
    if (count <= q2) return theme.shades[2];
    if (count <= q3) return theme.shades[3];
    return theme.shades[4];
  };

  const longestStart = contrib.longestStreakStart || null;
  const longestEnd = contrib.longestStreakEnd || null;

  // Ordered streak dates so longest streak squares animate one at a time
  const streakIndexByDate = new Map();
  if (longestStart && longestEnd) {
    let idx = 0;
    for (const w of weeks) {
      for (const d of w.days || []) {
        if (d.date >= longestStart && d.date <= longestEnd && d.count > 0) {
          streakIndexByDate.set(d.date, idx);
          idx += 1;
        }
      }
    }
  }

  const cellSize = 18;
  const cellGap = 4;
  const pitch = cellSize + cellGap; // 22
  const gridWidth = weeks.length * pitch - cellGap;
  const gridX = Math.round((width - gridWidth) / 2);
  const gridY = 142;

  const calendarRects = [];
  weeks.forEach((week, wIdx) => {
    (week.days || []).forEach((day) => {
      const dIdx = day.weekday ?? 0;
      const x = gridX + wIdx * pitch;
      const y = gridY + dIdx * pitch;
      const fill = shadeForCount(day.count);
      const streakIdx = streakIndexByDate.get(day.date);

      if (streakIdx !== undefined) {
        const streakDelay = (0.8 + streakIdx * 0.1).toFixed(2);
        calendarRects.push(
          `<rect x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="3.5" fill="${fill}" stroke="${theme.textPrimary}" stroke-width="1.2" class="sq streak-cell" style="animation-delay:${streakDelay}s"/>`
        );
      } else {
        const waveDelay = ((wIdx / Math.max(1, weeks.length)) * 1.1).toFixed(2);
        calendarRects.push(
          `<rect x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="3.5" fill="${fill}" class="sq cal-cell" style="animation-delay:${waveDelay}s"/>`
        );
      }
    });
  });

  const longestDatesLabel =
    longestStart && longestEnd ? `${longestStart} -> ${longestEnd}` : 'No streak recorded';

  const kpis = [
    {
      label: 'Total Contributions',
      value: formatNumber(contrib.totalContributions || 0),
      sub: 'Last 12 months',
      x: 34,
    },
    {
      label: 'Current Streak',
      value: `${contrib.currentStreak || 0} days`,
      sub: contrib.currentStreak > 0 ? 'Active streak' : 'Ready to start',
      x: 446,
    },
    {
      label: 'Longest Streak',
      value: `${contrib.longestStreak || 0} days`,
      sub: longestDatesLabel,
      x: 858,
    },
  ];

  const kpiMarkup = kpis
    .map(
      (kpi) => `
    <g transform="translate(${kpi.x}, 68)">
      <rect x="0" y="0" width="388" height="58" rx="8" fill="${theme.surface}" stroke="${theme.border}" stroke-width="1"/>
      <rect x="14" y="15" width="10" height="28" rx="3" fill="${theme.accent}"/>
      <text x="34" y="25" font-size="11.5" class="t-secondary">${escapeXml(kpi.label)}</text>
      <text x="34" y="46" font-size="17" font-weight="700" class="t-primary">${escapeXml(kpi.value)}</text>
      <text x="372" y="45" text-anchor="end" font-size="11" class="t-secondary">${escapeXml(kpi.sub)}</text>
    </g>
  `
    )
    .join('');

  const body = `
    ${sectionHeader(theme, 'CONTRIBUTION STREAK', data.isSample ? '' : `@${config.github.username} · 53-week calendar`, 36, width)}
    ${data.isSample ? sampleBadge(theme, width - 130, 17) : ''}
    ${kpiMarkup}
    ${calendarRects.join('')}
    <text x="${gridX}" y="318" font-size="11" class="t-secondary">Highlighted squares: Longest streak (${escapeXml(longestDatesLabel)})</text>
    ${contributionLegend(theme, gridX + gridWidth - 150, 318)}
  `;

  const css = `
    @keyframes calWave {
      0%, 100% { opacity: 0.2; transform: scale(0.75); }
      14%, 72% { opacity: 1; transform: scale(1); }
      85% { opacity: 0.2; transform: scale(0.75); }
    }
    @keyframes streakLit {
      0%, 100% { opacity: 0.22; transform: scale(0.7); }
      18% { opacity: 1; transform: scale(1.12); }
      28%, 72% { opacity: 1; transform: scale(1); }
      85% { opacity: 0.22; transform: scale(0.7); }
    }
    @media (prefers-reduced-motion: no-preference) {
      .cal-cell { animation: calWave ${duration}s ease-in-out infinite both; }
      .streak-cell { animation: streakLit ${duration}s ease-in-out infinite both; }
    }
  `;

  return {
    width,
    height,
    title: `${config.github.username} — Contribution Streak`,
    css,
    body,
    plainTextForFontSubset: `CONTRIBUTION STREAK Sample data Total Contributions Current Streak Longest Streak days Active Ready Highlighted squares ${longestDatesLabel} Less More`,
  };
}

// ============================================================================
// Card 7: Projects Heading (1280 x 76) & Individual Project Cards (630 x 250)
// ============================================================================
export function renderProjectsHeadingCard(config, theme) {
  const width = config.layout.fullWidth;
  const height = 76;
  const duration = config.animation.durationSeconds;

  const stripSquares = Array.from({ length: 16 }, (_, idx) => {
    const shade = theme.shades[idx % theme.shades.length];
    return `<rect x="${920 + idx * 20}" y="31" width="14" height="14" rx="3" fill="${shade}" class="sq strip-sq" style="animation-delay:${(idx * 0.06).toFixed(2)}s"/>`;
  }).join('');

  const body = `
    <rect x="34" y="24" width="12" height="12" rx="3" fill="${theme.shades[2]}"/>
    <rect x="50" y="24" width="12" height="12" rx="3" fill="${theme.accent}"/>
    <rect x="34" y="40" width="12" height="12" rx="3" fill="${theme.shades[4]}"/>
    <rect x="50" y="40" width="12" height="12" rx="3" fill="${theme.shades[1]}"/>
    <text x="76" y="44" font-size="16" font-weight="700" letter-spacing="1" class="t-primary">FEATURED PROJECTS</text>
    <text x="292" y="43" font-size="12" class="t-secondary">${escapeXml(`${config.projects.items.length} repositories · Click any card to open on GitHub`)}</text>
    ${stripSquares}
  `;

  const css = `
    @keyframes stripCycle {
      0%, 100% { opacity: 0.25; transform: scale(0.75); }
      14%, 72% { opacity: 1; transform: scale(1); }
      85% { opacity: 0.25; transform: scale(0.75); }
    }
    @media (prefers-reduced-motion: no-preference) {
      .strip-sq { animation: stripCycle ${duration}s ease-in-out infinite both; }
    }
  `;

  return {
    width,
    height,
    title: `${config.profile.fullName} — Featured Projects`,
    css,
    body,
    plainTextForFontSubset: `FEATURED PROJECTS 4 repositories Click any card to open on GitHub`,
  };
}

export function renderProjectCard(config, project, index, theme) {
  const width = config.layout.halfWidth;
  const height = 250;
  const duration = config.animation.durationSeconds;
  const descLines = wrapText(project.description, 56, 3);
  const tags = (project.tags || []).slice(0, 3);

  // Build tags from right or left cleanly
  let tagX = 138;
  const tagPills = tags.map((tag, tIdx) => {
    const pillWidth = Math.max(66, tag.length * 8.2 + 24);
    const pill = `
      <g transform="translate(${tagX}, 190)" class="proj-tag" style="animation-delay:${(0.2 + tIdx * 0.1).toFixed(2)}s">
        <rect x="0" y="0" width="${pillWidth}" height="26" rx="5" fill="${theme.surface}" stroke="${theme.border}" stroke-width="1"/>
        <text x="${pillWidth / 2}" y="17" text-anchor="middle" font-size="11.5" font-weight="700" class="t-primary">${escapeXml(tag)}</text>
      </g>
    `;
    tagX += pillWidth + 10;
    return pill;
  });

  // Top decorative contribution strip
  const strip = Array.from({ length: 18 }, (_, i) => {
    const shadeIdx = (i + index * 2) % theme.shades.length;
    return `<rect x="${30 + i * 32}" y="18" width="24" height="6" rx="2" fill="${theme.shades[shadeIdx]}" class="sq p-sq" style="animation-delay:${(i * 0.05).toFixed(2)}s"/>`;
  }).join('');

  const body = `
    ${strip}
    <g class="proj-body">
      <rect x="30" y="46" width="16" height="16" rx="4" fill="${theme.accent}"/>
      <text x="56" y="60" font-size="18" font-weight="700" class="t-primary">${escapeXml(project.name)}</text>

      <rect x="${width - 134}" y="42" width="104" height="24" rx="5" fill="${theme.surface}" stroke="${theme.border}" stroke-width="1"/>
      <text x="${width - 82}" y="58" text-anchor="middle" font-size="11" font-weight="700" class="t-secondary">GitHub Repo -&gt;</text>

      <text x="30" y="84" font-size="12" class="t-secondary">${escapeXml(project.repo)}</text>

      ${descLines
        .map(
          (line, lIdx) =>
            `<text x="30" y="${118 + lIdx * 21}" font-size="13" class="t-primary">${escapeXml(line)}</text>`
        )
        .join('')}

      <line x1="30" y1="176" x2="${width - 30}" y2="176" stroke="${theme.border}" stroke-width="1"/>

      <g transform="translate(30, 196)">
        <rect x="0" y="0" width="14" height="14" rx="3.5" fill="${theme.accent}"/>
        <text x="22" y="11.5" font-size="12.5" font-weight="700" class="t-primary">${escapeXml(project.primaryLanguage || 'Java')}</text>
      </g>

      ${tagPills.join('')}
    </g>
  `;

  const css = `
    @keyframes projStripCycle {
      0%, 100% { opacity: 0.2; transform: scale(0.75); }
      14%, 72% { opacity: 1; transform: scale(1); }
      85% { opacity: 0.2; transform: scale(0.75); }
    }
    @keyframes projFade {
      0%, 100% { opacity: 0.38; }
      15%, 72% { opacity: 1; }
      86% { opacity: 0.38; }
    }
    @media (prefers-reduced-motion: no-preference) {
      .p-sq { animation: projStripCycle ${duration}s ease-in-out infinite both; }
      .proj-body { animation: projFade ${duration}s ease-in-out infinite both; }
    }
  `;

  return {
    width,
    height,
    title: `${project.name} — ${project.repo}`,
    css,
    body,
    plainTextForFontSubset: `${project.name} ${project.repo} ${project.description} ${project.primaryLanguage} ${tags.join(' ')} GitHub Repo ->`,
  };
}

// ============================================================================
// Card 8: Social Links (4 individual square-style cards, 295 x 124)
// ============================================================================
export function renderSocialCard(config, social, index, theme) {
  const width = 295;
  const height = 124;
  const duration = config.animation.durationSeconds;

  const iconSlug = social.id === 'email' ? 'email' : social.slug;
  const iconSvg = renderIconSvg(iconSlug, {
    x: 34,
    y: 44,
    size: 28,
    color: theme.accent,
  });

  // 3x4 mini contribution cluster on the right
  const miniCluster = [];
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      const shadeIdx = (r + c + index) % theme.shades.length;
      const delay = ((r + c) * 0.12 + index * 0.1).toFixed(2);
      miniCluster.push(
        `<rect x="${232 + c * 14}" y="${34 + r * 14}" width="10" height="10" rx="2.5" fill="${theme.shades[shadeIdx]}" class="sq soc-sq" style="animation-delay:${delay}s"/>`
      );
    }
  }

  const displayHandle =
    social.id === 'email'
      ? social.address
        ? social.address
        : social.handle || 'Configure in config.json'
      : social.handle;

  const body = `
    <g class="soc-body">
      <rect x="22" y="32" width="52" height="52" rx="10" fill="${theme.surface}" stroke="${theme.border}" stroke-width="1.2"/>
      ${iconSvg}
      <text x="88" y="54" font-size="15.5" font-weight="700" class="t-primary">${escapeXml(social.label)}</text>
      <text x="88" y="76" font-size="11" class="t-secondary">${escapeXml(displayHandle)}</text>
      <text x="22" y="106" font-size="10" class="t-accent">Open ${escapeXml(social.label)} -&gt;</text>
    </g>
    ${miniCluster.join('')}
  `;

  const css = `
    @keyframes socClusterCycle {
      0%, 100% { opacity: 0.2; transform: scale(0.7); }
      14%, 72% { opacity: 1; transform: scale(1); }
      85% { opacity: 0.2; transform: scale(0.7); }
    }
    @keyframes socBodyCycle {
      0%, 100% { opacity: 0.45; }
      14%, 74% { opacity: 1; }
      86% { opacity: 0.45; }
    }
    @media (prefers-reduced-motion: no-preference) {
      .soc-sq { animation: socClusterCycle ${duration}s ease-in-out infinite both; }
      .soc-body { animation: socBodyCycle ${duration}s ease-in-out infinite both; }
    }
  `;

  return {
    width,
    height,
    title: `${social.label} — ${displayHandle}`,
    css,
    body,
    plainTextForFontSubset: `${social.label} ${displayHandle} Open ->`,
  };
}

// ============================================================================
// Card 9: Footer (1280 x 120, terminal git push animation)
// ============================================================================
export function renderFooterCard(config, theme) {
  const width = config.layout.fullWidth;
  const height = 120;
  const duration = config.animation.durationSeconds;
  const command = config.footer?.command || 'git push origin main';
  const result = config.footer?.result || 'Everything up-to-date';

  const barCount = 26;
  const barStartX = 336;
  const barY = 66;
  const barSquares = Array.from({ length: barCount }, (_, idx) => {
    const shadeIdx = Math.min(
      theme.shades.length - 1,
      Math.max(1, Math.floor((idx / barCount) * (theme.shades.length - 1)) + 1)
    );
    const delay = (idx * 0.065).toFixed(2);
    return `
      <rect x="${barStartX + idx * 17}" y="${barY}" width="13" height="13" rx="3" fill="${theme.shades[0]}"/>
      <rect x="${barStartX + idx * 17}" y="${barY}" width="13" height="13" rx="3" fill="${theme.shades[shadeIdx]}" class="sq term-sq" style="animation-delay:${delay}s"/>
    `;
  }).join('');

  const body = `
    <rect x="28" y="20" width="10" height="10" rx="2.5" fill="${theme.shades[1]}"/>
    <rect x="44" y="20" width="10" height="10" rx="2.5" fill="${theme.shades[2]}"/>
    <rect x="60" y="20" width="10" height="10" rx="2.5" fill="${theme.accent}"/>
    <text x="82" y="29" font-size="11.5" class="t-secondary">${escapeXml(`${config.github.username}@github:~/profile (main)`)}</text>
    <line x1="28" y1="42" x2="${width - 28}" y2="42" stroke="${theme.border}" stroke-width="1"/>

    <text x="32" y="78" font-size="15" font-weight="700" class="t-accent">$</text>
    <text x="52" y="78" font-size="15" font-weight="700" class="t-primary">${escapeXml(command)}</text>

    ${barSquares}

    <g class="term-done">
      <rect x="794" y="65" width="14" height="14" rx="3.5" fill="${theme.accent}"/>
      <text x="818" y="78" font-size="15" font-weight="700" class="t-accent">${escapeXml(result)}</text>
    </g>
    <text x="${width - 32}" y="78" text-anchor="end" font-size="11" class="t-secondary">Built from profile/config.json</text>
  `;

  const css = `
    @keyframes termBarCycle {
      0%, 100% { opacity: 0; transform: scale(0.6); }
      12%, 72% { opacity: 1; transform: scale(1); }
      84% { opacity: 0; transform: scale(0.6); }
    }
    @keyframes termDoneCycle {
      0%, 12%, 100% { opacity: 0.15; }
      24%, 72% { opacity: 1; }
      85% { opacity: 0.15; }
    }
    @media (prefers-reduced-motion: no-preference) {
      .term-sq { animation: termBarCycle ${duration}s ease-in-out infinite both; }
      .term-done { animation: termDoneCycle ${duration}s ease-in-out infinite both; }
    }
  `;

  return {
    width,
    height,
    title: `${command} — ${result}`,
    css,
    body,
    plainTextForFontSubset: `${config.github.username}@github:~/profile (main) $ ${command} ${result} Built from profile/config.json`,
  };
}
