package com.superskill.jarvis;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class LinksTest {
    @Test
    public void keepsThePairingCodeOfAPairingLink() {
        Links.Target t = Links.parse("  https://Mac.tail1234.ts.net/#pair=abc123XY ");
        assertEquals("https://mac.tail1234.ts.net", t.origin);
        assertEquals("https://mac.tail1234.ts.net/#pair=abc123XY", t.loadUrl);
    }

    @Test
    public void aBareHostBecomesHttps() {
        Links.Target t = Links.parse("mac.tail1234.ts.net");
        assertEquals("https://mac.tail1234.ts.net", t.origin);
        assertEquals("https://mac.tail1234.ts.net/#/", t.loadUrl);
    }

    @Test
    public void dropsOtherFragmentsAndDefaultPorts() {
        assertEquals("https://mac.ts.net/#/", Links.parse("https://mac.ts.net:443/#/t/abc").loadUrl);
        assertEquals("http://10.0.2.2:7777", Links.parse("http://10.0.2.2:7777/").origin);
    }

    @Test
    public void refusesCleartextOutsideLocalTestingAndJunk() {
        assertNull(Links.parse("http://mac.tail1234.ts.net"));
        assertNull(Links.parse("javascript:alert(1)"));
        assertNull(Links.parse("https://user:pw@mac.ts.net"));
        assertNull(Links.parse("not a url"));
        assertNull(Links.parse(""));
        assertNull(Links.parse(null));
    }

    @Test
    public void comparesOrigins() {
        assertTrue(Links.sameOrigin("https://mac.ts.net/#/t/1", "https://mac.ts.net"));
        assertTrue(Links.sameOrigin("https://MAC.ts.net:443/x", "https://mac.ts.net"));
        assertFalse(Links.sameOrigin("https://mac.ts.net.evil.com/", "https://mac.ts.net"));
        assertFalse(Links.sameOrigin("http://mac.ts.net/", "https://mac.ts.net"));
        assertFalse(Links.sameOrigin("about:blank", "https://mac.ts.net"));
        assertEquals("mac.ts.net", Links.hostOf("https://mac.ts.net"));
    }
}
