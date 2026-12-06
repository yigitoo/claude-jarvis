package com.superskill.jarvis;

import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.ConnectivityManager;
import android.net.Network;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.Log;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Holds GET /v1/events open over the tailnet while the app is in the background and turns
 * approval requests and finished tasks into notifications. A foreground service: Android keeps
 * the process (and its network access) alive, and the ongoing notification says why.
 * No cloud push service is involved; the phone talks only to the user's own computer.
 */
public final class EventStreamService extends Service {
    private static final String TAG = "JarvisStream";
    private static final String ACTION_RECONNECT = "com.superskill.jarvis.RECONNECT";
    private static final String ACTION_BACKGROUNDED = "com.superskill.jarvis.BACKGROUNDED";
    /** No bytes for this long (the daemon sends a heartbeat every 15 s) = the connection is dead. */
    private static final int READ_TIMEOUT_MS = 45_000;

    private enum Outcome { FAILED, DROPPED, UNAUTHORIZED }

    private final Object sleepLock = new Object();
    private final Handler main = new Handler(Looper.getMainLooper());
    private volatile boolean running;
    private volatile boolean wake;
    private volatile HttpURLConnection current;
    private volatile int shownState;
    private volatile long serverRetryMs = -1;
    private Thread worker;
    /** Approvals that arrived while the app was in front (so no notification was posted). */
    private final Set<String> seenInApp = java.util.Collections.synchronizedSet(new HashSet<>());
    private ConnectivityManager.NetworkCallback networkCallback;

    /** Starts the stream if this phone is paired (no-op otherwise). */
    static void start(Context c) {
        send(c, null);
    }

    /** The credential changed: reconnect now with the new token. */
    static void reconnect(Context c) {
        send(c, ACTION_RECONNECT);
    }

    /** The app left the screen: approvals it showed but nobody answered become notifications. */
    static void appBackgrounded(Context c) {
        send(c, ACTION_BACKGROUNDED);
    }

    private static void send(Context c, String action) {
        if (!Prefs.isPaired(c)) return;
        Intent i = new Intent(c, EventStreamService.class).setAction(action);
        try {
            c.startForegroundService(i);
        } catch (RuntimeException e) {
            // Android 12+ refuses to start a foreground service from the background; the next
            // time the app is opened (or the phone boots) starts it.
            Log.w(TAG, "could not start the event stream", e);
        }
    }

    static void stop(Context c) {
        c.stopService(new Intent(c, EventStreamService.class));
    }

    /** The daemon refused this device's token: it was revoked or the computer was reset. */
    static void onUnauthorized(Context c) {
        Prefs.clearDevice(c);
        Notifier.cancelContent(c);
        Notifier.unpaired(c);
        stop(c);
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        Notifier.ensureChannels(this);
        shownState = R.string.conn_connecting;
        goForeground();
        networkCallback = new ConnectivityManager.NetworkCallback() {
            @Override
            public void onAvailable(Network network) {
                if (shownState != R.string.conn_live) nudge();
            }
        };
        try {
            getSystemService(ConnectivityManager.class).registerDefaultNetworkCallback(networkCallback);
        } catch (RuntimeException e) {
            networkCallback = null;
        }
    }

    /**
     * Every startForegroundService() must be answered with startForeground(), even when the
     * service already runs in the foreground (and before stopping), or Android ends the app.
     */
    private void goForeground() {
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(Notifier.ID_SERVICE, Notifier.connection(this, shownState), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(Notifier.ID_SERVICE, Notifier.connection(this, shownState));
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        goForeground();
        if (!Prefs.isPaired(this)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (worker == null || !worker.isAlive()) {
            running = true;
            worker = new Thread(this::loop, "jarvis-events");
            worker.start();
        } else if (intent != null && ACTION_RECONNECT.equals(intent.getAction())) {
            nudge();
        }
        if (intent != null && ACTION_BACKGROUNDED.equals(intent.getAction()) && !seenInApp.isEmpty()) {
            new Thread(this::syncApprovals, "jarvis-sync").start();
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        nudge();
        if (worker != null) worker.interrupt();
        if (networkCallback != null) {
            try {
                getSystemService(ConnectivityManager.class).unregisterNetworkCallback(networkCallback);
            } catch (RuntimeException ignored) {
                // already gone
            }
        }
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }

    /** Drop the current connection (if any) and skip the backoff wait. */
    private void nudge() {
        HttpURLConnection c = current;
        if (c != null) new Thread(c::disconnect, "jarvis-nudge").start();
        synchronized (sleepLock) {
            wake = true;
            sleepLock.notifyAll();
        }
    }

    private void setState(int res) {
        if (res == shownState || !running) return;
        shownState = res;
        getSystemService(NotificationManager.class).notify(Notifier.ID_SERVICE, Notifier.connection(this, res));
    }

    private void loop() {
        int attempt = 0;
        while (running) {
            Outcome outcome = connectOnce();
            if (!running) break;
            if (outcome == Outcome.UNAUTHORIZED) {
                running = false;
                main.post(() -> onUnauthorized(this));
                break;
            }
            if (outcome == Outcome.DROPPED) attempt = 0;
            setState(R.string.conn_retrying);
            long delay = serverRetryMs > 0 ? serverRetryMs : EventRules.backoffMs(attempt, Math.random());
            attempt++;
            sleep(delay);
        }
    }

    private void sleep(long ms) {
        long until = System.currentTimeMillis() + ms;
        synchronized (sleepLock) {
            wake = false;
            long left;
            while (running && !wake && (left = until - System.currentTimeMillis()) > 0) {
                try {
                    sleepLock.wait(left);
                } catch (InterruptedException e) {
                    return;
                }
            }
        }
    }

    private Outcome connectOnce() {
        boolean live = false;
        HttpURLConnection conn = null;
        try {
            conn = Api.open(this, Routes.EVENTS);
            conn.setReadTimeout(READ_TIMEOUT_MS);
            conn.setRequestProperty("Accept", "text/event-stream");
            String last = Prefs.lastEventId(this);
            if (last != null) conn.setRequestProperty(Routes.LAST_EVENT_ID_HEADER, last);
            current = conn;
            int status = conn.getResponseCode();
            if (status == 401) return Outcome.UNAUTHORIZED;
            if (status != 200) return Outcome.FAILED;
            live = true;
            setState(R.string.conn_live);
            syncApprovals();
            SseParser parser = new SseParser(new SseParser.Listener() {
                @Override
                public void onMessage(String id, String event, String data) {
                    boolean heartbeat = "heartbeat".equals(event);
                    if (!heartbeat) handleEvent(data);
                    if (id != null && !heartbeat) Prefs.setLastEventId(EventStreamService.this, id);
                }

                @Override
                public void onRetry(long ms) {
                    serverRetryMs = ms;
                }
            });
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while (running && (line = reader.readLine()) != null) parser.line(line);
            }
            return Outcome.DROPPED;
        } catch (IOException | RuntimeException e) {
            return live ? Outcome.DROPPED : Outcome.FAILED;
        } finally {
            current = null;
            if (conn != null) conn.disconnect();
        }
    }

    private void handleEvent(String data) {
        try {
            JSONObject e = new JSONObject(data);
            switch (e.optString("type")) {
                case "approval.requested":
                    approvalRequested(e.getJSONObject("approval"));
                    break;
                case "approval.resolved":
                    Notifier.cancelApproval(this, e.getJSONObject("approval").getString("id"));
                    break;
                case "task.updated":
                    taskUpdated(e.getJSONObject("task"), e.optString("at"));
                    break;
                case "task.deleted":
                    Notifier.cancelTask(this, e.getString("taskId"));
                    break;
                default:
                    break;
            }
        } catch (JSONException ignored) {
            // Malformed or a shape this version doesn't know: skip it, like the web app does.
        }
    }

    private void approvalRequested(JSONObject a) throws JSONException {
        String id = a.getString("id");
        long expiresAt = EventRules.parseIso(a.optString("expiresAt"));
        if (!EventRules.approvalIsLive(a.optString("status"), expiresAt, System.currentTimeMillis())) return;
        // In front, the app shows it already (and buzzes); a notification would double it. It is
        // posted when the app leaves the screen with the approval still unanswered.
        if (MainActivity.isVisible()) {
            if (Prefs.claim(this, "a:" + id)) seenInApp.add(id);
            return;
        }
        if (!Prefs.claim(this, "a:" + id) && !seenInApp.remove(id)) return;
        Notifier.approval(this, id, a.optString("risk"), a.optString("summary"), a.optString("tool"), expiresAt, null);
    }

    private void taskUpdated(JSONObject t, String at) throws JSONException {
        String status = t.optString("status");
        if (!EventRules.shouldNotifyTask(status, t.optString("mode"), t.optString("createdBy"), EventRules.parseIso(at), System.currentTimeMillis())) return;
        String id = t.getString("id");
        if (!Prefs.claim(this, "t:" + id)) return;
        if (MainActivity.isVisible()) return;
        Notifier.task(this, id, status, t.optString("title"),
                t.isNull("result") ? null : t.optString("result"),
                t.isNull("error") ? null : t.optString("error"));
    }

    /** After (re)connecting: show approvals still waiting, drop notifications already answered. */
    private void syncApprovals() {
        try {
            Api.Response r = Api.get(this, Routes.PENDING_APPROVALS);
            if (!r.ok()) return;
            JSONArray list = new JSONArray(r.body);
            Set<String> pending = new HashSet<>();
            for (int i = 0; i < list.length(); i++) {
                JSONObject a = list.getJSONObject(i);
                pending.add(a.getString("id"));
                approvalRequested(a);
            }
            for (String id : Notifier.activeApprovalIds(this)) {
                if (!pending.contains(id)) Notifier.cancelApproval(this, id);
            }
            seenInApp.retainAll(pending);
        } catch (IOException | JSONException e) {
            Log.w(TAG, "approval sync failed", e);
        }
    }
}
