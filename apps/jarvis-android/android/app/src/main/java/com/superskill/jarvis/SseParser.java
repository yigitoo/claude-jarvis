package com.superskill.jarvis;

/** Line-by-line Server-Sent Events parser (the subset the daemon sends: id, event, data, retry). */
final class SseParser {
    interface Listener {
        void onMessage(String id, String event, String data);

        void onRetry(long ms);
    }

    private final Listener listener;
    private final StringBuilder data = new StringBuilder();
    private boolean hasData;
    private String event;
    private String id;

    SseParser(Listener listener) {
        this.listener = listener;
    }

    /** One line without its terminator. A blank line dispatches the message collected so far. */
    void line(String line) {
        if (line.isEmpty()) {
            if (hasData) listener.onMessage(id, event == null ? "message" : event, data.toString());
            data.setLength(0);
            hasData = false;
            event = null;
            id = null;
            return;
        }
        if (line.startsWith(":")) return; // comment
        int colon = line.indexOf(':');
        String field = colon < 0 ? line : line.substring(0, colon);
        String value = colon < 0 ? "" : line.substring(colon + 1);
        if (value.startsWith(" ")) value = value.substring(1);
        switch (field) {
            case "data":
                if (hasData) data.append('\n');
                data.append(value);
                hasData = true;
                break;
            case "event":
                event = value;
                break;
            case "id":
                if (!value.contains("\0")) id = value;
                break;
            case "retry":
                if (value.matches("\\d{1,9}")) listener.onRetry(Long.parseLong(value));
                break;
            default:
                break;
        }
    }
}
