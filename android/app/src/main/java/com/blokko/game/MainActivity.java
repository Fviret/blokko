package com.blokko.game;

import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /** Marque et modèle du téléphone, lus par src/device.js (règles par téléphone). */
    public static class DeviceInfo {

        @JavascriptInterface
        public String name() {
            return Build.MANUFACTURER + " " + Build.MODEL;
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (bridge == null) return;
        bridge.getWebView().addJavascriptInterface(new DeviceInfo(), "BlokkoDevice");
        if (isPixel()) requestSmoothDisplay(bridge.getWebView());
    }

    private static boolean isPixel() {
        return "Google".equalsIgnoreCase(Build.MANUFACTURER) && Build.MODEL.startsWith("Pixel");
    }

    /** Demande la fréquence d'écran la plus élevée (90 ou 120 Hz), à résolution égale. */
    @SuppressWarnings("deprecation")
    private void requestSmoothDisplay(WebView webView) {
        Display display = getWindowManager().getDefaultDisplay();
        Display.Mode current = display.getMode();
        Display.Mode best = current;
        for (Display.Mode m : display.getSupportedModes()) {
            boolean sameSize = m.getPhysicalWidth() == current.getPhysicalWidth() && m.getPhysicalHeight() == current.getPhysicalHeight();
            if (sameSize && m.getRefreshRate() > best.getRefreshRate()) best = m;
        }
        WindowManager.LayoutParams params = getWindow().getAttributes();
        params.preferredDisplayModeId = best.getModeId();
        getWindow().setAttributes(params);
        // Android 15 et plus : l'écran adapte sa fréquence vue par vue
        if (Build.VERSION.SDK_INT >= 35) webView.setRequestedFrameRate(View.REQUESTED_FRAME_RATE_CATEGORY_HIGH);
    }
}
