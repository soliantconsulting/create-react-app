#!/usr/bin/env node

import { rm } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
    type AwsEnvContext,
    type DeployRoleContext,
    type ProjectContext,
    runPipeline,
    type SentryContext,
} from "@soliantconsulting/starter-lib";
import type { Feature, FeaturesContext } from "./tasks/features.js";
import type { StagingDomainContext } from "./tasks/staging-domain.js";
import { synthTask } from "./tasks/synth.js";

type BaseContext = ProjectContext &
    AwsEnvContext &
    DeployRoleContext &
    FeaturesContext &
    StagingDomainContext &
    SentryContext;

const presets = {
    none: [],
    auth0: ["auth0"],
    "api-wake": ["auth0", "api-wake"],
} satisfies Record<string, Feature[]>;

const presetName = process.argv[2] ?? "auth0";
// Renders into the repository root (test-synth-* is gitignored) unless another parent directory
// is given.
const outputDir = process.argv[3] ?? fileURLToPath(new URL("..", import.meta.url));

if (!Object.hasOwn(presets, presetName)) {
    throw new Error(
        `Unknown preset "${presetName}", expected one of: ${Object.keys(presets).join(", ")}`,
    );
}

const features = presets[presetName as keyof typeof presets];
const path = join(outputDir, `test-synth-${presetName}`);

await rm(path, { recursive: true, force: true });

await runPipeline({
    packageName: "@soliantconsulting/create-react-app",
    tasks: [synthTask],
    baseContext: {
        project: {
            name: `test-synth-${presetName}`,
            title: "Test Synth",
            path,
        },
        awsEnv: {
            accountId: "123456789",
            region: "us-east-1",
        },
        deployRole: {
            arn: "arn://unknown",
        },
        stagingDomain: {
            domainName: "example.com",
            certificateArn: "arn://example",
        },
        sentry: {
            org: "soliant-consulting-inc",
            projectSlug: `test-synth-${presetName}`,
            dsn: "https://examplePublicKey@o0.ingest.sentry.io/0",
            authToken: "sntrys_example",
            authTokenId: "0",
        },
        features,
    } satisfies BaseContext,
});
