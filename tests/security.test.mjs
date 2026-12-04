import test from "node:test";
import assert from "node:assert/strict";

import {
    mkdtemp,
    writeFile,
    rm
} from "node:fs/promises";

import { tmpdir } from "node:os";
import { join } from "node:path";

import {
    assertRecord,
    assertCount,
    assertDate,
    validateProfile,
    validateContributionCalendar,
    isEligiblePublicRepository,
    validateLanguageResponse
} from "../scripts/data-validation.mjs";

import {
    createGitHubClient
} from "../scripts/github-api.mjs";

import {
    scanText,
    scanDirectory,
    expectedFiles
} from "../scripts/scan-secrets.mjs";

function calendarFixture() {
    const days = Array.from({ length: 365 }, (_, index) => {
        const date = new Date("2025-01-01T00:00:00Z");
        date.setUTCDate(date.getUTCDate() + index);

        return {
            date: date.toISOString().slice(0, 10),
            contributionCount: 1
        };
    });

    const collection = {
        restrictedContributionsCount: 10,
        contributionCalendar: {
            totalContributions: 365
        }
    };

    return { collection, days };
}

function validateCalendar(fixture) {
    return validateContributionCalendar(
        fixture.collection,
        fixture.days,
        "2025-01-01",
        "2025-12-31"
    );
}

test("rejects invalid API record types", () => {
    for (const value of [null, [], 5, "invalid"]) {
        assert.throws(() => assertRecord(value, "record"));
    }
});

test("rejects invalid numeric values", () => {
    for (const value of [
        -1, 1.5, NaN, Infinity, "10",
        null, Number.MAX_SAFE_INTEGER + 1
    ]) {
        assert.throws(() => assertCount(value, "count"));
    }

    assert.equal(assertCount(0, "count"), 0);
});

test("rejects malformed or impossible dates", () => {
    for (const value of [
        "2025-02-29",
        "2026-13-01",
        "2026-04-31",
        "2026-1-01",
        "invalid"
    ]) {
        assert.throws(() => assertDate(value));
    }

    assert.equal(assertDate("2024-02-29"), "2024-02-29");
});

test("rejects unexpected profile identity", () => {
    assert.throws(() => validateProfile({
        login: "unexpected-user",
        public_repos: 1,
        followers: 0,
        following: 0
    }, "sedatonuc"), /Unexpected profile identity/);
});

test("rejects negative public repository count", () => {
    assert.throws(() => validateProfile({
        login: "sedatonuc",
        public_repos: -1,
        followers: 0,
        following: 0
    }, "sedatonuc"));
});

test("accepts valid 365-day calendar", () => {
    assert.equal(validateCalendar(calendarFixture()).length, 365);
});

test("rejects incomplete contribution calendar", () => {
    const fixture = calendarFixture();
    fixture.days.pop();

    assert.throws(() => validateCalendar(fixture), /length/);
});

test("rejects duplicate contribution dates", () => {
    const fixture = calendarFixture();
    fixture.days[1].date = fixture.days[0].date;

    assert.throws(() => validateCalendar(fixture), /continuity/);
});

test("rejects negative daily contributions", () => {
    const fixture = calendarFixture();
    fixture.days[10].contributionCount = -1;

    assert.throws(() => validateCalendar(fixture));
});

test("rejects inconsistent contribution totals", () => {
    const fixture = calendarFixture();
    fixture.collection.contributionCalendar.totalContributions = 999;

    assert.throws(() => validateCalendar(fixture), /integrity/);
});

test("rejects inconsistent restricted contributions", () => {
    const fixture = calendarFixture();
    fixture.collection.restrictedContributionsCount = 999;

    assert.throws(() => validateCalendar(fixture), /restricted/);
});

test("repository eligibility fails closed", () => {
    const valid = {
        name: "public-example",
        private: false,
        fork: false,
        archived: false,
        owner: { login: "sedatonuc" }
    };

    assert.equal(
        isEligiblePublicRepository(valid, "sedatonuc"),
        true
    );

    for (const patch of [
        { private: true },
        { private: undefined },
        { fork: true },
        { fork: undefined },
        { archived: true },
        { archived: undefined },
        { name: "sedatonuc" },
        { name: "" },
        { owner: null },
        { owner: { login: "other-user" } }
    ]) {
        assert.equal(
            isEligiblePublicRepository(
                { ...valid, ...patch },
                "sedatonuc"
            ),
            false
        );
    }
});

test("rejects malformed language data", () => {
    for (const value of [
        [],
        null,
        { "C#": -1 },
        { "C#": "100" },
        { "": 10 },
        { "bad\nname": 10 }
    ]) {
        assert.throws(() => validateLanguageResponse(value));
    }

    assert.deepEqual(
        validateLanguageResponse({ "C#": 100 }),
        { "C#": 100 }
    );
});

test("API explicitly rejects HTTP redirects", async (t) => {
    const mock = t.mock.method(
        globalThis,
        "fetch",
        async (url, options) => {
            assert.equal(
                url,
                "https://api.github.com/users/sedatonuc"
            );

            assert.equal(options.redirect, "error");

            return {
                ok: true,
                json: async () => ({
                    login: "sedatonuc",
                    public_repos: 1,
                    followers: 0,
                    following: 0
                })
            };
        }
    );

    await createGitHubClient("synthetic-test-token")
        .getProfile("sedatonuc");

    assert.equal(mock.mock.callCount(), 1);
});

test("detects synthetic GitHub credentials", () => {
    const examples = [
        "gh" + "p_" + "A".repeat(36),
        "gh" + "s_" + "B".repeat(36),
        "github_" + "pat_" + "C".repeat(60)
    ];

    for (const value of examples) {
        assert.ok(scanText(value).length > 0);
    }
});

test("detects synthetic AWS credentials", () => {
    const value = "AK" + "IA" + "A".repeat(16);
    assert.ok(scanText(value).includes("AWS access key"));
});

test("detects synthetic OpenAI credentials", () => {
    const value = "s" + "k-proj-" + "A".repeat(40);
    assert.ok(scanText(value).includes("OpenAI API key"));
});

test("detects synthetic private key markers", () => {
    const value = "-----BEGIN " + "RSA PRIVATE KEY-----";
    assert.ok(scanText(value).includes("Private key"));
});

test("detects synthetic Slack credentials", () => {
    const value = "xox" + "b-" + "A".repeat(24);
    assert.ok(scanText(value).includes("Slack token"));
});

test("detects credential-bearing connection URLs", () => {
    const value = "postgresql://" +
        "example-user:" +
        "synthetic-value@localhost/example";

    assert.ok(
        scanText(value).includes("Credential-bearing URL")
    );
});

test("detects plaintext credential assignment", () => {
    const value = "pass" + "word=" + "synthetic-value";

    assert.ok(
        scanText(value).includes("Plaintext credential assignment")
    );
});

test("detects runtime secret without known prefix", () => {
    const secret = "synthetic-runtime-credential";

    assert.ok(
        scanText(`<text>${secret}</text>`, [secret])
            .includes("Runtime credential exposure")
    );
});

test("detects XML numeric encoded credentials", () => {
    const token = "gh" + "p_" + "A".repeat(36);

    const encoded = Array.from(token)
        .map(character => `&#${character.charCodeAt(0)};`)
        .join("");

    assert.ok(scanText(encoded).length > 0);
});

test("allows harmless analytics text", () => {
    assert.deepEqual(
        scanText("<text>75 contributions</text>"),
        []
    );
});

async function withFixture(callback) {
    const directory = await mkdtemp(
        join(tmpdir(), "profile-security-")
    );

    try {
        for (const name of expectedFiles) {
            await writeFile(
                join(directory, name),
                "<svg><text>Safe fixture</text></svg>"
            );
        }

        await callback(directory);
    } finally {
        await rm(directory, {
            recursive: true,
            force: true
        });
    }
}

test("scanner accepts clean file inventory", async () => {
    await withFixture(directory => scanDirectory(directory));
});

test("scanner rejects unexpected files", async () => {
    await withFixture(async directory => {
        await writeFile(
            join(directory, "unexpected.txt"),
            "synthetic"
        );

        await assert.rejects(
            scanDirectory(directory),
            /inventory/
        );
    });
});

test("scanner rejects empty files", async () => {
    await withFixture(async directory => {
        await writeFile(
            join(directory, expectedFiles[0]),
            ""
        );

        await assert.rejects(
            scanDirectory(directory),
            /Invalid analytics file/
        );
    });
});

test("scanner rejects oversized files", async () => {
    await withFixture(async directory => {
        await writeFile(
            join(directory, expectedFiles[0]),
            "A".repeat(262145)
        );

        await assert.rejects(
            scanDirectory(directory),
            /Invalid analytics file/
        );
    });
});

test("scanner rejects credentials without revealing value", async () => {
    await withFixture(async directory => {
        const secret = "gh" + "p_" + "Z".repeat(36);

        await writeFile(
            join(directory, expectedFiles[0]),
            `<text>${secret}</text>`
        );

        await assert.rejects(
            scanDirectory(directory),
            error => {
                assert.match(error.message, /Security scan rejected/);
                assert.ok(!error.message.includes(secret));

                return true;
            }
        );
    });
});
