export const theme = Object.freeze({
    background: "#101827",
    border: "#263B55",
    accent: "#60A5FA",
    text: "#F1F5F9",
    muted: "#94A3B8",
    secondary: "#CBD5E1"
});

export function escapeXml(value) {
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

function text(x, y, value, size = 14,
              color = theme.text, weight = 400,
              anchor = "start") {
    return `<text x="${x}" y="${y}"
        fill="${color}"
        font-size="${size}"
        font-weight="${weight}"
        text-anchor="${anchor}"
        font-family="Segoe UI, Arial, sans-serif"
        >${escapeXml(value)}</text>`;
}

function card(width, height, title, content) {
    return `<svg xmlns="http://www.w3.org/2000/svg"
        width="${width}" height="${height}"
        viewBox="0 0 ${width} ${height}"
        role="img" aria-label="${escapeXml(title)}">
        <title>${escapeXml(title)}</title>
        <rect x="0.5" y="0.5"
            width="${width - 1}" height="${height - 1}"
            rx="14" fill="${theme.background}"
            stroke="${theme.border}"/>
        ${content}
    </svg>`;
}

export function renderStatistics(data) {
    const {
        profile,
        contributions,
        streaks
    } = data;

    const activeDays = contributions.days.filter(
        day => day.contributionCount > 0
    ).length;

    const metrics = [
        ["Total contributions", contributions.totalContributions],
        ["Restricted contributions", contributions.restrictedContributions],
        ["Active days", activeDays],
        ["Current streak", `${streaks.currentStreak}d`],
        ["Longest streak", `${streaks.longestStreak}d`],
        ["Public repositories", profile.publicRepositories]
    ];

    const cells = metrics.map(([label, value], index) => {
        const x = 140 + (index % 3) * 260;
        const y = 145 + Math.floor(index / 3) * 100;

        return `
            ${text(x, y, value, 32, theme.accent, 700, "middle")}
            ${text(x, y + 27, label, 14, theme.secondary, 400, "middle")}
        `;
    }).join("");

    return card(800, 340, "GitHub Development Activity", `
        ${text(30, 40, "GitHub Development Activity", 23, theme.accent, 600)}
        ${text(30, 66, "ROLLING 365-DAY OVERVIEW", 12, theme.muted)}

        <line x1="30" y1="85" x2="770" y2="85"
            stroke="${theme.border}"/>

        ${cells}

        <line x1="30" y1="285" x2="770" y2="285"
            stroke="${theme.border}"/>

        ${text(30, 316,
            `${contributions.from} - ${contributions.to}`,
            12, theme.muted)}

        ${text(770, 316, "Automated Profile Analytics",
            12, theme.muted, 400, "end")}
    `);
}

export function renderConsistency(data) {
    const { contributions, streaks } = data;

    const totalDays = contributions.days.length;

    const activeDays = contributions.days.filter(
        day => day.contributionCount > 0
    ).length;

    const inactiveDays = totalDays - activeDays;
    const ratio = totalDays ? activeDays / totalDays : 0;
    const circumference = 2 * Math.PI * 66;

    const metrics = [
        ["Active days", activeDays],
        ["Inactive days", inactiveDays],
        ["Current streak", `${streaks.currentStreak}d`],
        ["Longest streak", `${streaks.longestStreak}d`]
    ];

    const rows = metrics.map(([label, value], index) => {
        const y = 105 + index * 39;

        return `
            ${text(290, y, label, 16, theme.secondary)}
            ${text(750, y, value, 18, theme.text, 600, "end")}
        `;
    }).join("");

    return card(800, 300, "Development Consistency", `
        ${text(30, 40, "Development Consistency", 23, theme.accent, 600)}

        <line x1="30" y1="62" x2="770" y2="62"
            stroke="${theme.border}"/>

        <circle cx="145" cy="163" r="66"
            fill="none" stroke="${theme.border}"
            stroke-width="12"/>

        ${ratio > 0 ? `
            <circle cx="145" cy="163" r="66"
                fill="none" stroke="${theme.accent}"
                stroke-width="12"
                stroke-linecap="round"
                stroke-dasharray="${ratio * circumference} ${circumference}"
                transform="rotate(-90 145 163)"/>
        ` : ""}

        ${text(145, 160, `${(ratio * 100).toFixed(1)}%`,
            28, theme.text, 700, "middle")}

        ${text(145, 182, "ACTIVE DAYS",
            11, theme.muted, 400, "middle")}

        ${rows}

        <line x1="30" y1="252" x2="770" y2="252"
            stroke="${theme.border}"/>

        ${text(30, 278, "Contribution consistency over the last 365 days",
            12, theme.muted)}
    `);
}


export function renderActivity(data) {
    const { contributions } = data;

    const colors = [
        "#1E293B",
        "#1E3A5F",
        "#1D4ED8",
        "#3B82F6",
        "#93C5FD"
    ];

    const firstDate = new Date(
        `${contributions.from}T00:00:00Z`
    );

    const offset = firstDate.getUTCDay();

    const maximum = Math.max(
        1,
        ...contributions.days.map(
            day => day.contributionCount
        )
    );

    const months = [
        "Jan", "Feb", "Mar", "Apr",
        "May", "Jun", "Jul", "Aug",
        "Sep", "Oct", "Nov", "Dec"
    ];

    function level(count) {
        if (count === 0) return 0;
        return Math.min(
            4,
            Math.max(1, Math.ceil(count / maximum * 4))
        );
    }

    let monthLabels = "";
    let previousMonth = -1;
    let previousLabelColumn = -5;

    const cells = contributions.days.map((day, index) => {
        const position = index + offset;
        const column = Math.floor(position / 7);
        const row = position % 7;

        const x = 60 + column * 13;
        const y = 105 + row * 15;

        const date = new Date(`${day.date}T00:00:00Z`);
        const month = date.getUTCMonth();

        if (month !== previousMonth) {
            if (column - previousLabelColumn >= 3) {
                monthLabels += text(
                    x, 92, months[month],
                    11, theme.muted
                );

                previousLabelColumn = column;
            }

            previousMonth = month;
        }

        const color = colors[level(day.contributionCount)];

        return `
            <rect x="${x}" y="${y}"
                width="11" height="12" rx="2"
                fill="${color}">
                <title>${escapeXml(
                    `${day.date}: ${day.contributionCount} contributions`
                )}</title>
            </rect>
        `;
    }).join("");

    const legend = colors.map((color, index) => `
        <rect x="${630 + index * 17}" y="237"
            width="13" height="13" rx="2"
            fill="${color}"/>
    `).join("");

    return card(800, 280, "Contribution Activity", `
        ${text(30, 40, "Contribution Activity",
            23, theme.accent, 600)}

        ${text(30, 63, "365-DAY DEVELOPMENT HISTORY",
            12, theme.muted)}

        ${monthLabels}

        ${text(20, 130, "Mon", 11, theme.muted)}
        ${text(20, 160, "Wed", 11, theme.muted)}
        ${text(20, 190, "Fri", 11, theme.muted)}

        ${cells}

        <line x1="30" y1="220" x2="770" y2="220"
            stroke="${theme.border}"/>

        ${text(30, 249,
            `${contributions.totalContributions} contributions`,
            13, theme.secondary)}

        ${text(620, 248, "Less",
            11, theme.muted, 400, "end")}

        ${legend}

        ${text(725, 248, "More",
            11, theme.muted)}
    `);
}


export function renderLanguages(data) {
    const { languages: analytics } = data;

    const palette = {
        "C#": "#178600",
        "TypeScript": "#3178C6",
        "JavaScript": "#F1E05A",
        "HTML": "#E34C26",
        "CSS": "#563D7C",
        "Python": "#3572A5",
        "SQL": "#E38C00",
        "PowerShell": "#012456",
        "Shell": "#89E051",
        "Rust": "#DEA584",
        "Java": "#B07219",
        "Go": "#00ADD8",
        "C++": "#F34B7D",
        "Dockerfile": "#384D54",
        "Other": "#64748B"
    };

    const header = `
        ${text(30, 40, "Programming Languages",
            23, theme.accent, 600)}

        ${text(30, 64, "PUBLIC REPOSITORY ANALYTICS",
            12, theme.muted)}

        <line x1="30" y1="82" x2="770" y2="82"
            stroke="${theme.border}"/>
    `;

    if (analytics.languages.length === 0) {
        return card(800, 220, "Programming Languages", `
            ${header}

            ${text(400, 132,
                "Public portfolio projects are being developed.",
                16, theme.secondary, 500, "middle")}

            ${text(400, 160,
                "Language statistics will appear as projects are published.",
                13, theme.muted, 400, "middle")}

            ${text(400, 190,
                "Private repositories are excluded.",
                12, theme.muted, 400, "middle")}
        `);
    }

    const visible = analytics.languages.slice(0, 6);
    const remaining = analytics.languages.slice(6);

    if (remaining.length > 0) {
        visible.push({
            name: "Other",
            percentage: remaining.reduce(
                (sum, language) => sum + language.percentage, 0
            )
        });
    }

    let position = 30;

    const segments = visible.map(language => {
        const width = language.percentage / 100 * 740;
        const color = Object.hasOwn(palette, language.name)
            ? palette[language.name]
            : "#64748B";

        const segment = `
            <rect x="${position.toFixed(3)}" y="102"
                width="${width.toFixed(3)}" height="16"
                fill="${color}"/>
        `;

        position += width;

        return segment;
    }).join("");

    const rows = visible.map((language, index) => {
        const y = 150 + index * 32;
        const color = Object.hasOwn(palette, language.name)
            ? palette[language.name]
            : "#64748B";

        const label = language.name.length > 65
            ? language.name.slice(0, 62) + "..."
            : language.name;

        return `
            <circle cx="38" cy="${y - 5}" r="6"
                fill="${color}"/>

            ${text(56, y, label,
                15, theme.secondary)}

            ${text(770, y,
                `${language.percentage.toFixed(1)}%`,
                15, theme.text, 600, "end")}
        `;
    }).join("");

    const footerY = 160 + visible.length * 32;

    return card(
        800,
        footerY + 40,
        "Programming Languages",
        `
            ${header}

            <defs>
                <clipPath id="language-bar">
                    <rect x="30" y="102"
                        width="740" height="16" rx="8"/>
                </clipPath>
            </defs>

            <g clip-path="url(#language-bar)">
                ${segments}
            </g>

            ${rows}

            <line x1="30" y1="${footerY - 12}"
                x2="770" y2="${footerY - 12}"
                stroke="${theme.border}"/>

            ${text(30, footerY + 14,
                `Public repositories analyzed: ${analytics.repositoryCount}`,
                12, theme.muted)}

            ${text(770, footerY + 14,
                "Source code distribution by bytes",
                12, theme.muted, 400, "end")}
        `
    );
}
