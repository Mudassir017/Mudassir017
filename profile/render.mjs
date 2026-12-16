import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAvatarGrid } from './lib/avatar.mjs';
import {
  renderAboutCard,
  renderFooterCard,
  renderHeaderCard,
  renderLanguagesCard,
  renderProjectCard,
  renderProjectsHeadingCard,
  renderSocialCard,
  renderStatsCard,
  renderStreakCard,
  renderTechStackCard,
} from './lib/cards.mjs';
import { generateReadme } from './lib/readme.mjs';
import { buildSampleGithubData } from './lib/sample-data.mjs';
import { wrapSvgDocument } from './lib/svg-utils.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_PATH = path.join(__dirname, 'data', 'github.json');
const CARDS_DIR = path.join(__dirname, 'cards');
const README_PATH = path.join(ROOT_DIR, 'README.md');

async function loadGithubData(config) {
  const sample = buildSampleGithubData(config);
  try {
    const raw = await fs.readFile(DATA_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.isSample) {
      return sample;
    }

    const hasCalendar =
      Array.isArray(parsed?.contributions?.weeks) && parsed.contributions.weeks.length > 0;
    const hasLanguages = Array.isArray(parsed?.languages) && parsed.languages.length > 0;
    const hasStats = Boolean(parsed?.stats);

    return {
      isSample: !(hasCalendar && hasLanguages && hasStats),
      user: parsed.user || sample.user,
      stats: hasStats ? parsed.stats : sample.stats,
      contributions: hasCalendar ? parsed.contributions : sample.contributions,
      languages: hasLanguages ? parsed.languages : sample.languages,
      repositories: Array.isArray(parsed.repositories) ? parsed.repositories : [],
    };
  } catch {
    return sample;
  }
}

function enrichProjectsFromGithubData(config, data) {
  const repoMap = new Map();
  for (const repo of data.repositories || []) {
    if (repo?.name) repoMap.set(repo.name.toLowerCase(), repo);
    if (repo?.nameWithOwner) repoMap.set(repo.nameWithOwner.toLowerCase(), repo);
  }

  return (config.projects?.items || []).map((project) => {
    const match =
      repoMap.get(String(project.repo || '').toLowerCase()) ||
      repoMap.get(String(project.name || '').toLowerCase());
    if (!match) return project;
    return {
      ...project,
      url: match.url || project.url,
      primaryLanguage: match.primaryLanguage?.name || project.primaryLanguage,
    };
  });
}

async function writeThemedCard(baseName, theme, renderSpec, cardRadius) {
  const svg = await wrapSvgDocument({
    width: renderSpec.width,
    height: renderSpec.height,
    title: renderSpec.title,
    theme,
    cardRadius,
    css: renderSpec.css,
    body: renderSpec.body,
    plainTextForFontSubset: renderSpec.plainTextForFontSubset,
  });
  const filePath = path.join(CARDS_DIR, `${baseName}-${theme.name}.svg`);
  await fs.writeFile(filePath, svg, 'utf8');
  return filePath;
}

async function main() {
  const rawConfig = await fs.readFile(CONFIG_PATH, 'utf8');
  const config = JSON.parse(rawConfig);
  const data = await loadGithubData(config);
  const projects = enrichProjectsFromGithubData(config, data);
  const enrichedConfig = {
    ...config,
    projects: {
      ...config.projects,
      items: projects,
    },
  };

  const avatarFullPath = path.resolve(ROOT_DIR, config.profile.avatarPath || 'profile/assets/avatar.jpg');
  const avatarGridData = await buildAvatarGrid(avatarFullPath, 40);

  await fs.mkdir(CARDS_DIR, { recursive: true });

  const cardRadius = config.layout?.cardRadius ?? 14;
  const themes = [config.themes.light, config.themes.dark];
  const generatedFiles = [];

  for (const theme of themes) {
    const specs = [
      ['header', renderHeaderCard(enrichedConfig, theme, avatarGridData)],
      ['about', renderAboutCard(enrichedConfig, theme)],
      ['tech-stack', renderTechStackCard(enrichedConfig, theme)],
      ['stats', renderStatsCard(enrichedConfig, data, theme)],
      ['languages', renderLanguagesCard(enrichedConfig, data, theme)],
      ['streak', renderStreakCard(enrichedConfig, data, theme)],
      ['projects-heading', renderProjectsHeadingCard(enrichedConfig, theme)],
      ['footer', renderFooterCard(enrichedConfig, theme)],
    ];

    projects.forEach((project, idx) => {
      specs.push([`project-${project.id}`, renderProjectCard(enrichedConfig, project, idx, theme)]);
    });

    (config.socials || []).forEach((social, idx) => {
      specs.push([`social-${social.id}`, renderSocialCard(enrichedConfig, social, idx, theme)]);
    });

    for (const [baseName, spec] of specs) {
      const outPath = await writeThemedCard(baseName, theme, spec, cardRadius);
      generatedFiles.push(outPath);
    }
  }

  const readmeContent = generateReadme(enrichedConfig);
  await fs.writeFile(README_PATH, readmeContent, 'utf8');

  console.log(
    `[render] Generated ${generatedFiles.length} SVG cards in profile/cards/ ` +
      `(${data.isSample ? 'sample stats mode' : 'live GitHub data mode'}) and updated README.md.`
  );
}

await main();
