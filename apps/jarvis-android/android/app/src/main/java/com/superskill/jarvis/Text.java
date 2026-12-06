package com.superskill.jarvis;

import java.util.regex.Pattern;

/** Notification text helpers. */
final class Text {
    private Text() {}

    private static final Pattern HEADING = Pattern.compile("^#{1,6}\\s", Pattern.MULTILINE);

    /**
     * The spoken part of a task result: the summary before the first heading, without markdown,
     * code or links. Same rules as `speakableText` in packages/protocol.
     */
    static String speakable(String markdown) {
        if (markdown == null) return "";
        String head = HEADING.split(markdown, 2)[0];
        head = head.replaceAll("```[\\s\\S]*?```", " ")
                .replaceAll("`([^`]*)`", "$1")
                .replaceAll("!\\[[^\\]]*\\]\\([^)]*\\)", " ")
                .replaceAll("\\[([^\\]]+)\\]\\([^)]*\\)", "$1")
                .replaceAll("https?://\\S+", " ")
                .replaceAll("(?m)^\\s*(?:[-*+]|\\d+\\.)\\s+", "")
                .replaceAll("[*_~>|]+", "");
        StringBuilder out = new StringBuilder();
        for (String line : head.split("\n")) {
            String t = line.replaceAll("\\s+", " ").trim();
            if (t.isEmpty()) continue;
            if (out.length() > 0) out.append('\n');
            out.append(t);
        }
        return out.toString();
    }

    static String clip(String text, int max) {
        if (text == null) return "";
        return text.length() > max ? text.substring(0, max - 1) + "…" : text;
    }
}
