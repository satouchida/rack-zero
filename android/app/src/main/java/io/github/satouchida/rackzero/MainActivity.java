package io.github.satouchida.rackzero;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import androidx.core.util.Consumer;
import androidx.window.java.layout.WindowInfoTrackerCallbackAdapter;
import androidx.window.layout.DisplayFeature;
import androidx.window.layout.FoldingFeature;
import androidx.window.layout.WindowInfoTracker;
import androidx.window.layout.WindowLayoutInfo;

import java.io.ByteArrayInputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** Shows the lessons, the drills and the exam mode of the web game from the app's own files. */
public class MainActivity extends Activity {
    // Google reserves this host for app files. Saved progress belongs to this address, so never change it.
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/index.html";
    private static final int OLDEST_WEB_VIEW = 120; // the first with the nested CSS that the game uses
    private static final int PICK_FILE = 1;
    private static final int SAVE_FILE = 2;

    private WebView web;
    private String backScript;
    private ValueCallback<Uri[]> pickedFile;
    private String textToSave;

    private WindowInfoTrackerCallbackAdapter windowInfo;
    private final Consumer<WindowLayoutInfo> foldListener = this::foldChanged;
    private FoldingFeature crease;
    private volatile String creaseForPage = "";

    @Override
    @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        try (InputStream in = getAssets().open("android-back.js")) {
            byte[] bytes = new byte[in.available()];
            new DataInputStream(in).readFully(bytes);
            backScript = new String(bytes, StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }

        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.background));
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(), "RackZeroApp");
        web.setWebViewClient(new GameFiles());
        web.setWebChromeClient(new FilePicker());

        FrameLayout frame = new FrameLayout(this);
        frame.addView(web);
        keepClearOfSystemBars(frame);
        setContentView(frame);

        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        }
        windowInfo = new WindowInfoTrackerCallbackAdapter(WindowInfoTracker.getOrCreate(this));
        windowInfo.addWindowLayoutInfoListener(this, this::runOnUiThread, foldListener);
        web.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> tellPageAboutCrease());
        web.loadUrl(START);
        askForUpdateIfTooOld();
    }

    /** The game needs a recent web view. Phones update it from the Play Store, but not always. */
    private void askForUpdateIfTooOld() {
        PackageInfo info = WebView.getCurrentWebViewPackage();
        if (info == null || info.versionName == null) return;
        String major = info.versionName.split("\\.")[0];
        if (!major.matches("\\d{1,4}") || Integer.parseInt(major) >= OLDEST_WEB_VIEW) return;
        new AlertDialog.Builder(this).setMessage(R.string.old_web_view).setPositiveButton(android.R.string.ok, null).show();
    }

    /** Keeps the game between the status bar, the navigation bar, the camera hole and the keyboard. */
    private void keepClearOfSystemBars(FrameLayout frame) {
        if (Build.VERSION.SDK_INT < 30) {
            frame.setFitsSystemWindows(true);
            return;
        }
        getWindow().setDecorFitsSystemWindows(false);
        frame.setOnApplyWindowInsetsListener((view, insets) -> {
            android.graphics.Insets i = insets.getInsets(
                    WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            view.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsets.CONSUMED;
        });
    }

    private void foldChanged(WindowLayoutInfo info) {
        crease = null;
        for (DisplayFeature feature : info.getDisplayFeatures()) {
            if (feature instanceof FoldingFeature) crease = (FoldingFeature) feature;
        }
        tellPageAboutCrease();
    }

    /** Turns the crease from window pixels into the page's own pixels. game/fold.js reads it. */
    private void tellPageAboutCrease() {
        String json = "";
        if (crease != null) {
            Rect fold = crease.getBounds();
            int[] page = new int[2];
            web.getLocationInWindow(page);
            float density = getResources().getDisplayMetrics().density;
            boolean vertical = crease.getOrientation() == FoldingFeature.Orientation.VERTICAL;
            float start = ((vertical ? fold.left - page[0] : fold.top - page[1])) / density;
            float end = ((vertical ? fold.right - page[0] : fold.bottom - page[1])) / density;
            boolean half = crease.getState() == FoldingFeature.State.HALF_OPENED;
            json = String.format(Locale.ROOT, "{\"vertical\":%b,\"half\":%b,\"start\":%.1f,\"end\":%.1f}", vertical, half, start, end);
        }
        if (json.equals(creaseForPage)) return;
        creaseForPage = json;
        web.evaluateJavascript("window.RackFold && RackFold.update()", null);
    }

    private void goBack() {
        web.evaluateJavascript(backScript, used -> {
            if (!"true".equals(used)) moveTaskToBack(true);
        });
    }

    /** Back button up to Android 12. */
    @Override
    @SuppressWarnings("deprecation")
    @SuppressLint("GestureBackNavigation")
    public void onBackPressed() {
        goBack();
    }

    @Override
    protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        windowInfo.removeWindowLayoutInfoListener(foldListener);
        web.destroy();
        super.onDestroy();
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (request == PICK_FILE && pickedFile != null) {
            pickedFile.onReceiveValue(uri == null ? null : new Uri[] {uri});
            pickedFile = null;
        }
        if (request == SAVE_FILE && uri != null) save(uri);
    }

    private void save(Uri uri) {
        boolean saved = false;
        // The text is gone if Android closed the app while the file dialog was open.
        if (textToSave != null) {
            try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                out.write(textToSave.getBytes(StandardCharsets.UTF_8));
                saved = true;
            } catch (IOException | RuntimeException e) {
                saved = false;
            }
        }
        textToSave = null;
        Toast.makeText(this, saved ? R.string.saved : R.string.not_saved, Toast.LENGTH_LONG).show();
    }

    /** What the page can call as window.RackZeroApp. */
    private class Bridge {
        /** Where the crease is, or an empty text. */
        @JavascriptInterface
        public String fold() {
            return creaseForPage;
        }

        /** A WebView cannot download files by itself, so Export File comes here. */
        @JavascriptInterface
        public void saveFile(String name, String text) {
            runOnUiThread(() -> {
                textToSave = text;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/json")
                        .putExtra(Intent.EXTRA_TITLE, name);
                try {
                    startActivityForResult(intent, SAVE_FILE);
                } catch (ActivityNotFoundException e) {
                    Toast.makeText(MainActivity.this, R.string.not_saved, Toast.LENGTH_LONG).show();
                }
            });
        }
    }

    private class FilePicker extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (pickedFile != null) pickedFile.onReceiveValue(null);
            pickedFile = callback;
            // Any type: many file apps do not know that .json is application/json. The game checks the content.
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
            try {
                startActivityForResult(intent, PICK_FILE);
                return true;
            } catch (ActivityNotFoundException e) {
                pickedFile = null;
                return false;
            }
        }
    }

    /** Answers every request of the page from the app's files, never from the network. */
    private class GameFiles extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            String path = url.getPath();
            // The app has its own start page without the shifts. Links and saved pages still say index.html.
            if ("/index.html".equals(path)) path = "/start.html";
            if (HOST.equals(url.getHost()) && path != null && path.length() > 1) {
                try {
                    return new WebResourceResponse(typeOf(path), "utf-8", getAssets().open(path.substring(1)));
                } catch (IOException e) {
                    // Not one of the game's files.
                }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (HOST.equals(url.getHost())) return false;
            // The lessons link to web pages. The app has no internet access, so the phone's browser opens them.
            String scheme = url.getScheme();
            if (request.hasGesture() && ("https".equals(scheme) || "http".equals(scheme))) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE));
                } catch (ActivityNotFoundException e) {
                    // No browser on this phone.
                }
            }
            return true;
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            recreate();
            return true;
        }

        private String typeOf(String path) {
            if (path.endsWith(".html")) return "text/html";
            if (path.endsWith(".css")) return "text/css";
            if (path.endsWith(".js")) return "text/javascript";
            if (path.endsWith(".png")) return "image/png";
            if (path.endsWith(".txt")) return "text/plain";
            if (path.endsWith(".json")) return "application/json";
            if (path.endsWith(".woff2")) return "font/woff2";
            return "application/octet-stream";
        }
    }
}
