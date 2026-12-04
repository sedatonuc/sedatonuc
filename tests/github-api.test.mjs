import test from "node:test";
import assert from "node:assert/strict";

import {
    createGitHubClient,
    calculateStreaks
} from "../scripts/github-api.mjs";

const day = (date, contributionCount) => ({
    date,
    contributionCount
});

test("rejects missing authentication token", () => {
    assert.throws(
        () => createGitHubClient(""),
        /token is required/
    );
});

test("calculates empty contribution history", () => {
    assert.deepEqual(
        calculateStreaks([], "2026-12-04"),
        {
            currentStreak: 0,
            longestStreak: 0
        }
    );
});

test("calculates consecutive active days", () => {
    const days = [
        day("2026-12-02", 2),
        day("2026-12-03", 4),
        day("2026-12-04", 1)
    ];

    assert.deepEqual(
        calculateStreaks(days, "2026-12-04"),
        {
            currentStreak: 3,
            longestStreak: 3
        }
    );
});

test("preserves current streak before today's activity", () => {
    const days = [
        day("2026-12-02", 1),
        day("2026-12-03", 2),
        day("2026-12-04", 0)
    ];

    assert.deepEqual(
        calculateStreaks(days, "2026-12-04"),
        {
            currentStreak: 2,
            longestStreak: 2
        }
    );
});

test("breaks streak after inactivity", () => {
    const days = [
        day("2026-12-01", 4),
        day("2026-12-02", 3),
        day("2026-12-03", 0),
        day("2026-12-04", 0)
    ];

    assert.deepEqual(
        calculateStreaks(days, "2026-12-04"),
        {
            currentStreak: 0,
            longestStreak: 2
        }
    );
});

test("handles missing calendar dates", () => {
    const days = [
        day("2026-12-01", 1),
        day("2026-12-03", 1),
        day("2026-12-04", 1)
    ];

    assert.deepEqual(
        calculateStreaks(days, "2026-12-04"),
        {
            currentStreak: 2,
            longestStreak: 2
        }
    );
});

test("handles year boundaries", () => {
    const days = [
        day("2025-12-31", 1),
        day("2026-01-01", 1)
    ];

    assert.deepEqual(
        calculateStreaks(days, "2026-01-01"),
        {
            currentStreak: 2,
            longestStreak: 2
        }
    );
});

test("handles unordered calendar entries", () => {
    const days = [
        day("2026-12-04", 1),
        day("2026-12-02", 1),
        day("2026-12-03", 1)
    ];

    assert.deepEqual(
        calculateStreaks(days, "2026-12-04"),
        {
            currentStreak: 3,
            longestStreak: 3
        }
    );
});

test("maps public profile data", async (t) => {
    t.mock.method(globalThis, "fetch", async () => ({
        ok: true,
        json: async () => ({
            login: "example",
            public_repos: 3,
            followers: 2,
            following: 1
        })
    }));

    const client = createGitHubClient("test-token");

    assert.deepEqual(
        await client.getProfile("example"),
        {
            login: "example",
            publicRepositories: 3,
            followers: 2,
            following: 1
        }
    );
});

test("rejects failed API responses", async (t) => {
    t.mock.method(globalThis, "fetch", async () => ({
        ok: false,
        status: 403
    }));

    const client = createGitHubClient("test-token");

    await assert.rejects(
        client.getProfile("example"),
        /GitHub API error: 403/
    );
});

test("rejects GraphQL errors", async (t) => {
    t.mock.method(globalThis, "fetch", async () => ({
        ok: true,
        json: async () => ({
            errors: [{ message: "Access denied" }]
        })
    }));

    const client = createGitHubClient("test-token");

    await assert.rejects(
        client.getContributions("example"),
        /GraphQL request failed/
    );
});

test("excludes private, forked and profile repositories", async (t) => {
    const requestedUrls = [];

    const repository = (name, extra = {}) => ({
        name,
        private: false,
        fork: false,
        archived: false,
        owner: { login: "example" },
        ...extra
    });

    t.mock.method(globalThis, "fetch", async (url) => {
        requestedUrls.push(url);

        if (url.includes("/users/example/repos?")) {
            return {
                ok: true,
                json: async () => [
                    repository("example"),
                    repository("private-project", {
                        private: true
                    }),
                    repository("forked-project", {
                        fork: true
                    }),
                    repository("archived-project", {
                        archived: true
                    }),
                    repository("public-project")
                ]
            };
        }

        if (url.endsWith("/public-project/languages")) {
            return {
                ok: true,
                json: async () => ({
                    "C#": 750,
                    TypeScript: 250
                })
            };
        }

        throw new Error("Unexpected API request.");
    });

    const client = createGitHubClient("test-token");
    const result = await client.getLanguages("example");

    assert.equal(result.repositoryCount, 1);
    assert.equal(result.totalBytes, 1000);
    assert.equal(result.languages.length, 2);
    assert.equal(result.languages[0].name, "C#");
    assert.equal(result.languages[0].percentage, 75);
    assert.equal(result.languages[1].percentage, 25);
    assert.equal(requestedUrls.length, 2);
});
