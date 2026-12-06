package com.superskill.jarvis;

import java.io.UnsupportedEncodingException;
import java.net.URLEncoder;

/**
 * The daemon routes and app screens this shell uses. They mirror packages/protocol (`routes`) and
 * apps/jarvis-app (Routes.tsx); scripts/contract.test.mjs fails when either side drifts.
 */
final class Routes {
    private Routes() {}

    // Daemon API (packages/protocol `routes`).
    static final String EVENTS = "/v1/events";
    static final String APPROVALS = "/v1/approvals";
    static final String PENDING_APPROVALS = APPROVALS + "?status=pending";
    static final String LAST_EVENT_ID_HEADER = "Last-Event-ID";

    // Web app screens (hash routes in apps/jarvis-app).
    static final String SCREEN_TASK_PREFIX = "/t/";
    static final String SCREEN_APPROVALS = "/approvals";
    /** localStorage key the web app keeps the device credential under (shared/auth/credentials.ts). */
    static final String CREDENTIAL_STORAGE_KEY = "jarvis.device";

    static String approval(String id) {
        return APPROVALS + "/" + encode(id);
    }

    static String taskScreen(String taskId) {
        return SCREEN_TASK_PREFIX + encode(taskId);
    }

    private static String encode(String s) {
        try {
            return URLEncoder.encode(s, "UTF-8").replace("+", "%20");
        } catch (UnsupportedEncodingException e) {
            throw new IllegalStateException(e); // UTF-8 is always there
        }
    }

    /** A screen route from a notification is only ever one of ours (never a URL). */
    static boolean isScreen(String route) {
        if (route == null) return false;
        return route.equals(SCREEN_APPROVALS) || route.equals("/")
                || (route.startsWith(SCREEN_TASK_PREFIX) && route.length() > SCREEN_TASK_PREFIX.length()
                        && route.substring(SCREEN_TASK_PREFIX.length()).matches("[A-Za-z0-9_%.-]+"));
    }
}
