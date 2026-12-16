import { createSeededRng } from './svg-utils.mjs';

/**
 * Generates clearly-marked sample GitHub statistics ONLY when live GraphQL data
 * is unavailable (e.g., GITHUB_TOKEN not provided). Never presented as real data.
 */
export function buildSampleGithubData(config) {
  const rng = createSeededRng(`${config?.github?.username || 'Mudassir017'}-sample-2026`);
  const weeks = [];
  const endDate = new Date('2026-12-16T00:00:00Z');
  const startDate = new Date(endDate);
  startDate.setUTCDate(startDate.getUTCDate() - 52 * 7 - endDate.getUTCDay());

  let totalContributions = 0;
  let longestStreak = 0;
  let longestStart = null;
  let longestEnd = null;
  let run = 0;
  let runStart = null;

  const cursor = new Date(startDate);
  for (let w = 0; w < 53; w += 1) {
    const days = [];
    for (let d = 0; d < 7; d += 1) {
      if (cursor > endDate) break;
      const iso = cursor.toISOString().slice(0, 10);
      const roll = rng();
      let count = 0;
      // Realistic deterministic wave for visual demonstration only
      if (w >= 28 && w <= 31 && d >= 0 && d <= 6) {
        count = 2 + Math.floor(rng() * 6);
      } else if (roll > 0.48) {
        count = 1 + Math.floor(Math.pow(rng(), 2) * 8);
      }
      totalContributions += count;

      if (count > 0) {
        if (run === 0) runStart = iso;
        run += 1;
        if (run >= longestStreak) {
          longestStreak = run;
          longestStart = runStart;
          longestEnd = iso;
        }
      } else {
        run = 0;
        runStart = null;
      }

      days.push({ date: iso, count, weekday: cursor.getUTCDay() });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    weeks.push({ days });
  }

  return {
    isSample: true,
    user: {
      login: config?.github?.username || 'Mudassir017',
      name: config?.profile?.fullName || 'Nezamul Haque',
      followers: 1,
      publicRepos: 21,
    },
    stats: {
      commits: 240,
      pullRequests: 14,
      issues: 9,
      stars: 6,
      publicRepos: 21,
    },
    contributions: {
      totalContributions,
      currentStreak: 4,
      longestStreak,
      longestStreakStart: longestStart,
      longestStreakEnd: longestEnd,
      weeks,
    },
    languages: [
      { name: 'Java', size: 428739, percentage: 56.2 },
      { name: 'JavaScript', size: 170152, percentage: 22.3 },
      { name: 'CSS', size: 112600, percentage: 14.8 },
      { name: 'HTML', size: 51100, percentage: 6.7 },
    ],
    repositories: [],
  };
}
