package app.pokayori.mobile;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

public class MainActivity extends Activity {
    private static final String HOME_URL = "https://pokayori.vercel.app/";
    private static final String APP_HOST = "pokayori.vercel.app";
    private static final int BG_COLOR = Color.parseColor("#110f0d");
    private static final int INK_COLOR = Color.parseColor("#f2ebe1");
    private static final int MUTED_COLOR = Color.parseColor("#a3978a");
    private static final int ACCENT_COLOR = Color.parseColor("#e59a52");

    private FrameLayout rootContainer;
    private WebView webView;
    private View customView;
    private WebChromeClient.CustomViewCallback customViewCallback;
    private int savedSystemUiFlags = 0;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        rootContainer = new FrameLayout(this);
        rootContainer.setBackgroundColor(BG_COLOR);
        rootContainer.setLayoutParams(new ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ));

        setContentView(rootContainer);
        configureWindowBars();

        try {
            setupWebView(savedInstanceState);
        } catch (Throwable err) {
            showNativeFallback(err.getMessage());
        }
    }

    @SuppressWarnings("deprecation")
    private void configureWindowBars() {
        try {
            Window window = getWindow();
            window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            window.setStatusBarColor(BG_COLOR);
            window.setNavigationBarColor(BG_COLOR);
            if (Build.VERSION.SDK_INT >= 30) {
                rootContainer.post(() -> {
                    try {
                        Api30Helper.applyDarkBars(getWindow());
                    } catch (Throwable ignored) {
                        // Safe fallback on OEM ROMs
                    }
                });
            }
        } catch (Throwable ignored) {
            // Non-fatal styling error
        }

        try {
            rootContainer.setOnApplyWindowInsetsListener((view, insets) -> {
                if (customView != null) {
                    view.setPadding(0, 0, 0, 0);
                    return insets;
                }
                if (Build.VERSION.SDK_INT >= 30) {
                    Api30Helper.applySafePadding(view, insets);
                } else {
                    view.setPadding(
                        insets.getSystemWindowInsetLeft(),
                        insets.getSystemWindowInsetTop(),
                        insets.getSystemWindowInsetRight(),
                        insets.getSystemWindowInsetBottom()
                    );
                }
                return insets;
            });
        } catch (Throwable ignored) {
            // Safe fallback
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void setupWebView(Bundle savedInstanceState) {
        webView = new WebView(this);
        webView.setBackgroundColor(BG_COLOR);
        webView.setLayoutParams(new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ));

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setSupportMultipleWindows(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);

        String defaultUa = settings.getUserAgentString();
        if (defaultUa != null && defaultUa.contains("; wv")) {
            settings.setUserAgentString(defaultUa.replace("; wv", ""));
        }

        try {
            CookieManager cookieManager = CookieManager.getInstance();
            cookieManager.setAcceptCookie(true);
            cookieManager.setAcceptThirdPartyCookies(webView, true);
        } catch (Throwable ignored) {
            // Non-fatal
        }

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request != null ? request.getUrl() : null;
                if (uri == null) return false;
                String scheme = uri.getScheme();
                String host = uri.getHost();
                if ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) {
                    if (host != null && (host.equalsIgnoreCase(APP_HOST) || host.endsWith("." + APP_HOST))) {
                        return false;
                    }
                    if (request.isForMainFrame()) {
                        openInExternalBrowser(uri);
                        return true;
                    }
                    return false;
                }
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame()) {
                    showOfflineScreen(view, request.getUrl() != null ? request.getUrl().toString() : HOME_URL);
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (customView != null) {
                    callback.onCustomViewHidden();
                    return;
                }
                customView = view;
                customViewCallback = callback;
                webView.setVisibility(View.GONE);
                rootContainer.setPadding(0, 0, 0, 0);
                rootContainer.addView(customView, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                ));
                enterImmersiveMode();
                setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
            }

            @Override
            public void onHideCustomView() {
                exitFullscreenVideo();
            }
        });

        rootContainer.addView(webView);

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(resolveStartUrl(getIntent()));
        }
    }

    private void showNativeFallback(String detail) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setPadding(64, 64, 64, 64);

        TextView title = new TextView(this);
        title.setText("Pokayori");
        title.setTextColor(INK_COLOR);
        title.setTextSize(22f);
        title.setGravity(Gravity.CENTER);
        box.addView(title);

        TextView msg = new TextView(this);
        msg.setText(detail != null && !detail.isEmpty()
            ? "Android WebView could not start (" + detail + "). You can still open Pokayori in your browser."
            : "Android WebView could not start. Please update Android System WebView or open Pokayori in your browser.");
        msg.setTextColor(MUTED_COLOR);
        msg.setTextSize(14f);
        msg.setGravity(Gravity.CENTER);
        msg.setPadding(0, 24, 0, 36);
        box.addView(msg);

        Button openBtn = new Button(this);
        openBtn.setText("Open Pokayori in Browser");
        openBtn.setBackgroundColor(ACCENT_COLOR);
        openBtn.setTextColor(BG_COLOR);
        openBtn.setOnClickListener(v -> openInExternalBrowser(Uri.parse(HOME_URL)));
        box.addView(openBtn);

        rootContainer.removeAllViews();
        rootContainer.addView(box, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ));
    }

    private void openInExternalBrowser(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (Throwable ignored) {
            // No browser available
        }
    }

    private String resolveStartUrl(Intent intent) {
        if (intent != null && intent.getData() != null) {
            Uri data = intent.getData();
            if ("https".equalsIgnoreCase(data.getScheme()) && APP_HOST.equalsIgnoreCase(data.getHost())) {
                return data.toString();
            }
        }
        return HOME_URL;
    }

    private void showOfflineScreen(WebView view, String retryUrl) {
        String safeUrl = retryUrl.replace("'", "%27").replace("\"", "%22");
        String html = "<!doctype html><html><head><meta name='viewport' content='width=device-width,initial-scale=1'>"
            + "<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;"
            + "background:#110f0d;color:#f2ebe1;font-family:system-ui,sans-serif;text-align:center;padding:24px;}"
            + ".card{max-width:320px;}h1{font-size:22px;margin:0 0 8px;}p{color:#a3978a;font-size:14px;line-height:1.5;margin:0 0 20px;}"
            + "button{background:#e59a52;color:#110f0d;border:0;border-radius:999px;padding:11px 26px;font-size:14px;font-weight:600;}</style>"
            + "</head><body><div class='card'><h1>Pokayori</h1>"
            + "<p>Could not connect right now. Check your internet connection and try again.</p>"
            + "<button onclick=\"location.href='" + safeUrl + "'\">Try again</button></div></body></html>";
        view.loadDataWithBaseURL(HOME_URL, html, "text/html", "utf-8", null);
    }

    @SuppressWarnings("deprecation")
    private void enterImmersiveMode() {
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                Api30Helper.hideSystemBars(getWindow());
            } else {
                View decor = getWindow().getDecorView();
                savedSystemUiFlags = decor.getSystemUiVisibility();
                decor.setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                );
            }
        } catch (Throwable ignored) {
            // Non-fatal
        }
    }

    @SuppressWarnings("deprecation")
    private void exitImmersiveMode() {
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                Api30Helper.showSystemBars(getWindow());
            } else {
                getWindow().getDecorView().setSystemUiVisibility(savedSystemUiFlags);
            }
        } catch (Throwable ignored) {
            // Non-fatal
        }
    }

    private void exitFullscreenVideo() {
        if (customView == null) return;
        rootContainer.removeView(customView);
        customView = null;
        if (customViewCallback != null) {
            customViewCallback.onCustomViewHidden();
            customViewCallback = null;
        }
        if (webView != null) {
            webView.setVisibility(View.VISIBLE);
        }
        exitImmersiveMode();
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        rootContainer.requestApplyInsets();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (customView != null) {
            exitFullscreenVideo();
            return;
        }
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        super.onBackPressed();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (webView != null && intent != null && intent.getData() != null) {
            webView.loadUrl(resolveStartUrl(intent));
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) {
            webView.saveState(outState);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            rootContainer.removeView(webView);
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    // Isolated helper class so API 30+ types are never verified on Android 7-10 devices
    private static final class Api30Helper {
        static void applyDarkBars(Window window) {
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                controller.setSystemBarsAppearance(
                    0,
                    WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                );
            }
        }

        static void applySafePadding(View view, WindowInsets insets) {
            android.graphics.Insets bars = insets.getInsets(
                WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout()
                    | WindowInsets.Type.ime()
            );
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
        }

        static void hideSystemBars(Window window) {
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                controller.setSystemBarsBehavior(
                    WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                );
            }
        }

        static void showSystemBars(Window window) {
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                controller.show(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
            }
        }
    }
}
