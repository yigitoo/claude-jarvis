package com.superskill.jarvis;

import static org.junit.Assert.assertEquals;

import java.util.ArrayList;
import java.util.List;
import org.junit.Test;

public class SseParserTest {
    private final List<String> got = new ArrayList<>();
    private long retry = -1;
    private final SseParser parser = new SseParser(new SseParser.Listener() {
        @Override
        public void onMessage(String id, String event, String data) {
            got.add(id + "|" + event + "|" + data);
        }

        @Override
        public void onRetry(long ms) {
            retry = ms;
        }
    });

    private void feed(String... lines) {
        for (String l : lines) parser.line(l);
    }

    @Test
    public void parsesTheDaemonsFrames() {
        feed("id: 42", "event: task.updated", "data: {\"a\":1}", "");
        feed(": comment", "event: heartbeat", "data: {}", "");
        assertEquals(List.of("42|task.updated|{\"a\":1}", "null|heartbeat|{}"), got);
    }

    @Test
    public void joinsMultilineDataAndIgnoresEmptyMessages() {
        feed("data: one", "data:two", "", "", "id: 7", "");
        assertEquals(List.of("null|message|one\ntwo"), got);
    }

    @Test
    public void readsRetry() {
        feed("retry: 5000", "retry: soon");
        assertEquals(5000, retry);
    }
}
