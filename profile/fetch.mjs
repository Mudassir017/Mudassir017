import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const OUTPUT_PATH = path.join(__dirname, 'data', 'github.json');
const GRAPHQL_ENDPOINT = 'https://api.github.com/graphql';

const INITIAL_QUERY = `
  query ProfileInitial($login: String!, $repoCursor: String) {
    user(login: $login) {
      login
      name
      followers {
        totalCount
      }
      publicRepoCount: repositories(privacy: PUBLIC) {
        totalCount
      }
      contributionsCollection {
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        totalRepositoryContributions
        restrictedContributionsCount
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              weekday
            }
          }
        }
      }
      repositories(
        first: 100
        after: $repoCursor
        ownerAffiliations: OWNER
        privacy: PUBLIC
        orderBy: { field: UPDATED_AT, direction: DESC }
      ) {
        totalCount
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          name
          nameWithOwner
          url
          description
          isFork
          stargazerCount
          forkCount
          primaryLanguage {
            name
            color
          }
          languages(first: 20, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
                color
              }
            }
          }
        }
      }
    }
  }
`;

const REPOS_PAGE_QUERY = `
  query ProfileReposPage($login: String!, $repoCursor: String!) {
    user(login: $login) {
      repositories(
        first: 100
        after: $repoCursor
        ownerAffiliations: OWNER
        privacy: PUBLIC
        orderBy: { field: UPDATED_AT, direction: DESC }
      ) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          name
          nameWithOwner
          url
          description
          isFork
          stargazerCount
          forkCount
          primaryLanguage {
            name
            color
          }
          languages(first: 20, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
                color
              }
            }
          }
        }
      }
    }
  }
`;

function sanitizeMessage(message, token) {
  const text = String(message || 'Unknown error');
  return token ? text.split(token).join('[REDACTED]') : text;
}

async function graphqlRequest(query, variables, token) {
  const response = await fetch(GRAPHQL_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'Mudassir017-profile-cards',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!response.ok) {
    let bodyText = '';
    try {
      bodyText = await response.text();
    } catch {
      bodyText = '';
    }
    throw new Error(
      `GitHub GraphQL HTTP ${response.status} ${response.statusText}${bodyText ? `: ${bodyText.slice(0, 200)}` : ''}`
    );
  }

  const payload = await response.json();
  if (Array.isArray(payload.errors) && payload.errors.length > 0 && !payload.data) {
    const messages = payload.errors.map((e) => e.message).join('; ');
    throw new Error(`GitHub GraphQL error: ${messages}`);
  }
  return payload;
}

function computeStreaks(weeks = []) {
  const days = [];
  for (const week of weeks) {
    if (!week || !Array.isArray(week.contributionDays)) continue;
    for (const day of week.contributionDays) {
      if (day && typeof day.date === 'string') {
        days.push({
          date: day.date,
          count: Number(day.contributionCount) || 0,
          weekday: Number(day.weekday) || 0,
        });
      }
    }
  }

  days.sort((a, b) => a.date.localeCompare(b.date));

  let longestStreak = 0;
  let longestStart = null;
  let longestEnd = null;
  let run = 0;
  let runStart = null;

  for (const day of days) {
    if (day.count > 0) {
      if (run === 0) runStart = day.date;
      run += 1;
      if (run >= longestStreak) {
        longestStreak = run;
        longestStart = runStart;
        longestEnd = day.date;
      }
    } else {
      run = 0;
      runStart = null;
    }
  }

  // Current streak: count backwards from today, or yesterday if today has 0 so far.
  let currentStreak = 0;
  let currentStart = null;
  let currentEnd = null;
  if (days.length > 0) {
    let idx = days.length - 1;
    if (days[idx].count === 0 && idx > 0) {
      idx -= 1;
    }
    if (days[idx].count > 0) {
      currentEnd = days[idx].date;
      while (idx >= 0 && days[idx].count > 0) {
        currentStart = days[idx].date;
        currentStreak += 1;
        idx -= 1;
      }
    }
  }

  return {
    days,
    currentStreak,
    currentStreakStart: currentStart,
    currentStreakEnd: currentEnd,
    longestStreak,
    longestStreakStart: longestStart,
    longestStreakEnd: longestEnd,
  };
}

function aggregateLanguages(repositories) {
  const map = new Map();
  const nonForks = repositories.filter((repo) => repo && !repo.isFork);
  const source = nonForks.length > 0 ? nonForks : repositories;

  for (const repo of source) {
    const edges = repo?.languages?.edges || [];
    for (const edge of edges) {
      const name = edge?.node?.name;
      const size = Number(edge?.size) || 0;
      if (!name || size <= 0) continue;
      const prev = map.get(name) || { name, size: 0, color: edge?.node?.color || null };
      prev.size += size;
      if (!prev.color && edge?.node?.color) prev.color = edge.node.color;
      map.set(name, prev);
    }
  }

  const list = Array.from(map.values()).sort((a, b) => b.size - a.size);
  const totalBytes = list.reduce((sum, item) => sum + item.size, 0);
  return list.map((item) => ({
    ...item,
    percentage: totalBytes > 0 ? Number(((item.size / totalBytes) * 100).toFixed(2)) : 0,
  }));
}

async function main() {
  const token = process.env.GITHUB_TOKEN ? process.env.GITHUB_TOKEN.trim() : '';
  if (!token) {
    console.log(
      '[fetch] GITHUB_TOKEN is not set. Skipping live GitHub GraphQL fetch without error.\n' +
        '        To fetch live statistics, set GITHUB_TOKEN and run: npm run fetch'
    );
    return;
  }

  let config;
  try {
    const rawConfig = await fs.readFile(CONFIG_PATH, 'utf8');
    config = JSON.parse(rawConfig);
  } catch (err) {
    console.error(`[fetch] Could not read config at ${CONFIG_PATH}: ${err.message}`);
    return;
  }

  const username = config?.github?.username;
  if (!username) {
    console.error('[fetch] github.username is missing in profile/config.json.');
    return;
  }

  try {
    const initial = await graphqlRequest(INITIAL_QUERY, { login: username, repoCursor: null }, token);
    if (Array.isArray(initial.errors) && initial.errors.length > 0) {
      console.warn(
        `[fetch] GraphQL partial warnings: ${sanitizeMessage(initial.errors.map((e) => e.message).join('; '), token)}`
      );
    }

    const user = initial?.data?.user;
    if (!user) {
      console.error(`[fetch] GitHub user "${username}" was not returned by GraphQL API.`);
      return;
    }

    const allRepos = [...(user.repositories?.nodes || [])];
    let pageInfo = user.repositories?.pageInfo;

    while (pageInfo?.hasNextPage && pageInfo?.endCursor) {
      const nextPage = await graphqlRequest(
        REPOS_PAGE_QUERY,
        { login: username, repoCursor: pageInfo.endCursor },
        token
      );
      const conn = nextPage?.data?.user?.repositories;
      if (Array.isArray(conn?.nodes)) {
        allRepos.push(...conn.nodes);
      }
      pageInfo = conn?.pageInfo;
    }

    const collections = user.contributionsCollection || {};
    const calendar = collections.contributionCalendar || {};
    const weeks = Array.isArray(calendar.weeks) ? calendar.weeks : [];
    const streakInfo = computeStreaks(weeks);
    const languages = aggregateLanguages(allRepos);

    const totalStars = allRepos.reduce((sum, repo) => sum + (Number(repo?.stargazerCount) || 0), 0);
    const publicReposCount =
      Number(user.publicRepoCount?.totalCount) ||
      Number(user.repositories?.totalCount) ||
      allRepos.length;

    const data = {
      isSample: false,
      fetchedAt: new Date().toISOString(),
      user: {
        login: user.login || username,
        name: user.name || config?.profile?.fullName || username,
        followers: Number(user.followers?.totalCount) || 0,
        publicRepos: publicReposCount,
      },
      stats: {
        commits: Number(collections.totalCommitContributions) || 0,
        pullRequests: Number(collections.totalPullRequestContributions) || 0,
        issues: Number(collections.totalIssueContributions) || 0,
        stars: totalStars,
        publicRepos: publicReposCount,
        followers: Number(user.followers?.totalCount) || 0,
        restrictedContributions: Number(collections.restrictedContributionsCount) || 0,
      },
      contributions: {
        totalContributions: Number(calendar.totalContributions) || 0,
        currentStreak: streakInfo.currentStreak,
        currentStreakStart: streakInfo.currentStreakStart,
        currentStreakEnd: streakInfo.currentStreakEnd,
        longestStreak: streakInfo.longestStreak,
        longestStreakStart: streakInfo.longestStreakStart,
        longestStreakEnd: streakInfo.longestStreakEnd,
        weeks: weeks.map((w) => ({
          days: (w?.contributionDays || []).map((d) => ({
            date: d.date,
            count: Number(d.contributionCount) || 0,
            weekday: Number(d.weekday) || 0,
          })),
        })),
        dates: streakInfo.days.map((d) => ({ date: d.date, count: d.count })),
      },
      languages,
      repositories: allRepos.map((repo) => ({
        name: repo.name,
        nameWithOwner: repo.nameWithOwner,
        url: repo.url,
        description: repo.description,
        isFork: Boolean(repo.isFork),
        stars: Number(repo.stargazerCount) || 0,
        forks: Number(repo.forkCount) || 0,
        primaryLanguage: repo.primaryLanguage || null,
        languages: (repo.languages?.edges || []).map((e) => ({
          name: e.node?.name,
          color: e.node?.color,
          size: Number(e.size) || 0,
        })),
      })),
    };

    await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
    await fs.writeFile(OUTPUT_PATH, JSON.stringify(data, null, 2), 'utf8');
    console.log(
      `[fetch] Saved GitHub data for ${data.user.login} (${allRepos.length} repos, ` +
        `${data.contributions.totalContributions} contributions) to ${path.relative(ROOT_DIR, OUTPUT_PATH)}.`
    );
  } catch (err) {
    console.error(`[fetch] Failed to fetch GitHub data: ${sanitizeMessage(err.message, token)}`);
  }
}

await main();
