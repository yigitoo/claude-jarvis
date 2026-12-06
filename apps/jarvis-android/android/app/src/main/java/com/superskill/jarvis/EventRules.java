package com.superskill.jarvis;

import java.time.Instant;
import java.time.format.DateTimeParseException;

/** When an event becomes a notification. Pure, so it is unit tested on the JVM. */
final class EventRules {
    private EventRules() {}

    /**
     * A finished task is announced if it finished this recently. Longer than the web app's 30 s
     * freshness: the phone may have been offline for a few minutes and the replay after
     * reconnecting is exactly what it should tell you about. Duplicates are filtered by id.
     */
    static final long TASK_RECENT_MS = 15 * 60_000L;
    static final long BACKOFF_BASE_MS = 1_000L;
    static final long BACKOFF_CAP_MS = 60_000L;

    static boolean isTerminal(String status) {
        return "succeeded".equals(status) || "failed".equals(status) || "cancelled".equals(status);
    }

    static boolean shouldNotifyTask(String status, long atMs, long nowMs) {
        return isTerminal(status) && atMs > 0 && nowMs - atMs <= TASK_RECENT_MS;
    }

    /**
     * A chat turn (mode "ask") is a conversation, not a job: no "Done" for it, only a failure.
     * Work (plan, build, full) still says when it is done.
     */
    static boolean shouldNotifyTask(String status, String mode, long atMs, long nowMs) {
        if ("ask".equals(mode) && !"failed".equals(status)) return false;
        return shouldNotifyTask(status, atMs, nowMs);
    }

    /**
     * A scheduled run (created by "scheduler") is something you asked for in advance and are not
     * watching, so it says when it is done even in ask mode (a morning brief).
     */
    static boolean shouldNotifyTask(String status, String mode, String createdBy, long atMs, long nowMs) {
        if ("scheduler".equals(createdBy)) return shouldNotifyTask(status, atMs, nowMs);
        return shouldNotifyTask(status, mode, atMs, nowMs);
    }

    static boolean approvalIsLive(String status, long expiresAtMs, long nowMs) {
        return "pending".equals(status) && expiresAtMs > nowMs;
    }

    /** High-risk steps need the app's hold-to-allow; the notification only offers Deny. */
    static boolean canAllowFromNotification(String risk) {
        return !"high".equals(risk);
    }

    /** Epoch ms of an ISO-8601 time, or -1. */
    static long parseIso(String iso) {
        if (iso == null) return -1;
        try {
            return Instant.parse(iso).toEpochMilli();
        } catch (DateTimeParseException e) {
            return -1;
        }
    }

    /** Same jittered exponential backoff as the web app (shared/lib/backoff.ts). */
    static long backoffMs(int attempt, double random) {
        long exp = attempt >= 16 ? BACKOFF_CAP_MS : Math.min(BACKOFF_CAP_MS, BACKOFF_BASE_MS << attempt);
        return (long) (exp / 2.0 + exp / 2.0 * random);
    }
}
