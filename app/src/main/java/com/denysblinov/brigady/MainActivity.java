package com.denysblinov.brigady;

import android.Manifest;
import android.annotation.SuppressLint;
import android.annotation.TargetApi;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Base64;
import android.util.AtomicFile;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;

import androidx.activity.ComponentActivity;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewAssetLoader;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Single screen of the app: a WebView that shows the bundled web interface (assets = ../web).
 * The interface keeps all data in one JSON file in the app's private storage, through {@link Bridge}.
 * The app has no internet permission: nothing leaves the phone unless the user exports a backup or a PDF.
 */
public class MainActivity extends ComponentActivity {

    private static final String HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + HOST + "/assets/index.html";

    // Colours of the areas behind the status bar and the navigation bar (the page background).
    private static final int TOP_LIGHT = 0xFFEEF1F7;
    private static final int TOP_DARK = 0xFF000000;
    private static final int BG_LIGHT = 0xFFEEF1F7;
    private static final int BG_DARK = 0xFF000000;

    private WebView web;
    private LinearLayout root;
    private View topBar;
    private View bottomBar;
    private boolean darkBars;

    private AtomicFile dataFile;
    private boolean previousCopyMade;

    private String pendingExport;
    private ValueCallback<Uri[]> fileCallback;
    private ActivityResultLauncher<String> createDocument;
    private ActivityResultLauncher<String[]> openDocument;
    private ActivityResultLauncher<String> createPdf;
    private ActivityResultLauncher<String> askNotifications;
    private byte[] pendingPdf;

    /** Set while a system screen we opened (file picker, share sheet, permission) is in front, so the passcode doesn't lock. */
    private boolean ownScreen;
    private long pausedAt;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        EdgeToEdge.enable(this);
        super.onCreate(savedInstanceState);

        dataFile = new AtomicFile(new File(getFilesDir(), "data.json"));
        darkBars = systemIsDark();

        Notifier.ensureChannel(this);
        createPdf = registerForActivityResult(
                new ActivityResultContracts.CreateDocument("application/pdf"), this::writePdf);
        askNotifications = registerForActivityResult(
                new ActivityResultContracts.RequestPermission(), granted -> {
                    getSharedPreferences("notifications_state", MODE_PRIVATE).edit().putBoolean("asked", true).apply();
                    notifyPage("notif", granted);
                });
        createDocument = registerForActivityResult(
                new ActivityResultContracts.CreateDocument("application/json"), this::writeExport);
        openDocument = registerForActivityResult(
                new ActivityResultContracts.OpenDocument(), uri -> {
                    if (fileCallback != null) {
                        fileCallback.onReceiveValue(uri != null ? new Uri[]{uri} : null);
                        fileCallback = null;
                    }
                });

        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        topBar = new View(this);
        bottomBar = new View(this);
        web = new WebView(this);
        root.addView(topBar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0));
        root.addView(web, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        root.addView(bottomBar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0));
        setContentView(root);
        applyBars();

        // The page is never drawn under the system bars or the keyboard: two plain views take their place.
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            v.setPadding(bars.left, 0, bars.right, 0);
            setHeight(topBar, bars.top);
            setHeight(bottomBar, Math.max(bars.bottom, ime.bottom));
            return WindowInsetsCompat.CONSUMED;
        });

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        float fontScale = getResources().getConfiguration().fontScale;
        s.setTextZoom(Math.round(Math.max(0.85f, Math.min(fontScale, 1.3f)) * 100));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setBackgroundColor(darkBars ? BG_DARK : BG_LIGHT);

        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return loader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (HOST.equals(url.getHost())) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, url));
                } catch (ActivityNotFoundException ignored) {
                    // No app can open the link: stay on the page.
                }
                return true;
            }

            @TargetApi(Build.VERSION_CODES.O)
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                // The page's process died (low memory). Data is already on disk, so start the screen again.
                removeWebView();
                recreate();
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    launchOwn(() -> openDocument.launch(new String[]{"application/json", "text/plain", "application/octet-stream"}));
                } catch (ActivityNotFoundException e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }
        });

        web.addJavascriptInterface(new Bridge(), "AndroidBridge");

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (web == null) {
                    finish();
                    return;
                }
                // The page closes its own dialogs and returns to the first tab before the app is left.
                web.evaluateJavascript("(window.appBack&&window.appBack())?'1':'0'", result -> {
                    if (!"\"1\"".equals(result)) {
                        setEnabled(false);
                        getOnBackPressedDispatcher().onBackPressed();
                        setEnabled(true);
                    }
                });
            }
        });

        if (savedInstanceState == null || web.restoreState(savedInstanceState) == null) {
            web.loadUrl(START_URL);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (web != null) web.saveState(outState);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web == null) return;
        web.onResume();
        long away = ownScreen || pausedAt == 0 ? 0 : SystemClock.elapsedRealtime() - pausedAt;
        ownScreen = false;
        pausedAt = 0;
        web.evaluateJavascript("window.appResumed&&window.appResumed(" + away + ")", null);
    }

    @Override
    protected void onPause() {
        if (web != null) {
            if (!ownScreen) {
                pausedAt = SystemClock.elapsedRealtime();
                web.evaluateJavascript("window.appPaused&&window.appPaused()", null);
            }
            web.onPause();
        }
        super.onPause();
    }

    private void launchOwn(Runnable r) {
        ownScreen = true;
        try {
            r.run();
        } catch (ActivityNotFoundException e) {
            ownScreen = false;
            throw e;
        }
    }

    @Override
    protected void onDestroy() {
        removeWebView();
        super.onDestroy();
    }

    private void removeWebView() {
        if (web == null) return;
        ViewGroup parent = (ViewGroup) web.getParent();
        if (parent != null) parent.removeView(web);
        web.removeJavascriptInterface("AndroidBridge");
        web.destroy();
        web = null;
    }

    private boolean systemIsDark() {
        int mode = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return mode == Configuration.UI_MODE_NIGHT_YES;
    }

    private void applyBars() {
        int bg = darkBars ? BG_DARK : BG_LIGHT;
        topBar.setBackgroundColor(darkBars ? TOP_DARK : TOP_LIGHT);
        bottomBar.setBackgroundColor(bg);
        root.setBackgroundColor(bg);
        if (web != null) web.setBackgroundColor(bg);
        WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        controller.setAppearanceLightStatusBars(!darkBars);
        controller.setAppearanceLightNavigationBars(!darkBars);
    }

    private static void setHeight(View view, int height) {
        ViewGroup.LayoutParams lp = view.getLayoutParams();
        if (lp.height != height) {
            lp.height = height;
            view.setLayoutParams(lp);
        }
    }

    private void notifyPage(String event, boolean ok) {
        if (web != null) {
            web.evaluateJavascript("window.onNative&&window.onNative('" + event + "'," + ok + ")", null);
        }
    }

    // ---------- data file ----------

    private synchronized String readData() {
        try {
            return new String(dataFile.readFully(), StandardCharsets.UTF_8);
        } catch (FileNotFoundException e) {
            return null;
        } catch (IOException e) {
            return null;
        }
    }

    private synchronized boolean writeData(String json) {
        if (json == null || !json.startsWith("{")) return false;
        keepPreviousCopy();
        FileOutputStream out = null;
        try {
            out = dataFile.startWrite();
            out.write(json.getBytes(StandardCharsets.UTF_8));
            dataFile.finishWrite(out);
            return true;
        } catch (IOException e) {
            if (out != null) dataFile.failWrite(out);
            return false;
        }
    }

    /** Once per launch, before the first save, the last saved data is copied to data.prev.json. */
    private void keepPreviousCopy() {
        if (previousCopyMade) return;
        previousCopyMade = true;
        try {
            byte[] current = dataFile.readFully();
            AtomicFile prev = new AtomicFile(new File(getFilesDir(), "data.prev.json"));
            FileOutputStream out = prev.startWrite();
            try {
                out.write(current);
                prev.finishWrite(out);
            } catch (IOException e) {
                prev.failWrite(out);
            }
        } catch (IOException ignored) {
            // Nothing saved yet.
        }
    }

    private void writeExport(Uri uri) {
        String content = pendingExport;
        pendingExport = null;
        if (uri == null) return;
        if (content == null) {
            notifyPage("exported", false);
            return;
        }
        try (OutputStream os = getContentResolver().openOutputStream(uri, "w")) {
            if (os == null) throw new IOException("No output stream");
            os.write(content.getBytes(StandardCharsets.UTF_8));
            notifyPage("exported", true);
        } catch (Exception e) {
            notifyPage("exported", false);
        }
    }

    private void writePdf(Uri uri) {
        byte[] content = pendingPdf;
        pendingPdf = null;
        if (uri == null) return;
        if (content == null) {
            notifyPage("saved", false);
            return;
        }
        try (OutputStream os = getContentResolver().openOutputStream(uri, "w")) {
            if (os == null) throw new IOException("No output stream");
            os.write(content);
            notifyPage("saved", true);
        } catch (Exception e) {
            notifyPage("saved", false);
        }
    }

    private void share(String name, String mime, byte[] bytes) {
        try {
            File dir = new File(getCacheDir(), "share");
            File[] old = dir.listFiles();
            if (old != null) for (File f : old) //noinspection ResultOfMethodCallIgnored
                f.delete();
            if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("No share folder");
            File f = new File(dir, new File(name).getName());
            try (FileOutputStream out = new FileOutputStream(f)) {
                out.write(bytes);
            }
            Uri uri = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", f);
            Intent send = new Intent(Intent.ACTION_SEND)
                    .setType(mime)
                    .putExtra(Intent.EXTRA_STREAM, uri)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            launchOwn(() -> startActivity(Intent.createChooser(send, null)));
        } catch (Exception e) {
            notifyPage("saved", false);
        }
    }

    private String notifState() {
        if (Notifier.allowed(this)) return "granted";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            boolean asked = getSharedPreferences("notifications_state", MODE_PRIVATE).getBoolean("asked", false);
            if (!asked || shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) return "ask";
        }
        return "denied";
    }

    private void openNotificationSettings() {
        Intent i;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
        } else {
            i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()));
        }
        try {
            launchOwn(() -> startActivity(i));
        } catch (ActivityNotFoundException ignored) {
            // Settings screen not available on this phone.
        }
    }

    @SuppressWarnings("deprecation")
    private boolean biometricAvailable() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return false;
        BiometricManager bm = getSystemService(BiometricManager.class);
        if (bm == null) return false;
        int r = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                ? bm.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK)
                : bm.canAuthenticate();
        return r == BiometricManager.BIOMETRIC_SUCCESS;
    }

    @TargetApi(Build.VERSION_CODES.Q)
    private void biometricAuth(String title, String cancel) {
        if (!biometricAvailable()) return;
        BiometricPrompt prompt = new BiometricPrompt.Builder(this)
                .setTitle(title)
                .setNegativeButton(cancel, getMainExecutor(), (d, w) -> { })
                .build();
        prompt.authenticate(new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
            @Override
            public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                notifyPage("bio", true);
            }
        });
    }

    private void wipe() {
        Notifier.clear(this);
        PinStore.clear(this);
        //noinspection ResultOfMethodCallIgnored
        new File(getFilesDir(), "data.prev.json").delete();
        synchronized (this) {
            dataFile.delete();
            previousCopyMade = false;
        }
        runOnUiThread(() -> WebStorage.getInstance().deleteAllData());
    }

    /** Methods the page calls as window.AndroidBridge.*. They run on a background thread. */
    final class Bridge {
        @JavascriptInterface
        public String load() {
            return readData();
        }

        @JavascriptInterface
        public boolean save(String json) {
            return writeData(json);
        }

        @JavascriptInterface
        public void exportFile(String name, String content) {
            runOnUiThread(() -> {
                pendingExport = content;
                try {
                    launchOwn(() -> createDocument.launch(name));
                } catch (ActivityNotFoundException e) {
                    pendingExport = null;
                    notifyPage("exported", false);
                }
            });
        }

        @JavascriptInterface
        public void setDarkBars(boolean dark) {
            runOnUiThread(() -> {
                darkBars = dark;
                applyBars();
            });
        }

        @JavascriptInterface
        public void ready() {
            // Reserved: the page calls this when it has finished drawing.
        }

        // ---- PDF ----

        @JavascriptInterface
        public void saveFile(String name, String mime, String base64) {
            byte[] bytes = decode(base64);
            runOnUiThread(() -> {
                if (bytes == null) {
                    notifyPage("saved", false);
                    return;
                }
                pendingPdf = bytes;
                try {
                    launchOwn(() -> createPdf.launch(name));
                } catch (ActivityNotFoundException e) {
                    pendingPdf = null;
                    notifyPage("saved", false);
                }
            });
        }

        @JavascriptInterface
        public void shareFile(String name, String mime, String base64) {
            byte[] bytes = decode(base64);
            runOnUiThread(() -> {
                if (bytes == null) notifyPage("saved", false);
                else share(name, mime, bytes);
            });
        }

        private byte[] decode(String base64) {
            try {
                return Base64.decode(base64, Base64.DEFAULT);
            } catch (IllegalArgumentException e) {
                return null;
            }
        }

        // ---- reminders ----

        @JavascriptInterface
        public void scheduleNotifications(String json) {
            Notifier.store(MainActivity.this, json);
        }

        @JavascriptInterface
        public String notifState() {
            return MainActivity.this.notifState();
        }

        @JavascriptInterface
        public void requestNotif() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && "ask".equals(MainActivity.this.notifState())) {
                    try {
                        launchOwn(() -> askNotifications.launch(Manifest.permission.POST_NOTIFICATIONS));
                    } catch (ActivityNotFoundException e) {
                        openNotificationSettings();
                    }
                } else if (!Notifier.allowed(MainActivity.this)) {
                    openNotificationSettings();
                }
            });
        }

        @JavascriptInterface
        public void openNotifSettings() {
            runOnUiThread(MainActivity.this::openNotificationSettings);
        }

        @JavascriptInterface
        public boolean canExact() {
            return Notifier.canExact(MainActivity.this);
        }

        @JavascriptInterface
        public void openExactSettings() {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return;
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getPackageName()));
                    launchOwn(() -> startActivity(i));
                } catch (ActivityNotFoundException ignored) {
                    // Not offered on this phone.
                }
            });
        }

        @JavascriptInterface
        public void testNotif(String title, String text) {
            Notifier.show(MainActivity.this, "test", title, text);
        }

        // ---- passcode ----

        @JavascriptInterface
        public boolean hasPin() {
            return PinStore.has(MainActivity.this);
        }

        @JavascriptInterface
        public void pinSet(String pin) {
            PinStore.set(MainActivity.this, pin);
        }

        @JavascriptInterface
        public boolean pinCheck(String pin) {
            return PinStore.check(MainActivity.this, pin);
        }

        @JavascriptInterface
        public void pinClear() {
            PinStore.clear(MainActivity.this);
        }

        @JavascriptInterface
        public boolean bioAvailable() {
            return biometricAvailable();
        }

        @JavascriptInterface
        public void bioAuth(String title, String cancel) {
            runOnUiThread(() -> biometricAuth(title, cancel));
        }

        @JavascriptInterface
        public void wipeAll() {
            wipe();
        }
    }
}
