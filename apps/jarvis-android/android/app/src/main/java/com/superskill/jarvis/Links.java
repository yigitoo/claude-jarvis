package com.superskill.jarvis;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Locale;

/** Turns what the user pastes (a pairing link or a bare address) into the computer's origin. */
final class Links {
    private Links() {}

    /** Where to connect: the origin to remember and the first URL to load (keeps `#pair=...`). */
    static final class Target {
        final String origin;
        final String loadUrl;

        Target(String origin, String loadUrl) {
            this.origin = origin;
            this.loadUrl = loadUrl;
        }
    }

    private static boolean isLocalTestHost(String host) {
        return host.equals("localhost") || host.equals("127.0.0.1") || host.equals("10.0.2.2");
    }

    /** null when the input is not an https address (http is allowed only for local testing). */
    static Target parse(String input) {
        if (input == null) return null;
        String s = input.trim();
        if (s.isEmpty() || s.contains(" ")) return null;
        if (!s.contains("://")) s = "https://" + s;
        URI uri;
        try {
            uri = new URI(s);
        } catch (URISyntaxException e) {
            return null;
        }
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
        if (host.isEmpty() || uri.getUserInfo() != null) return null;
        if (!scheme.equals("https") && !(scheme.equals("http") && isLocalTestHost(host))) return null;
        int port = uri.getPort();
        boolean defaultPort = port == -1 || (scheme.equals("https") && port == 443) || (scheme.equals("http") && port == 80);
        String origin = scheme + "://" + host + (defaultPort ? "" : ":" + port);
        String fragment = uri.getRawFragment();
        String load = origin + "/" + (fragment != null && fragment.startsWith("pair=") ? "#" + fragment : "#/");
        return new Target(origin, load);
    }

    /** scheme://host[:port] of a URL, or null. */
    static String originOf(String url) {
        if (url == null) return null;
        try {
            URI uri = new URI(url);
            if (uri.getScheme() == null || uri.getHost() == null) return null;
            String scheme = uri.getScheme().toLowerCase(Locale.ROOT);
            int port = uri.getPort();
            boolean defaultPort = port == -1 || (scheme.equals("https") && port == 443) || (scheme.equals("http") && port == 80);
            return scheme + "://" + uri.getHost().toLowerCase(Locale.ROOT) + (defaultPort ? "" : ":" + port);
        } catch (URISyntaxException e) {
            return null;
        }
    }

    static boolean sameOrigin(String url, String origin) {
        return origin != null && origin.equals(originOf(url));
    }

    /** host[:port] for display. */
    static String hostOf(String origin) {
        if (origin == null) return "";
        int i = origin.indexOf("://");
        return i < 0 ? origin : origin.substring(i + 3);
    }
}
