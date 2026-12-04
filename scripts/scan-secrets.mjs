import { readFile, readdir, lstat } from "node:fs/promises";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";

export const expectedFiles = Object.freeze([
    "contribution-activity.svg",
    "development-consistency.svg",
    "github-stats.svg",
    "top-languages.svg"
]);

const patterns = [
    {
        name: "GitHub access token",
        regex: /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/
    },
    {
        name: "GitHub fine-grained token",
        regex: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/
    },
    {
        name: "AWS access key",
        regex: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/
    },
    {
        name: "OpenAI API key",
        regex: /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}\b/
    },
    {
        name: "Private key",
        regex: /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/
    },
    {
        name: "Slack token",
        regex: /\bxox[baprs]-[A-Za-z0-9-]{15,}\b/
    },
    {
        name: "Credential-bearing URL",
        regex: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp|https?):\/\/[^/\s:@]+:[^/\s@]+@/i
    },
    {
        name: "Plaintext credential assignment",
        regex: /\b(?:password|passwd|pwd|client_secret|api_key|access_token)\s*[:=]\s*["']?[^\s"'<>;&]{4,}/i
    }
];

function decodeXmlReferences(value) {
    return value.replace(
        /&#(?:x([0-9a-f]+)|([0-9]+));/gi,
        (original, hex, decimal) => {
            const code = hex
                ? Number.parseInt(hex, 16)
                : Number.parseInt(decimal, 10);

            if (
                !Number.isInteger(code) ||
                code < 0 ||
                code > 0x10ffff
            ) {
                return original;
            }

            return String.fromCodePoint(code);
        }
    );
}

export function scanText(content, secrets = []) {
    const findings = new Set();

    const variants = [
        content,
        decodeXmlReferences(content)
    ];

    for (const variant of variants) {
        for (const pattern of patterns) {
            if (pattern.regex.test(variant)) {
                findings.add(pattern.name);
            }
        }

        for (const secret of secrets) {
            if (
                typeof secret === "string" &&
                secret.length >= 8 &&
                variant.includes(secret)
            ) {
                findings.add("Runtime credential exposure");
            }
        }
    }

    return [...findings];
}

export async function scanDirectory(directory, secrets = []) {
    const root = await lstat(directory);

    if (!root.isDirectory() || root.isSymbolicLink()) {
        throw new Error("Invalid analytics directory.");
    }

    const actual = (await readdir(directory)).sort();
    const expected = [...expectedFiles].sort();

    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        throw new Error("Unexpected analytics file inventory.");
    }

    const decoder = new TextDecoder("utf-8", {
        fatal: true
    });

    for (const name of expectedFiles) {
        const path = join(directory, name);
        const file = await lstat(path);

        if (
            !file.isFile() ||
            file.isSymbolicLink() ||
            file.size === 0 ||
            file.size > 262144
        ) {
            throw new Error(`Invalid analytics file: ${name}`);
        }

        const content = decoder.decode(
            await readFile(path)
        );

        const findings = scanText(content, secrets);

        if (findings.length > 0) {
            throw new Error(
                `Security scan rejected ${name}: ${findings.join(", ")}`
            );
        }

        console.log(`PASS: ${name}`);
    }
}

async function main() {
    if (process.argv.length !== 3) {
        throw new Error("Exactly one directory argument is required.");
    }

    await scanDirectory(
        resolve(process.argv[2]),
        [
            process.env.PROFILE_ANALYTICS_TOKEN
        ]
    );

    console.log("STATUS: SECRET SCANNING PASS");
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(
        resolve(process.argv[1])
    ).href
) {
    main().catch(error => {
        console.error(error.message);
        process.exitCode = 1;
    });
}
