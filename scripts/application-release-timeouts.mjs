// Operational deadlines, not a proof that every synchronous source/history
// read or audit has a finite cost. No caller or environment can override them.
export const APPLICATION_RELEASE_TIMEOUT_SECONDS=Object.freeze({
 hostBoot:900,
 stage:1500,
 activate:2700,
 recovery:2700,
 publisherStart:10800,
 publisherStop:3600,
 windowPublisherWait:18600,
 windowRuntime:25800,
 windowRestore:19800,
});

// Reviewable planning allowances. They do not authorize a retry or turn an
// expired/uncertain observation into success. Actual completion ends each wait.
export const APPLICATION_RELEASE_TIMEOUT_ALLOWANCES=Object.freeze({
 childTermination:16, // Existing 15s TERM grace plus 1s KILL/close grace.
 publisherReviewAndAudit:1800,
 recoverySourceAndAudit:900,
 publisherStopPhases:2, // Main TERM wait, then the separate ExecStopPost budget.
 publisherObservation:600,
 windowPreparation:5400, // Includes generation storage drain, native closure and preflight.
 windowRestoration:900,
});
