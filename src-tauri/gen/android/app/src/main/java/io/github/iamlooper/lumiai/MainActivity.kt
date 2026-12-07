package io.github.iamlooper.lumiai

import android.content.ComponentName
import android.graphics.Color
import android.view.View
import android.content.pm.PackageManager
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  // Arayüzden uygulama simgesini değiştirmek için küçük köprü.
  private inner class IconBridge {
    // Seçilen temaya göre kenar boşluğu rengi ve durum çubuğu simgeleri.
    @JavascriptInterface
    fun setDark(dark: Boolean) {
      runOnUiThread {
        findViewById<View>(android.R.id.content).setBackgroundColor(
          Color.parseColor(if (dark) "#111418" else "#F8F9FF")
        )
        val bars = WindowCompat.getInsetsController(window, window.decorView)
        bars.isAppearanceLightStatusBars = !dark
        bars.isAppearanceLightNavigationBars = !dark
      }
    }

    @JavascriptInterface
    fun setIcon(id: String) {
      val aliases = mapOf("neon" to "IconNeon", "mavi" to "IconMavi", "dugum" to "IconDugum", "siyah" to "IconSiyah")
      val selected = aliases[id] ?: return
      // Önce yenisi açılır; hiç simgesiz an kalmaz.
      for (alias in listOf(selected) + aliases.values.filter { it != selected }) {
        packageManager.setComponentEnabledSetting(
          ComponentName(packageName, "$packageName.$alias"),
          if (alias == selected) PackageManager.COMPONENT_ENABLED_STATE_ENABLED
          else PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
          PackageManager.DONT_KILL_APP
        )
      }
    }
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    webView.addJavascriptInterface(IconBridge(), "DarknesIcon")
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)

    // Inset the content away from system bars and display cutouts while
    // keeping the background color visible behind them (native feel).
    ViewCompat.setOnApplyWindowInsetsListener(
      findViewById(android.R.id.content)
    ) { view, windowInsets ->
      val insets = windowInsets.getInsets(
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
      )
      view.setPadding(insets.left, insets.top, insets.right, insets.bottom)
      windowInsets
    }
  }
}
