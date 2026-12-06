package com.superskill.jarvis;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.ArrayDeque;
import java.util.Arrays;

/**
 * What the shell remembers, in app-private storage: the computer's origin, this device's token
 * (copied from the web app's own storage after pairing), the stream position, and which
 * notifications were already shown.
 */
final class Prefs {
    private Prefs() {}

    private static final String FILE = "jarvis";
    private static final String ORIGIN = "origin";
    private static final String TOKEN = "token";
    private static final String DEVICE_ID = "deviceId";
    private static final String COMPUTER = "computerName";
    private static final String LAST_EVENT_ID = "lastEventId";
    private static final String NOTIFIED = "notified";
    private static final String BATTERY_ASKED = "batteryAsked";
    private static final int NOTIFIED_MEMORY = 300;

    private static SharedPreferences p(Context c) {
        return c.getApplicationContext().getSharedPreferences(FILE, Context.MODE_PRIVATE);
    }

    static String origin(Context c) {
        return p(c).getString(ORIGIN, null);
    }

    /** A different computer: forget the old device and stream position. */
    static void setOrigin(Context c, String origin) {
        if (origin.equals(origin(c))) return;
        p(c).edit().clear().putString(ORIGIN, origin).apply();
    }

    static String token(Context c) {
        return p(c).getString(TOKEN, null);
    }

    static String deviceId(Context c) {
        return p(c).getString(DEVICE_ID, null);
    }

    static String computerName(Context c) {
        String n = p(c).getString(COMPUTER, null);
        return n == null || n.isEmpty() ? Links.hostOf(origin(c)) : n;
    }

    static boolean isPaired(Context c) {
        return origin(c) != null && token(c) != null;
    }

    /** True when the credential changed. */
    static boolean setDevice(Context c, String token, String deviceId, String computerName) {
        if (token.equals(token(c))) return false;
        p(c).edit().putString(TOKEN, token).putString(DEVICE_ID, deviceId).putString(COMPUTER, computerName)
                .remove(LAST_EVENT_ID).apply();
        return true;
    }

    static void clearDevice(Context c) {
        p(c).edit().remove(TOKEN).remove(DEVICE_ID).remove(COMPUTER).remove(LAST_EVENT_ID).apply();
    }

    static String lastEventId(Context c) {
        return p(c).getString(LAST_EVENT_ID, null);
    }

    static void setLastEventId(Context c, String id) {
        p(c).edit().putString(LAST_EVENT_ID, id).apply();
    }

    static boolean batteryAsked(Context c) {
        return p(c).getBoolean(BATTERY_ASKED, false);
    }

    static void setBatteryAsked(Context c) {
        p(c).edit().putBoolean(BATTERY_ASKED, true).apply();
    }

    /** Records `key`; false when it was already recorded (bounded, oldest forgotten first). */
    static synchronized boolean claim(Context c, String key) {
        String raw = p(c).getString(NOTIFIED, "");
        ArrayDeque<String> keys = new ArrayDeque<>(raw.isEmpty() ? Arrays.asList() : Arrays.asList(raw.split("\n")));
        if (keys.contains(key)) return false;
        keys.addLast(key);
        while (keys.size() > NOTIFIED_MEMORY) keys.removeFirst();
        p(c).edit().putString(NOTIFIED, String.join("\n", keys)).apply();
        return true;
    }
}
