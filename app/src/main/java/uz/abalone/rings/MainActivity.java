package uz.abalone.rings;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.IOException;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

public final class MainActivity extends Activity {
    private static final int SAVE_CSV = 10;
    private static final Set<String> EXPORTS = new HashSet<>(Arrays.asList(
        "models.csv", "errors_by_group.csv", "importance.csv", "ablations.csv",
        "holdout_predictions.csv", "test_predictions.csv"));
    private String pendingExport;

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        if (state != null) pendingExport = state.getString("export");
        WebView web = new WebView(this);
        web.setBackgroundColor(0xFFF5F5EC);
        getWindow().setStatusBarColor(0xFFF5F5EC);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        web.setOnApplyWindowInsetsListener((view, insets) -> {
            view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setBlockNetworkLoads(true);
        web.addJavascriptInterface(new AssetBridge(), "AbaloneAndroid");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true;
            }
        });
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
    }

    public final class AssetBridge {
        @JavascriptInterface
        public String readModelAsset(String name) {
            if (!"model.json".equals(name) && !"report.json".equals(name)) return null;
            try (InputStream input = getAssets().open(name);
                 ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                int read;
                while ((read = input.read(buffer)) != -1) output.write(buffer, 0, read);
                return output.toString("UTF-8");
            } catch (IOException error) {
                return null;
            }
        }

        @JavascriptInterface
        public void save(String name) {
            if (!EXPORTS.contains(name)) return;
            runOnUiThread(() -> {
                if (pendingExport != null) return;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("text/csv")
                    .putExtra(Intent.EXTRA_TITLE, name);
                try {
                    pendingExport = name;
                    startActivityForResult(intent, SAVE_CSV);
                } catch (android.content.ActivityNotFoundException error) {
                    pendingExport = null;
                    Toast.makeText(MainActivity.this, "Fayl saqlash oynasi mavjud emas.", Toast.LENGTH_LONG).show();
                }
            });
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        state.putString("export", pendingExport);
        super.onSaveInstanceState(state);
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code != SAVE_CSV) return;
        String name = pendingExport;
        pendingExport = null;
        if (result != RESULT_OK || data == null || data.getData() == null || !EXPORTS.contains(name)) return;
        try (InputStream input = getAssets().open(name);
             OutputStream output = getContentResolver().openOutputStream(data.getData())) {
            if (output == null) throw new IOException("Output unavailable");
            byte[] buffer = new byte[8192];
            int read;
            while ((read = input.read(buffer)) != -1) output.write(buffer, 0, read);
            Toast.makeText(this, "CSV saqlandi.", Toast.LENGTH_SHORT).show();
        } catch (IOException | SecurityException error) {
            Toast.makeText(this, "CSV saqlanmadi. Boshqa papkani tanlang.", Toast.LENGTH_LONG).show();
        }
    }
}
