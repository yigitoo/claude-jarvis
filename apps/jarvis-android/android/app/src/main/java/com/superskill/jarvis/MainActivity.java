package com.superskill.jarvis;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.inputmethod.EditorInfo;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.window.OnBackInvokedDispatcher;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONException;
import org.json.JSONObject;
import org.json.JSONTokener;

/**
 * The Jarvis app in a WebView, loaded from the user's own computer (same origin as the PWA, so
 * pairing, the API and the live stream work unchanged), plus what a browser tab can't do on
 * Android: a background connection with real notifications (EventStreamService).
 */
public final class MainActivity extends Activity {
    static final String ACTION_SETUP = "com.superskill.jarvis.SETUP";
    static final String ACTION_OPEN_APPROVALS = "com.superskill.jarvis.OPEN_APPROVALS";

    private static final int REQ_FILE = 1;
    private static final int REQ_MEDIA = 2;
    private static final int REQ_NOTIFICATIONS = 3;
    /** How often the shell re-reads the web app's credential while it is on screen. */
    private static final long CREDENTIAL_POLL_MS = 4_000;

    private static volatile boolean visible;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private FrameLayout root;
    private WebView web;
    private String origin;
    /** A screen to open once the page has loaded (from a notification tap). */
    private String pendingRoute;
    private boolean pageReady;
    private ValueCallback<Uri[]> fileCallback;
    private PermissionRequest pendingPermission;
    private AlertDialog dialog;

    private final Runnable credentialPoll = new Runnable() {
        @Override
        public void run() {
            pullCredential();
            ui.postDelayed(this, CREDENTIAL_POLL_MS);
        }
    };

    /** True while a Jarvis screen is in front (notifications would only repeat what it shows). */
    static boolean isVisible() {
        return visible;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // The volume keys set Jarvis's voice (media), not a call or the ringer.
        setVolumeControlStream(android.media.AudioManager.STREAM_MUSIC);
        Notifier.ensureChannels(this);
        root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.jarvis_bg));
        setContentView(root);
        applyEdgeToEdge();
        registerBack();

        origin = Prefs.origin(this);
        if (!handleIntent(getIntent())) {
            if (origin == null) showSetup(null);
            else showWeb(origin + "/#/");
        }
        askForNotifications();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIntent(intent);
    }

    @Override
    protected void onResume() {
        super.onResume();
        visible = true;
        ui.removeCallbacks(credentialPoll);
        ui.post(credentialPoll);
        EventStreamService.start(this);
        if (tailscaleRefresh != null) tailscaleRefresh.run();
    }

    @Override
    protected void onPause() {
        visible = false;
        ui.removeCallbacks(credentialPoll);
        pullCredential();
        EventStreamService.appBackgrounded(this);
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (dialog != null) dialog.dismiss();
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    // ---------- intents: notification taps, pairing links, launcher shortcuts ----------

    /** True when the intent decided what to show. */
    private boolean handleIntent(Intent intent) {
        if (intent == null) return false;
        String action = intent.getAction();
        if (ACTION_SETUP.equals(action)) {
            showSetup(null);
            return true;
        }
        if (ACTION_OPEN_APPROVALS.equals(action)) return openScreen(Routes.SCREEN_APPROVALS);
        if (Notifier.ACTION_OPEN_SCREEN.equals(action)) return openScreen(intent.getStringExtra(Notifier.EXTRA_ROUTE));
        if (Intent.ACTION_VIEW.equals(action) && intent.getData() != null) {
            Links.Target t = Links.parse(intent.getData().toString());
            if (t == null) return false;
            if (origin == null || origin.equals(t.origin)) {
                connect(t);
            } else {
                confirmSwitch(t);
                if (web == null) showWeb(origin + "/#/");
            }
            return true;
        }
        return false;
    }

    private boolean openScreen(String route) {
        if (origin == null || !Routes.isScreen(route)) return false;
        if (web != null && pageReady && Links.sameOrigin(web.getUrl(), origin)) {
            web.evaluateJavascript("location.hash=" + JSONObject.quote("#" + route), null);
        } else if (web != null && web.getParent() != null) {
            pendingRoute = route; // the page is still loading
        } else {
            showWeb(origin + "/#" + route);
        }
        return true;
    }

    private void confirmSwitch(Links.Target t) {
        if (dialog != null) dialog.dismiss();
        dialog = new AlertDialog.Builder(this)
                .setTitle(R.string.switch_title)
                .setMessage(getString(R.string.switch_body, Links.hostOf(t.origin), Links.hostOf(origin)))
                .setPositiveButton(R.string.switch_yes, (d, w) -> connect(t))
                .setNegativeButton(R.string.cancel, null)
                .show();
    }

    private void connect(Links.Target t) {
        if (!t.origin.equals(origin)) {
            EventStreamService.stop(this);
            Notifier.cancelContent(this);
            Prefs.setOrigin(this, t.origin);
            origin = t.origin;
            if (web != null) {
                root.removeView(web);
                web.destroy();
                web = null;
            }
        }
        showWeb(t.loadUrl);
    }

    // ---------- the web app ----------

    @SuppressLint("SetJavaScriptEnabled")
    private void showWeb(String url) {
        tailscaleRefresh = null;
        if (web == null) {
            web = new WebView(this);
            web.setBackgroundColor(getColor(R.color.jarvis_bg));
            WebSettings s = web.getSettings();
            s.setJavaScriptEnabled(true);
            s.setDomStorageEnabled(true);
            s.setMediaPlaybackRequiresUserGesture(false);
            s.setAllowFileAccess(false);
            s.setAllowContentAccess(false);
            s.setSupportMultipleWindows(false);
            s.setUserAgentString(s.getUserAgentString() + " JarvisAndroid/" + BuildConfig.VERSION_NAME);
            web.setWebViewClient(new ShellClient());
            web.setWebChromeClient(new ShellChrome());
            web.setDownloadListener((dlUrl, ua, cd, mime, len) -> openExternal(dlUrl));
        }
        root.removeAllViews();
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        pageReady = false;
        web.loadUrl(url);
    }

    private final class ShellClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            String url = request.getUrl().toString();
            if (Links.sameOrigin(url, origin)) return false;
            // Links to anywhere else (docs, GitHub, a site the agent mentions) open in the browser.
            openExternal(url);
            return true;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            if (!Links.sameOrigin(url, origin)) return;
            pageReady = true;
            pullCredential();
            if (pendingRoute != null) {
                view.evaluateJavascript("location.hash=" + JSONObject.quote("#" + pendingRoute), null);
                pendingRoute = null;
            }
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame()) showError(String.valueOf(error.getDescription()));
        }
    }

    private final class ShellChrome extends WebChromeClient {
        @Override
        public void onPermissionRequest(PermissionRequest request) {
            ui.post(() -> handleMediaRequest(request));
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = callback;
            try {
                startActivityForResult(params.createIntent(), REQ_FILE);
            } catch (ActivityNotFoundException e) {
                fileCallback = null;
                return false;
            }
            return true;
        }
    }

    /** Microphone (push-to-talk, wake word) and camera ("look at this") for our own page only. */
    private void handleMediaRequest(PermissionRequest request) {
        if (!Links.sameOrigin(request.getOrigin().toString(), origin)) {
            request.deny();
            return;
        }
        List<String> needed = new ArrayList<>();
        for (String r : request.getResources()) {
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) needed.add(Manifest.permission.RECORD_AUDIO);
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) needed.add(Manifest.permission.CAMERA);
        }
        List<String> missing = new ArrayList<>();
        for (String p : needed) if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) missing.add(p);
        if (missing.isEmpty()) {
            request.grant(request.getResources());
            return;
        }
        if (pendingPermission != null) pendingPermission.deny();
        pendingPermission = request;
        requestPermissions(missing.toArray(new String[0]), REQ_MEDIA);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode != REQ_MEDIA || pendingPermission == null) return;
        PermissionRequest request = pendingPermission;
        pendingPermission = null;
        List<String> granted = new ArrayList<>();
        for (String r : request.getResources()) {
            String p = PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r) ? Manifest.permission.RECORD_AUDIO
                    : PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r) ? Manifest.permission.CAMERA : null;
            if (p != null && checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED) granted.add(r);
        }
        if (granted.isEmpty()) request.deny();
        else request.grant(granted.toArray(new String[0]));
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ_FILE || fileCallback == null) return;
        fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
        fileCallback = null;
    }

    // ---------- the device credential ----------

    /**
     * The web app pairs exactly as in a browser and keeps its credential in localStorage. Read it
     * from the top frame of our own origin (never from an iframe) and hand it to the service.
     */
    private void pullCredential() {
        if (web == null || !pageReady || !Links.sameOrigin(web.getUrl(), origin)) return;
        web.evaluateJavascript("localStorage.getItem(" + JSONObject.quote(Routes.CREDENTIAL_STORAGE_KEY) + ")", this::onCredential);
    }

    private void onCredential(String jsValue) {
        if (jsValue == null || origin == null || !origin.equals(Prefs.origin(this))) return;
        try {
            Object v = new JSONTokener(jsValue).nextValue();
            if (!(v instanceof String)) {
                if (Prefs.token(this) != null) {
                    // Unpaired in the app (or its token was dropped after a 401): stop listening.
                    Prefs.clearDevice(this);
                    EventStreamService.stop(this);
                    Notifier.cancelContent(this);
                }
                return;
            }
            JSONObject cred = new JSONObject((String) v);
            String token = cred.optString("token");
            if (token.isEmpty()) return;
            if (Prefs.setDevice(this, token, cred.optString("deviceId"), cred.optString("computerName"))) {
                EventStreamService.reconnect(this);
                maybeAskBattery();
            }
        } catch (JSONException ignored) {
            // Not a credential we understand; leave the current one.
        }
    }

    // ---------- native screens: setup and connection errors ----------

    private int dp(int v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    private TextView text(CharSequence s, int sp, boolean bold, int colorRes) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(getColor(colorRes));
        if (bold) t.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        t.setPadding(0, 0, 0, dp(16));
        return t;
    }

    private LinearLayout panel() {
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER_VERTICAL);
        col.setPadding(dp(28), dp(48), dp(28), dp(28));
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.addView(col);
        root.removeAllViews();
        root.addView(scroll, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        return col;
    }

    // ---------- Tailscale ----------

    private static final String TAILSCALE = "com.tailscale.ipn";
    /** Re-checks Tailscale when the user comes back from its app; set while a native screen shows. */
    private Runnable tailscaleRefresh;

    private boolean tailscaleInstalled() {
        try {
            getPackageManager().getPackageInfo(TAILSCALE, 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    /** A VPN is up on this phone (Tailscale is Android's VPN while it runs). */
    private boolean vpnUp() {
        ConnectivityManager cm = getSystemService(ConnectivityManager.class);
        if (cm == null) return false;
        for (Network n : cm.getAllNetworks()) {
            NetworkCapabilities c = cm.getNetworkCapabilities(n);
            if (c != null && c.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) return true;
        }
        return false;
    }

    private void openTailscale() {
        Intent launch = getPackageManager().getLaunchIntentForPackage(TAILSCALE);
        if (launch != null) {
            startActivity(launch);
            return;
        }
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + TAILSCALE)));
        } catch (ActivityNotFoundException e) {
            openExternal("https://play.google.com/store/apps/details?id=" + TAILSCALE);
        }
    }

    // ---------- native building blocks ----------

    private GradientDrawable rounded(int fillRes, int strokeRes, int radiusDp) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(getColor(fillRes));
        g.setCornerRadius(dp(radiusDp));
        if (strokeRes != 0) g.setStroke(dp(1), getColor(strokeRes));
        return g;
    }

    private TextView label(CharSequence s, int sp, boolean bold, int colorRes) {
        TextView t = text(s, sp, bold, colorRes);
        t.setPadding(0, 0, 0, 0);
        return t;
    }

    /** Pill button: filled (fg on bg, the one primary action) or quiet outline. */
    private TextView pill(CharSequence s, boolean primary) {
        TextView b = label(s, 15, true, primary ? R.color.jarvis_bg : R.color.jarvis_fg);
        b.setGravity(Gravity.CENTER);
        b.setMinHeight(dp(48));
        b.setPadding(dp(20), 0, dp(20), 0);
        b.setBackground(primary ? rounded(R.color.jarvis_fg, 0, 24) : rounded(R.color.jarvis_bg, R.color.jarvis_border, 24));
        b.setClickable(true);
        b.setFocusable(true);
        return b;
    }

    private LinearLayout.LayoutParams matchWidth(int topDp) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(topDp);
        return lp;
    }

    /** A numbered step: badge, title and body; returns the column to add more to. */
    private LinearLayout stepCard(LinearLayout parent, int n, String title, String body) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.HORIZONTAL);
        card.setPadding(dp(16), dp(16), dp(16), dp(16));
        card.setBackground(rounded(R.color.jarvis_card, R.color.jarvis_border, 18));
        TextView badge = label(String.valueOf(n), 13, true, R.color.jarvis_fg);
        badge.setGravity(Gravity.CENTER);
        badge.setBackground(rounded(R.color.jarvis_bg, R.color.jarvis_border, 13));
        LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(dp(26), dp(26));
        blp.rightMargin = dp(14);
        card.addView(badge, blp);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.addView(label(title, 16, true, R.color.jarvis_fg));
        TextView b = label(body, 14, false, R.color.jarvis_muted);
        b.setLineSpacing(0, 1.15f);
        col.addView(b, matchWidth(4));
        card.addView(col, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        parent.addView(card, matchWidth(12));
        return col;
    }

    /** Status row for step 1: a dot, what Tailscale is doing, and the action that fixes it. */
    private void tailscaleRow(LinearLayout into) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        View dot = new View(this);
        LinearLayout.LayoutParams dlp = new LinearLayout.LayoutParams(dp(8), dp(8));
        dlp.rightMargin = dp(8);
        row.addView(dot, dlp);
        TextView state = label("", 14, true, R.color.jarvis_fg);
        row.addView(state, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        TextView action = pill("", false);
        action.setMinHeight(dp(40));
        action.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        action.setOnClickListener(v -> openTailscale());
        row.addView(action);
        into.addView(row, matchWidth(12));
        tailscaleRefresh = () -> {
            boolean installed = tailscaleInstalled();
            boolean up = installed && vpnUp();
            int color = up ? R.color.jarvis_ok : installed ? R.color.jarvis_accent : R.color.jarvis_danger;
            GradientDrawable d = new GradientDrawable();
            d.setShape(GradientDrawable.OVAL);
            d.setColor(getColor(color));
            dot.setBackground(d);
            state.setText(up ? R.string.ts_on : installed ? R.string.ts_off : R.string.ts_missing);
            action.setText(installed ? R.string.ts_open : R.string.ts_install);
        };
        tailscaleRefresh.run();
    }

    private void header(LinearLayout col, String title, String body) {
        ImageView mark = new ImageView(this);
        mark.setImageResource(R.drawable.ic_mark);
        col.addView(mark, new LinearLayout.LayoutParams(dp(44), dp(44)));
        TextView t = label(title, 28, true, R.color.jarvis_fg);
        t.setLetterSpacing(-0.02f);
        col.addView(t, matchWidth(20));
        TextView b = label(body, 15, false, R.color.jarvis_muted);
        b.setLineSpacing(0, 1.15f);
        col.addView(b, matchWidth(6));
    }

    // ---------- native screens ----------

    private void showSetup(String error) {
        pageReady = false;
        LinearLayout col = panel();
        header(col, getString(R.string.setup_title), getString(R.string.setup_body));
        View gap = new View(this);
        col.addView(gap, new LinearLayout.LayoutParams(1, dp(12)));

        LinearLayout ts = stepCard(col, 1, getString(R.string.setup_step_ts), getString(R.string.setup_step_ts_body));
        tailscaleRow(ts);

        LinearLayout pair = stepCard(col, 2, getString(R.string.setup_step_pair), getString(R.string.setup_step_pair_body));
        TextView cmd = label("$ jarvis pair", 14, false, R.color.jarvis_fg);
        cmd.setTypeface(Typeface.MONOSPACE);
        cmd.setPadding(dp(12), dp(9), dp(12), dp(9));
        cmd.setBackground(rounded(R.color.jarvis_bg, R.color.jarvis_border, 10));
        cmd.setTextIsSelectable(true);
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        clp.topMargin = dp(12);
        pair.addView(cmd, clp);

        LinearLayout link = stepCard(col, 3, getString(R.string.setup_step_link), getString(R.string.setup_hint));
        EditText input = new EditText(this);
        input.setHint("https://…ts.net/#pair=…");
        input.setHintTextColor(getColor(R.color.jarvis_muted));
        input.setSingleLine(true);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setImeOptions(EditorInfo.IME_ACTION_GO);
        input.setTextColor(getColor(R.color.jarvis_fg));
        input.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        input.setMinHeight(dp(48));
        input.setPadding(dp(14), 0, dp(14), 0);
        input.setBackground(rounded(R.color.jarvis_bg, R.color.jarvis_border, 12));
        if (origin != null) input.setText(origin);
        link.addView(input, matchWidth(12));
        TextView err = label(error == null ? "" : error, 13, false, R.color.jarvis_danger);
        err.setVisibility(error == null ? View.GONE : View.VISIBLE);
        link.addView(err, matchWidth(8));

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        TextView paste = pill(getString(R.string.setup_paste), false);
        paste.setOnClickListener(v -> {
            ClipboardManager cm = getSystemService(ClipboardManager.class);
            ClipData clip = cm == null ? null : cm.getPrimaryClip();
            if (clip != null && clip.getItemCount() > 0) input.setText(clip.getItemAt(0).coerceToText(this));
        });
        TextView go = pill(getString(R.string.setup_connect), true);
        Runnable submit = () -> {
            Links.Target t = Links.parse(input.getText().toString());
            if (t == null) {
                err.setText(R.string.setup_invalid);
                err.setVisibility(View.VISIBLE);
                return;
            }
            connect(t);
        };
        go.setOnClickListener(v -> submit.run());
        input.setOnEditorActionListener((v, id, ev) -> {
            submit.run();
            return true;
        });
        LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        plp.rightMargin = dp(10);
        row.addView(paste, plp);
        row.addView(go, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        link.addView(row, matchWidth(12));
    }

    private void showError(String detail) {
        pageReady = false;
        LinearLayout col = panel();
        header(col, getString(R.string.error_title), getString(R.string.error_body, detail));
        LinearLayout ts = stepCard(col, 1, getString(R.string.setup_step_ts), getString(R.string.setup_step_ts_body));
        tailscaleRow(ts);
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        TextView change = pill(getString(R.string.error_change), false);
        change.setOnClickListener(v -> showSetup(null));
        TextView retry = pill(getString(R.string.error_retry), true);
        retry.setOnClickListener(v -> showWeb(origin + "/#/"));
        LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        plp.rightMargin = dp(10);
        row.addView(change, plp);
        row.addView(retry, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        col.addView(row, matchWidth(20));
    }

    // ---------- system integration ----------

    private void openExternal(String url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException ignored) {
            // nothing can open it
        }
    }

    private void askForNotifications() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIFICATIONS);
        }
    }

    /** Once, after pairing: ask to be left out of battery optimization so the stream stays up. */
    @SuppressLint("BatteryLife")
    private void maybeAskBattery() {
        PowerManager pm = getSystemService(PowerManager.class);
        if (Prefs.batteryAsked(this) || pm == null || pm.isIgnoringBatteryOptimizations(getPackageName())) return;
        Prefs.setBatteryAsked(this);
        if (dialog != null) dialog.dismiss();
        dialog = new AlertDialog.Builder(this)
                .setTitle(R.string.battery_title)
                .setMessage(R.string.battery_body)
                .setPositiveButton(R.string.battery_yes, (d, w) -> {
                    try {
                        startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())));
                    } catch (ActivityNotFoundException ignored) {
                        // OEM without this screen
                    }
                })
                .setNegativeButton(R.string.battery_no, null)
                .show();
    }

    /** Android 15+ draws behind the bars: pad the content by the bars and the keyboard. */
    private void applyEdgeToEdge() {
        boolean lightBars = getResources().getBoolean(R.bool.jarvis_light_bars);
        if (Build.VERSION.SDK_INT >= 30) {
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                c.setSystemBarsAppearance(lightBars ? mask : 0, mask);
            }
        } else {
            getWindow().setStatusBarColor(getColor(R.color.jarvis_bg));
            getWindow().setNavigationBarColor(getColor(R.color.jarvis_bg));
            if (lightBars) getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        }
    }

    private void registerBack() {
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        }
    }

    /** Android 12 and older; 13+ uses the callback registered in registerBack(). */
    @Override
    @SuppressWarnings("deprecation")
    @SuppressLint("GestureBackNavigation")
    public void onBackPressed() {
        goBack();
    }

    /** Back walks the app's own history; at its start, leave Jarvis running in the background. */
    /** Back first closes what the page has open (a menu, a sheet); only then goes back a page. */
    private void goBack() {
        if (web == null || web.getParent() == null) {
            moveTaskToBack(true);
            return;
        }
        web.evaluateJavascript("window.jarvisBack ? window.jarvisBack() : false", handled -> {
            if ("true".equals(handled)) return;
            if (web.canGoBack()) web.goBack();
            else moveTaskToBack(true);
        });
    }
}
