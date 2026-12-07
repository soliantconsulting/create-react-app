import { Alert, Card, CardContent, Container, LinearProgress, Typography } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { ErrorCard } from "#/components/ErrorCard.js";
import { FullPageSpinner } from "#/components/FullPageSpinner.js";
import { useQueryOptionsFactory } from "#/queries/index.js";
import { WakeRequestError } from "#/queries/wake.js";

const pollIntervalMs = 5_000;

/**
 * Starting usually takes 2 to 5 minutes. After this long the card warns that something may be
 * wrong.
 */
const slowStartSeconds = 7 * 60;

/**
 * After this long the gate stops polling and shows the error card for good.
 */
const failedStartSeconds = 10 * 60;

const failedStartMessage =
    "The staging server did not start within 10 minutes. Reload the app to try again, and if it " +
    "still doesn't start, let the development team know.";

const secondsSince = (instant: Temporal.Instant): number =>
    Temporal.Now.instant().since(instant).total({ unit: "seconds" });

/**
 * Formats a duration in seconds as `m:ss`.
 */
const formatElapsed = (seconds: number): string => {
    const clamped = Math.max(0, Math.floor(seconds));
    return `${Math.floor(clamped / 60)}:${(clamped % 60).toString().padStart(2, "0")}`;
};

const useElapsedSeconds = (since: Temporal.Instant): number => {
    const [elapsed, setElapsed] = useState(() => secondsSince(since));

    useEffect(() => {
        setElapsed(secondsSince(since));

        const interval = window.setInterval(() => {
            setElapsed(secondsSince(since));
        }, 1_000);

        return () => {
            window.clearInterval(interval);
        };
    }, [since]);

    return elapsed;
};

type StartingProps = {
    startedAt: Temporal.Instant;
    onGiveUp: () => void;
};

const Starting = ({ startedAt, onGiveUp }: StartingProps): ReactNode => {
    const elapsed = useElapsedSeconds(startedAt);
    const failed = elapsed >= failedStartSeconds;

    useEffect(() => {
        if (failed) {
            onGiveUp();
        }
    }, [failed, onGiveUp]);

    return (
        <Container maxWidth="sm" sx={{ my: 4 }}>
            <Card>
                <CardContent>
                    <Typography variant="h5" component="h1" sx={{ mb: 1 }}>
                        Starting the server
                    </Typography>
                    <Typography>
                        The staging server is starting up. This usually takes 2 to 5 minutes, and
                        the app opens on its own once it's ready.
                    </Typography>
                    <LinearProgress sx={{ my: 2 }} />
                    <Typography variant="body2" sx={{ color: "text.secondary" }}>
                        Starting for {formatElapsed(Math.min(elapsed, failedStartSeconds))}
                    </Typography>
                    {elapsed >= slowStartSeconds && (
                        <Alert severity="warning" sx={{ mt: 2 }}>
                            This is taking longer than usual, so the server may have trouble
                            starting. If the app isn't up in a few minutes, let the development team
                            know.
                        </Alert>
                    )}
                </CardContent>
            </Card>
        </Container>
    );
};

const isRetryable = (error: Error): boolean =>
    // A response from the ALB itself (e.g. a 401, or a 502 while the function is cold) has no CORS
    // headers and fails as a TypeError. The wake function answers 503 when an AWS call failed,
    // which the next attempt can get past.
    error instanceof TypeError || (error instanceof WakeRequestError && error.status === 503);

type WakeCheckProps = {
    children: ReactNode;
};

const WakeCheck = ({ children }: WakeCheckProps): ReactNode => {
    const qof = useQueryOptionsFactory();
    // The start time when the API doesn't know when the service started.
    const [openedAt] = useState(() => Temporal.Now.instant());
    // Final once set, so a late poll can't bring the Starting card back.
    const [gaveUp, setGaveUp] = useState(false);
    const giveUp = useCallback(() => {
        setGaveUp(true);
    }, []);
    const wake = useQuery({
        ...qof.wake.status(),
        // Checked once per page load. If staging scales down while a tab is open, reloading shows
        // this gate again.
        staleTime: Number.POSITIVE_INFINITY,
        enabled: !gaveUp,
        refetchInterval: (query) =>
            query.state.data?.status === "starting" ? pollIntervalMs : false,
        refetchIntervalInBackground: true,
        // TanStack's default delay doubles from 1 second, so these are 1, 2, 4 and 8 seconds.
        retry: (failureCount, error) => failureCount < 4 && isRetryable(error),
    });

    if (gaveUp) {
        return (
            <Container maxWidth="md" sx={{ my: 2 }}>
                <ErrorCard
                    error={
                        new Error(
                            `The API did not start within ${formatElapsed(failedStartSeconds)}`,
                        )
                    }
                    message={failedStartMessage}
                />
            </Container>
        );
    }

    if (wake.isPending) {
        return <FullPageSpinner />;
    }

    // A poll that failed in a way a retry can get past keeps the Starting card, and polling goes on.
    // Any other failure, or one before there is anything to show, ends on the error card.
    if (wake.isLoadingError || (wake.isRefetchError && !isRetryable(wake.error))) {
        return (
            <Container maxWidth="md" sx={{ my: 2 }}>
                <ErrorCard error={wake.error} />
            </Container>
        );
    }

    if (wake.data.status === "starting") {
        // `startedAt` is the server's clock and the elapsed time the browser's, so a browser clock
        // that is minutes off moves the warning and the give-up by as much.
        return <Starting startedAt={wake.data.startedAt ?? openedAt} onGiveUp={giveUp} />;
    }

    return children;
};

type ApiWakeGateProps = {
    children: ReactNode;
};

/**
 * In environments where the API scales to zero when idle (`VITE_APP_API_WAKE=true`, staging),
 * starts the API through its wake endpoint and shows a message until it is ready. Must be rendered
 * inside `AuthGuard`, since the wake endpoint requires a token.
 */
export const ApiWakeGate = ({ children }: ApiWakeGateProps): ReactNode => {
    if (import.meta.env.VITE_APP_API_WAKE !== "true") {
        return children;
    }

    return <WakeCheck>{children}</WakeCheck>;
};
