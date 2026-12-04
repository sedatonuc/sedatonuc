import { mkdir, writeFile } from "node:fs/promises";

import {
    createGitHubClient,
    calculateStreaks
} from "./github-api.mjs";

import {
    renderStatistics,
    renderConsistency,
    renderActivity,
    renderLanguages
} from "./svg-renderer.mjs";

const token = process.env.PROFILE_ANALYTICS_TOKEN;
const username = "sedatonuc";

async function main() {
    const client = createGitHubClient(token);

    const [profile, contributions, languages] = await Promise.all([
        client.getProfile(username),
        client.getContributions(username),
        client.getLanguages(username)
    ]);

    const uniqueDays = new Set(
        contributions.days.map(day => day.date)
    ).size;

    const total = contributions.days.reduce(
        (sum, day) => sum + day.contributionCount,
        0
    );

    if (
        contributions.days.length !== 365 ||
        uniqueDays !== 365 ||
        total !== contributions.totalContributions
    ) {
        throw new Error("Contribution calendar validation failed.");
    }

    const streaks = calculateStreaks(
        contributions.days,
        contributions.to
    );

    const data = { profile, contributions, streaks, languages };

    const output = new URL(
        "../assets/analytics/",
        import.meta.url
    );

    const cards = {
        "github-stats.svg": renderStatistics(data),
        "development-consistency.svg": renderConsistency(data),
        "contribution-activity.svg": renderActivity(data),
        "top-languages.svg": renderLanguages(data)
    };

    await mkdir(output, { recursive: true });

    for (const [name, content] of Object.entries(cards)) {
        await writeFile(
            new URL(name, output),
            content.replace(/[ \t]+$/gm, "").trimEnd() + "\n",
            "utf8"
        );

        console.log(`GENERATED: ${name}`);
    }

    console.log("STATUS: PROFILE ANALYTICS GENERATED");
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
