package com.superskill.jarvis;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class EventRulesTest {
    private static final long NOW = EventRules.parseIso("2026-12-06T10:00:00.000Z");

    @Test
    public void announcesRecentlyFinishedTasksOnly() {
        assertTrue(EventRules.shouldNotifyTask("succeeded", NOW - 1_000, NOW));
        assertTrue(EventRules.shouldNotifyTask("failed", NOW - 14 * 60_000, NOW));
        assertFalse(EventRules.shouldNotifyTask("cancelled", NOW - 16 * 60_000, NOW));
        assertFalse(EventRules.shouldNotifyTask("running", NOW, NOW));
        assertFalse(EventRules.shouldNotifyTask("waiting_approval", NOW, NOW));
        assertFalse(EventRules.shouldNotifyTask("succeeded", -1, NOW));
    }

    @Test
    public void chatTurnsOnlyNotifyWhenTheyFail() {
        assertFalse(EventRules.shouldNotifyTask("succeeded", "ask", NOW - 1_000, NOW));
        assertFalse(EventRules.shouldNotifyTask("cancelled", "ask", NOW - 1_000, NOW));
        assertTrue(EventRules.shouldNotifyTask("failed", "ask", NOW - 1_000, NOW));
        assertTrue(EventRules.shouldNotifyTask("succeeded", "build", NOW - 1_000, NOW));
        assertTrue(EventRules.shouldNotifyTask("succeeded", "full", NOW - 1_000, NOW));
    }

    @Test
    public void scheduledRunsNotifyEvenInAskMode() {
        assertTrue(EventRules.shouldNotifyTask("succeeded", "ask", "scheduler", NOW - 1_000, NOW));
        assertFalse(EventRules.shouldNotifyTask("succeeded", "ask", "dev_phone", NOW - 1_000, NOW));
        assertFalse(EventRules.shouldNotifyTask("running", "ask", "scheduler", NOW, NOW));
    }

    @Test
    public void approvalsArePendingAndNotExpired() {
        assertTrue(EventRules.approvalIsLive("pending", NOW + 1, NOW));
        assertFalse(EventRules.approvalIsLive("pending", NOW, NOW));
        assertFalse(EventRules.approvalIsLive("allowed", NOW + 60_000, NOW));
    }

    @Test
    public void highRiskIsNeverAllowedFromANotification() {
        assertFalse(EventRules.canAllowFromNotification("high"));
        assertTrue(EventRules.canAllowFromNotification("medium"));
        assertTrue(EventRules.canAllowFromNotification("low"));
    }

    @Test
    public void parsesIsoTimes() {
        assertEquals(NOW + 500, EventRules.parseIso("2026-12-06T10:00:00.500Z"));
        assertEquals(-1, EventRules.parseIso("yesterday"));
        assertEquals(-1, EventRules.parseIso(null));
    }

    @Test
    public void backsOffLikeTheWebApp() {
        assertEquals(500, EventRules.backoffMs(0, 0));
        assertEquals(1000, EventRules.backoffMs(0, 1));
        assertEquals(8000, EventRules.backoffMs(3, 1));
        assertEquals(60_000, EventRules.backoffMs(50, 1));
    }
}
