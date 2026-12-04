import test from "node:test";
import assert from "node:assert/strict";

import {
    escapeXml,
    renderStatistics,
    renderConsistency,
    renderActivity,
    renderLanguages
} from "../scripts/svg-renderer.mjs";

function fixture() {
    const from = "2025-12-05";

    const days = Array.from({ length: 365 }, (_, index) => {
        const date = new Date(`${from}T00:00:00Z`);
        date.setUTCDate(date.getUTCDate() + index);

        return {
            date: date.toISOString().slice(0, 10),
            contributionCount: index >= 362 ? 2 : 0
        };
    });

    return {
        profile: {
            login: "example",
            publicRepositories: 2
        },
        contributions: {
            from,
            to: "2026-12-04",
            totalContributions: 6,
            restrictedContributions: 0,
            days
        },
        streaks: {
            currentStreak: 3,
            longestStreak: 3
        },
        languages: {
            repositoryCount: 2,
            totalBytes: 1000,
            languages: [
                {
                    name: "C#",
                    bytes: 700,
                    percentage: 70
                },
                {
                    name: "TypeScript",
                    bytes: 300,
                    percentage: 30
                }
            ]
        }
    };
}

test("escapes XML special characters", () => {
    assert.equal(
        escapeXml(`<&>"'`),
        "&lt;&amp;&gt;&quot;&apos;"
    );
});

test("renders statistics card", () => {
    const svg = renderStatistics(fixture());

    assert.match(svg, /<svg /);
    assert.match(svg, /GitHub Development Activity/);
    assert.match(svg, /Total contributions/);
    assert.match(svg, /2025-12-05 - 2026-12-04/);
    assert.doesNotMatch(svg, /undefined|NaN|Infinity/);
});

test("renders contribution consistency", () => {
    const svg = renderConsistency(fixture());

    assert.match(svg, /Development Consistency/);
    assert.match(svg, /0\.8%/);
    assert.doesNotMatch(svg, /undefined|NaN|Infinity/);
});

test("renders zero activity without invalid values", () => {
    const data = fixture();

    data.contributions.days = data.contributions.days.map(
        day => ({ ...day, contributionCount: 0 })
    );

    data.streaks = {
        currentStreak: 0,
        longestStreak: 0
    };

    const svg = renderConsistency(data);

    assert.match(svg, /0\.0%/);
    assert.doesNotMatch(svg, /undefined|NaN|Infinity/);
});

test("renders all 365 contribution days", () => {
    const svg = renderActivity(fixture());

    const cells = svg.match(
        /<title>\d{4}-\d{2}-\d{2}: \d+ contributions<\/title>/g
    );

    assert.equal(cells.length, 365);
    assert.match(svg, /Contribution Activity/);
    assert.doesNotMatch(svg, /undefined|NaN|Infinity/);
});

test("renders public language distribution", () => {
    const svg = renderLanguages(fixture());

    assert.match(svg, /Programming Languages/);
    assert.match(svg, /C#/);
    assert.match(svg, /TypeScript/);
    assert.match(svg, /70\.0%/);
    assert.match(svg, /30\.0%/);
});

test("renders empty language state", () => {
    const data = fixture();

    data.languages = {
        repositoryCount: 0,
        totalBytes: 0,
        languages: []
    };

    const svg = renderLanguages(data);

    assert.match(
        svg,
        /Public portfolio projects are being developed/
    );

    assert.match(svg, /Private repositories are excluded/);
    assert.doesNotMatch(svg, /undefined|NaN|Infinity/);
});

test("escapes externally supplied language labels", () => {
    const data = fixture();

    data.languages.languages = [{
        name: "<script>",
        bytes: 1000,
        percentage: 100
    }];

    const svg = renderLanguages(data);

    assert.match(svg, /&lt;script&gt;/);
    assert.doesNotMatch(svg, /<script>/);
});

test("produces deterministic SVG output", () => {
    const data = fixture();

    for (const renderer of [
        renderStatistics,
        renderConsistency,
        renderActivity,
        renderLanguages
    ]) {
        assert.equal(renderer(data), renderer(data));
    }
});

test("normalizes generated SVG whitespace", () => {
    const data = fixture();

    for (const renderer of [
        renderStatistics,
        renderConsistency,
        renderActivity,
        renderLanguages
    ]) {
        const normalized = renderer(data)
            .replace(/[ \t]+$/gm, "")
            .trimEnd() + "\n";

        assert.doesNotMatch(normalized, /[ \t]+$/m);
        assert.match(normalized, /<\/svg>\n$/);
    }
});
