package io.github.spilpeterforgacs.rainydaygames;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.widget.FrameLayout;

/** Shows the bundled games in a full-size WebView. */
public class MainActivity extends Activity {
    private static final String MENU = "file:///android_asset/index.html";
    private static final String CLOSE_DIALOG =
        "(() => { const d = document.querySelector('dialog[open]'); if (d) d.close(); return !!d; })()";

    private static final int CHOOSE_PHOTO = 1;

    private WebView web;
    private ValueCallback<Uri[]> photo; // the page that waits for a photo

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true); // saved progress
        web.getSettings().setTextZoom(100);
        web.setWebChromeClient(new WebChromeClient() {
            /** A photo of one's own for the jigsaw. The system shows the photos, so the app needs no permission. */
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                answer(null); // an older question that was never answered
                photo = callback;
                try {
                    startActivityForResult(params.createIntent(), CHOOSE_PHOTO);
                } catch (ActivityNotFoundException e) {
                    answer(null);
                }
                return true;
            }
        });

        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(getColor(R.color.background));
        frame.addView(web);
        if (Build.VERSION.SDK_INT >= 35) {
            // Apps draw behind the system bars from Android 15 on; keep the game clear of them.
            frame.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(frame);
        web.loadUrl(MENU);
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request == CHOOSE_PHOTO) answer(WebChromeClient.FileChooserParams.parseResult(result, data));
        else super.onActivityResult(request, result, data);
    }

    /** The page has to get an answer, also when nothing was chosen; otherwise it never asks again. */
    private void answer(Uri[] chosen) {
        if (photo == null) return;
        ValueCallback<Uri[]> waiting = photo;
        photo = null;
        waiting.onReceiveValue(chosen);
    }

    /** Back closes an open dialog, then returns to the menu, then leaves the app. */
    @Override
    public void onBackPressed() {
        web.evaluateJavascript(CLOSE_DIALOG, closed -> {
            if ("true".equals(closed)) return;
            if (MENU.equals(web.getUrl())) finish();
            else web.loadUrl(MENU);
        });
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
        web.destroy();
        super.onDestroy();
    }
}
