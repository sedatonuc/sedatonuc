export function assertRecord(value, label) {
    if (
        value === null ||
        typeof value !== "object" ||
        Array.isArray(value)
    ) {
        throw new Error(`Invalid ${label}.`);
    }

    return value;
}

export function assertCount(value, label) {
    if (!Number.isSafeInteger(value) || value < 0) {
        throw new Error(`Invalid ${label}.`);
    }

    return value;
}

export function assertDate(value) {
    if (
        typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
        throw new Error("Invalid contribution date.");
    }

    const parsed = new Date(`${value}T00:00:00.000Z`);

    if (
        Number.isNaN(parsed.getTime()) ||
        parsed.toISOString().slice(0, 10) !== value
    ) {
        throw new Error("Invalid contribution date.");
    }

    return value;
}

export function validateProfile(profile, username) {
    assertRecord(profile, "profile response");

    if (
        typeof profile.login !== "string" ||
        profile.login.toLowerCase() !== username.toLowerCase()
    ) {
        throw new Error("Unexpected profile identity.");
    }

    assertCount(profile.public_repos, "public repository count");
    assertCount(profile.followers, "follower count");
    assertCount(profile.following, "following count");

    return profile;
}

export function validateContributionCalendar(
    collection,
    days,
    startDate,
    endDate
) {
    assertRecord(collection, "contribution collection");
    assertRecord(
        collection.contributionCalendar,
        "contribution calendar"
    );

    assertDate(startDate);
    assertDate(endDate);

    if (!Array.isArray(days) || days.length !== 365) {
        throw new Error("Invalid contribution calendar length.");
    }

    const total = assertCount(
        collection.contributionCalendar.totalContributions,
        "total contribution count"
    );

    const restricted = assertCount(
        collection.restrictedContributionsCount,
        "restricted contribution count"
    );

    if (restricted > total) {
        throw new Error("Inconsistent restricted contribution count.");
    }

    const cursor = new Date(`${startDate}T00:00:00.000Z`);
    let calculatedTotal = 0;

    for (const day of days) {
        assertRecord(day, "contribution day");

        const date = assertDate(day.date);
        const expected = cursor.toISOString().slice(0, 10);

        if (date !== expected) {
            throw new Error("Contribution calendar continuity failed.");
        }

        calculatedTotal += assertCount(
            day.contributionCount,
            "daily contribution count"
        );

        if (!Number.isSafeInteger(calculatedTotal)) {
            throw new Error("Contribution total exceeds safe range.");
        }

        cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    if (
        days[days.length - 1].date !== endDate ||
        calculatedTotal !== total
    ) {
        throw new Error("Contribution calendar integrity failed.");
    }

    return days;
}

export function isEligiblePublicRepository(repository, username) {
    assertRecord(repository, "repository metadata");

    return (
        repository.private === false &&
        repository.fork === false &&
        repository.archived === false &&
        typeof repository.name === "string" &&
        repository.name.length > 0 &&
        repository.name.toLowerCase() !== username.toLowerCase() &&
        typeof repository.owner?.login === "string" &&
        repository.owner.login.toLowerCase() === username.toLowerCase()
    );
}

export function validateLanguageResponse(languages) {
    assertRecord(languages, "language response");

    for (const [name, bytes] of Object.entries(languages)) {
        if (
            name.length === 0 ||
            name.length > 100 ||
            /[\u0000-\u001f\u007f]/u.test(name)
        ) {
            throw new Error("Invalid programming language name.");
        }

        assertCount(bytes, "language byte count");
    }

    return languages;
}
