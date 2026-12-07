import { ListrEnquirerPromptAdapter } from "@listr2/prompt-adapter-enquirer";
import type { AwsEnvContext, ProjectContext } from "@soliantconsulting/starter-lib";
import type { ListrTask } from "listr2";

export type Feature = "auth0" | "api-wake";

export type FeaturesContext = {
    features: Feature[];
};

export const featuresTask: ListrTask<Partial<ProjectContext & AwsEnvContext & FeaturesContext>> = {
    title: "Select features",
    task: async (context, task): Promise<void> => {
        const prompt = task.prompt(ListrEnquirerPromptAdapter);
        const features = await prompt.run<Feature[]>({
            type: "multiselect",
            message: "Features:",
            choices: [{ message: "Auth0", name: "auth0" }],
        });

        // The wake endpoint takes a bearer token, so the gate needs an auth provider, and only a
        // staging deployment (CDK, so an AWS env) turns it on.
        if (features.includes("auth0") && context.awsEnv) {
            const apiWake = await prompt.run<boolean>({
                type: "toggle",
                message:
                    "Wait for a scale-to-zero staging API? It calls the API's /wake endpoint " +
                    "after sign-in, so the API must be created with the scale-to-zero feature.",
                initial: false,
            });

            if (apiWake) {
                features.push("api-wake");
            }
        }

        context.features = features;
    },
};
