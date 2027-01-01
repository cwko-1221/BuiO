package com.buioplatform.learning;

import android.content.Context;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.view.HapticFeedbackConstants;
import android.view.WindowManager;
import android.webkit.WebView;
import androidx.annotation.NonNull;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.BridgeActivity;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The Android side of web/runtime.js. As on iOS, the page says what it needs and the phone follows:
 * upright by default, sideways or full screen only while a play screen asks for it.
 */
public class MainActivity extends BridgeActivity {

    private static final int PAPER = Color.rgb(255, 253, 248);

    @Override
    protected void load() {
        super.load();
        if (bridge == null) return;
        WebView webView = bridge.getWebView();
        Set<String> origins = platformOrigins();
        present(new JSONObject());
        // Only the platform's own pages get the script and may send messages.
        if (origins.isEmpty()) return;
        // And the app's own page for "no connection", for the touch and its practice only.
        String local = bridge.getScheme() + "://" + bridge.getHost();
        origins.add(local);
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(webView, "buioLayout", origins, (view, message, origin, mainFrame, reply) -> {
                JSONObject wanted = mainFrame ? parse(message.getData()) : null;
                if (wanted != null) runOnUiThread(() -> present(wanted));
            });
            WebViewCompat.addWebMessageListener(webView, "buioNative", origins, (view, message, origin, mainFrame, reply) -> {
                JSONObject wanted = mainFrame ? parse(message.getData()) : null;
                if (wanted == null) return;
                if (wanted.has("haptic")) view.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                if (wanted.has("store")) PracticeStore.answer(getApplicationContext(), wanted, view);
                if (local.equals(origin.toString())) return;
                if (wanted.has("print")) runOnUiThread(() -> printPage(wanted.optString("print")));
            });
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            // Android also runs it in inner frames of these addresses; the script stops there by itself.
            String script = asset("public/runtime.js");
            if (script != null) WebViewCompat.addDocumentStartJavaScript(webView, script, origins);
        }
    }

    /** window.print() of a page (web/runtime.js). The web view lays the page out again with its print styles. */
    private void printPage(String title) {
        PrintManager printer = (PrintManager) getSystemService(Context.PRINT_SERVICE);
        if (printer == null || bridge == null) return;
        String name = title.isEmpty() ? getString(R.string.app_name) : title;
        printer.print(name, bridge.getWebView().createPrintDocumentAdapter(name), new PrintAttributes.Builder().build());
    }

    /** What the page sent: see web/presentation.js. Missing values mean the plain upright page. */
    private void present(@NonNull JSONObject wanted) {
        boolean immersive = wanted.optBoolean("immersive");
        boolean phone = getResources().getConfiguration().smallestScreenWidthDp < 600;
        int orientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
        if (phone && wanted.optBoolean("landscape")) orientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE;
        else if (phone && !immersive) orientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
        if (getRequestedOrientation() != orientation) setRequestedOrientation(orientation);

        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        boolean darkText = !wanted.optBoolean("lightStatus");
        bars.setAppearanceLightStatusBars(darkText);
        bars.setAppearanceLightNavigationBars(darkText);
        bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        if (immersive) bars.hide(WindowInsetsCompat.Type.systemBars());
        else bars.show(WindowInsetsCompat.Type.systemBars());

        int background = PAPER;
        try {
            background = Color.parseColor(wanted.optString("background"));
        } catch (IllegalArgumentException ignored) {
            // Not a colour: keep the paper colour of the platform.
        }
        getWindow().getDecorView().setBackgroundColor(background);
        if (bridge != null) bridge.getWebView().setBackgroundColor(background);

        if (wanted.optBoolean("awake")) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    private Set<String> platformOrigins() {
        Set<String> origins = new HashSet<>();
        String server = bridge.getServerUrl();
        if (server == null) return origins;
        Uri first = Uri.parse(server);
        origins.add(first.getScheme() + "://" + first.getAuthority());
        String[] hosts = bridge.getConfig().getAllowNavigation();
        if (hosts != null) for (String host : hosts) origins.add(first.getScheme() + "://" + host);
        return origins;
    }

    private static JSONObject parse(String text) {
        try {
            return text == null ? null : new JSONObject(text);
        } catch (JSONException error) {
            return null;
        }
    }

    private String asset(String name) {
        try (InputStream input = getAssets().open(name); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] part = new byte[16384];
            for (int count = input.read(part); count != -1; count = input.read(part)) output.write(part, 0, count);
            return new String(output.toByteArray(), StandardCharsets.UTF_8);
        } catch (IOException error) {
            return null;
        }
    }
}
