import { queryOptions } from "@tanstack/react-query";
import { z } from "zod/mini";
import { zt } from "zod-temporal/mini";
import { apiUrl } from "#/utils/api.js";

// Mirrors the responses of the staging API's wake function.
const wakeStatusSchema = z.discriminatedUnion("status", [
    z.object({ status: z.literal("ready") }),
    z.object({ status: z.literal("starting"), startedAt: z.nullable(zt.instant()) }),
]);

export type WakeStatus = z.infer<typeof wakeStatusSchema>;

export const createWakeQueryOptionsFactory = (authFetch: typeof fetch) => ({
    /**
     * Starts the API when it is scaled to zero, and reports whether it is ready. Only for environments with
     * `VITE_APP_API_WAKE=true`, see `ApiWakeGate`.
     */
    status: () =>
        queryOptions({
            queryKey: ["api-wake"],
            queryFn: async ({ signal }): Promise<WakeStatus> => {
                const response = await authFetch(apiUrl("/wake"), { signal, cache: "no-store" });

                if (!response.ok) {
                    throw new Error(`Wake request failed with status ${response.status}`);
                }

                return wakeStatusSchema.parse(await response.json());
            },
        }),
});
