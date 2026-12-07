import { queryOptions } from "@tanstack/react-query";
import { z } from "zod/mini";
import { zt } from "zod-temporal/mini";
import { apiUrl } from "#/utils/api.js";

// Mirrors the 200 and 202 bodies of the API's `GET /wake`. Its 503 is thrown as a
// `WakeRequestError` before the body is parsed.
const wakeStatusSchema = z.discriminatedUnion("status", [
    z.object({ status: z.literal("ready") }),
    z.object({ status: z.literal("starting"), startedAt: z.nullable(zt.instant()) }),
]);

export type WakeStatus = z.infer<typeof wakeStatusSchema>;

/**
 * The wake endpoint answered with an error status.
 */
export class WakeRequestError extends Error {
    public readonly status: number;

    public constructor(status: number) {
        super(`Wake request failed with status ${status}`);
        this.name = "WakeRequestError";
        this.status = status;
    }
}

export const createWakeQueryOptionsFactory = (authFetch: typeof fetch) => ({
    /**
     * Starts the API when it is scaled to zero, and reports whether it is ready. Only for
     * environments with `VITE_APP_API_WAKE=true`, see `ApiWakeGate`.
     */
    status: () =>
        queryOptions({
            queryKey: ["api-wake"],
            queryFn: async ({ signal }): Promise<WakeStatus> => {
                const response = await authFetch(apiUrl("/wake"), { signal, cache: "no-store" });

                if (!response.ok) {
                    throw new WakeRequestError(response.status);
                }

                return wakeStatusSchema.parse(await response.json());
            },
        }),
});
