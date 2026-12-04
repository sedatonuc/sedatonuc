import {
    validateProfile,
    validateContributionCalendar,
    isEligiblePublicRepository,
    validateLanguageResponse
} from "./data-validation.mjs";

const API_URL = "https://api.github.com";

export function createGitHubClient(token) {
    if (!token) {
        throw new Error("GitHub authentication token is required.");
    }

    async function request(path, options = {}) {
        const response = await fetch(`${API_URL}${path}`, {
            ...options,
            headers: {
                Accept: "application/vnd.github+json",
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
                "X-GitHub-Api-Version": "2022-11-28"
            },
            redirect: "error",
            signal: AbortSignal.timeout(30000)
        });

        if (!response.ok) {
            throw new Error(`GitHub API error: ${response.status}`);
        }

        return response.json();
    }

    async function getProfile(username) {
        const profile = await request(
            `/users/${encodeURIComponent(username)}`
        );

        return {
            login: validateProfile(profile, username).login,
            publicRepositories: profile.public_repos,
            followers: profile.followers,
            following: profile.following
        };
    }

    async function getContributions(username) {
        const query = `
            query($login: String!, $from: DateTime!, $to: DateTime!) {
                user(login: $login) {
                    contributionsCollection(from: $from, to: $to) {
                        restrictedContributionsCount
                        contributionCalendar {
                            totalContributions
                            weeks {
                                contributionDays {
                                    date
                                    contributionCount
                                }
                            }
                        }
                    }
                }
            }
        `;

        const to = new Date();
        const from = new Date(to);

        from.setUTCHours(0, 0, 0, 0);
        from.setUTCDate(from.getUTCDate() - 364);

        const result = await request("/graphql", {
            method: "POST",
            body: JSON.stringify({
                query,
                variables: {
                    login: username,
                    from: from.toISOString(),
                    to: to.toISOString()
                }
            })
        });

        if (result.errors || !result.data?.user) {
            throw new Error("GitHub GraphQL request failed.");
        }

        const collection =
            result.data.user.contributionsCollection;

        const calendar = collection.contributionCalendar;

        const startDate = from.toISOString().slice(0, 10);
        const endDate = to.toISOString().slice(0, 10);

        const days = calendar.weeks
            .flatMap(week => week.contributionDays)
            .filter(day => day.date >= startDate &&
                           day.date <= endDate)
            .sort((a, b) => a.date.localeCompare(b.date));

        validateContributionCalendar(
            collection,
            days,
            startDate,
            endDate
        );

        return {
            from: startDate,
            to: endDate,
            totalContributions: calendar.totalContributions,
            restrictedContributions:
                collection.restrictedContributionsCount,
            days
        };
    }

    async function getLanguages(username) {
        const totals = new Map();
        const owner = encodeURIComponent(username);

        let page = 1;
        let repositoryCount = 0;

        while (true) {
            const repositories = await request(
                `/users/${owner}/repos?type=owner&per_page=100&page=${page}`
            );

            if (!Array.isArray(repositories)) {
                throw new Error("Invalid repository response.");
            }

            for (const repository of repositories) {
                if (!isEligiblePublicRepository(repository, username)) {
                    continue;
                }

                const name = encodeURIComponent(repository.name);

                const languages = await request(
                    `/repos/${owner}/${name}/languages`
                );

                repositoryCount++;

                for (const [language, bytes] of Object.entries(validateLanguageResponse(languages))) {
                    if (!Number.isSafeInteger(bytes) || bytes < 0) {
                        throw new Error("Invalid language byte count.");
                    }

                    totals.set(
                        language,
                        (totals.get(language) ?? 0) + bytes
                    );
                }
            }

            if (repositories.length < 100) break;

            page++;

            if (page > 100) {
                throw new Error("Repository pagination limit exceeded.");
            }
        }

        const totalBytes = [...totals.values()].reduce(
            (sum, bytes) => sum + bytes, 0
        );

        const languages = [...totals.entries()]
            .filter(([, bytes]) => bytes > 0)
            .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
            .map(([name, bytes]) => ({
                name,
                bytes,
                percentage: totalBytes
                    ? bytes / totalBytes * 100
                    : 0
            }));

        return {
            repositoryCount,
            totalBytes,
            languages
        };
    }

    return { getProfile, getContributions, getLanguages };
}

export function calculateStreaks(days, today) {
    const counts = new Map(
        days.map(day => [day.date, day.contributionCount])
    );

    const sorted = [...counts.keys()].sort();

    function previousDate(date) {
        const value = new Date(`${date}T00:00:00Z`);
        value.setUTCDate(value.getUTCDate() - 1);
        return value.toISOString().slice(0, 10);
    }

    let longest = 0;
    let running = 0;
    let previous = null;

    for (const date of sorted) {
        if ((counts.get(date) ?? 0) > 0) {
            running = previous === previousDate(date)
                ? running + 1
                : 1;

            longest = Math.max(longest, running);
        } else {
            running = 0;
        }

        previous = date;
    }

    let cursor = today;

    if (!(counts.get(cursor) > 0)) {
        cursor = previousDate(cursor);
    }

    let current = 0;

    while ((counts.get(cursor) ?? 0) > 0) {
        current++;
        cursor = previousDate(cursor);
    }

    return {
        currentStreak: current,
        longestStreak: longest
    };
}
