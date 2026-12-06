package com.superskill.jarvis;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class TextTest {
    @Test
    public void speaksTheSummaryBeforeTheFirstHeading() {
        String md = "Fixed the **login** bug in `auth.ts`.\n- see [PR](https://x.y/1)\n\n## Details\nlots";
        assertEquals("Fixed the login bug in auth.ts.\nsee PR", Text.speakable(md));
    }

    @Test
    public void clips() {
        assertEquals("abc", Text.clip("abc", 3));
        assertEquals("ab…", Text.clip("abcd", 3));
    }

    @Test
    public void screenRoutesAreOnlyOurs() {
        assertTrue(Routes.isScreen("/approvals"));
        assertTrue(Routes.isScreen(Routes.taskScreen("tsk_01H")));
        assertFalse(Routes.isScreen("javascript:alert(1)"));
        assertFalse(Routes.isScreen("/t/"));
        assertFalse(Routes.isScreen("/t/a\";alert(1)//"));
        assertFalse(Routes.isScreen(null));
        assertEquals("/v1/approvals/a%20b", Routes.approval("a b"));
    }
}
