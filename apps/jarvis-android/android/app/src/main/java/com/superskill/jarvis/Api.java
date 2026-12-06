package com.superskill.jarvis;

import android.content.Context;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** Small blocking calls to the daemon with this device's token. Call off the main thread. */
final class Api {
    private Api() {}

    static final class Response {
        final int status;
        final String body;

        Response(int status, String body) {
            this.status = status;
            this.body = body;
        }

        boolean ok() {
            return status >= 200 && status < 300;
        }
    }

    static HttpURLConnection open(Context c, String path) throws IOException {
        String origin = Prefs.origin(c);
        String token = Prefs.token(c);
        if (origin == null || token == null) throw new IOException("not paired");
        HttpURLConnection conn = (HttpURLConnection) new URL(origin + path).openConnection();
        conn.setRequestProperty("Authorization", "Bearer " + token);
        conn.setRequestProperty("User-Agent", "JarvisAndroid/" + BuildConfig.VERSION_NAME);
        conn.setUseCaches(false);
        conn.setConnectTimeout(15_000);
        conn.setReadTimeout(20_000);
        return conn;
    }

    static Response get(Context c, String path) throws IOException {
        HttpURLConnection conn = open(c, path);
        conn.setRequestProperty("Accept", "application/json");
        try {
            return read(conn);
        } finally {
            conn.disconnect();
        }
    }

    static Response postJson(Context c, String path, String json) throws IOException {
        HttpURLConnection conn = open(c, path);
        conn.setRequestMethod("POST");
        conn.setDoOutput(true);
        conn.setRequestProperty("Accept", "application/json");
        conn.setRequestProperty("Content-Type", "application/json");
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        conn.setFixedLengthStreamingMode(bytes.length);
        try {
            try (OutputStream out = conn.getOutputStream()) {
                out.write(bytes);
            }
            return read(conn);
        } finally {
            conn.disconnect();
        }
    }

    private static Response read(HttpURLConnection conn) throws IOException {
        int status = conn.getResponseCode();
        InputStream in = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
        if (in == null) return new Response(status, "");
        try (InputStream s = in) {
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] chunk = new byte[8192];
            int n;
            while ((n = s.read(chunk)) != -1 && buf.size() < 2_000_000) buf.write(chunk, 0, n);
            return new Response(status, buf.toString(StandardCharsets.UTF_8.name()));
        }
    }
}
