package local.lifeos.client

import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.os.Bundle
import android.os.Build
import android.webkit.WebView
import android.view.View
import android.view.ActionMode
import android.view.MotionEvent
import android.view.ViewConfiguration
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebSettingsCompat
import androidx.webkit.WebViewFeature

class MainActivity : TauriActivity() {
  private val appearancePreferences by lazy { getSharedPreferences("orvim-appearance", MODE_PRIVATE) }
  private var appearanceMode = "system"
  private var lifeWebView: WebView? = null
  private var floatingSelection: ActionMode? = null
  private var tappedSelection: ActionMode? = null
  private var tapX = 0f
  private var tapY = 0f

  override fun onActionModeStarted(mode: ActionMode) {
    super.onActionModeStarted(mode)
    if (mode.type == ActionMode.TYPE_FLOATING && lifeWebView != null) floatingSelection = mode
  }

  override fun onActionModeFinished(mode: ActionMode) {
    if (floatingSelection === mode) floatingSelection = null
    if (tappedSelection === mode) tappedSelection = null
    super.onActionModeFinished(mode)
  }

  override fun dispatchTouchEvent(event: MotionEvent): Boolean {
    when (event.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        tappedSelection = floatingSelection
        tapX = event.x
        tapY = event.y
      }
      MotionEvent.ACTION_MOVE -> {
        val slop = ViewConfiguration.get(this).scaledTouchSlop
        if (kotlin.math.abs(event.x - tapX) > slop || kotlin.math.abs(event.y - tapY) > slop) {
          tappedSelection = null
        }
      }
      MotionEvent.ACTION_CANCEL, MotionEvent.ACTION_POINTER_DOWN -> tappedSelection = null
    }
    val handled = super.dispatchTouchEvent(event)
    if (event.actionMasked == MotionEvent.ACTION_UP) {
      val selection = tappedSelection
      tappedSelection = null
      if (selection != null && selection === floatingSelection &&
        event.eventTime - event.downTime < ViewConfiguration.getLongPressTimeout()) selection.finish()
    }
    return handled
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    // A restored window still has the intent it was first opened with: that click was handled long ago.
    if (savedInstanceState != null || (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) {
      intent.data = null
      intent.removeExtra("lifeKind")
      if (intent.action in listOf(Intent.ACTION_SEND, Intent.ACTION_SEND_MULTIPLE)) intent.action = Intent.ACTION_MAIN
    }
    appearanceMode = appearancePreferences.getString("mode", "system") ?: "system"
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    applySystemBarAppearance()
    // Own insets here so older Android WebViews also resize above the IME.
    // Consuming them prevents CSS safe-area padding from being applied twice.
    val content = findViewById<View>(android.R.id.content)
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val safe = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or
          WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime()
      )
      view.setPadding(safe.left, safe.top, safe.right, safe.bottom)
      WindowInsetsCompat.CONSUMED
    }
    ViewCompat.requestApplyInsets(content)
  }

  override fun onNewIntent(intent: Intent) {
    // The plugin may not be there yet: it reads the click from the window later.
    setIntent(intent)
    super.onNewIntent(intent)
  }

  fun setOrvimAppearance(mode: String) {
    if (appearanceMode != mode) {
      appearanceMode = mode
      appearancePreferences.edit().putString("mode", mode).apply()
    }
    applySystemBarAppearance()
  }

  private fun darkAppearance() = when (appearanceMode) {
    "dark" -> true
    "light" -> false
    else -> (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) ==
      Configuration.UI_MODE_NIGHT_YES
  }

  private fun workspaceBackground() =
    if (darkAppearance()) Color.rgb(16, 19, 23) else Color.rgb(243, 245, 247)

  @Suppress("DEPRECATION")
  private fun applySystemBarAppearance() {
    val dark = darkAppearance()
    // Keep the native padding behind the transparent bars in the workspace theme.
    val background = workspaceBackground()
    val content = findViewById<View>(android.R.id.content)
    window.setBackgroundDrawable(ColorDrawable(background))
    content.setBackgroundColor(background)
    lifeWebView?.setBackgroundColor(background)
    val controller = WindowInsetsControllerCompat(window, content)
    controller.isAppearanceLightStatusBars = !dark
    controller.isAppearanceLightNavigationBars = !dark
    if (Build.VERSION.SDK_INT >= 29) {
      window.isNavigationBarContrastEnforced = false
    } else {
      // Android 7.x only supports light navigation controls.
      window.navigationBarColor = if (Build.VERSION.SDK_INT >= 26) background else Color.BLACK
    }
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    applySystemBarAppearance()
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    lifeWebView = webView
    OrvimPlugin.attach(this, webView)
    // A new WebView is white until the page paints something, also in a dark workspace.
    webView.setBackgroundColor(workspaceBackground())
    webView.post { preferSmoothRendering() }
    if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
      WebSettingsCompat.setAlgorithmicDarkeningAllowed(webView.settings, false)
    }
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        floatingSelection?.let { it.finish(); return }
        // Dismiss the IME before navigating; the form and its scroll remain intact.
        val content = findViewById<View>(android.R.id.content)
        if (ViewCompat.getRootWindowInsets(content)?.isVisible(WindowInsetsCompat.Type.ime()) == true) {
          WindowInsetsControllerCompat(window, content).hide(WindowInsetsCompat.Type.ime())
          return
        }
        webView.evaluateJavascript(
          "window.dispatchEvent(new Event('life-os:back', {cancelable: true}))"
        ) { unhandled ->
          if (unhandled == "true") moveTaskToBack(true)
        }
      }
    })
  }

  private fun preferSmoothRendering() {
    val webView = lifeWebView ?: return
    if (Build.VERSION.SDK_INT >= 35) {
      // ARR boosts drawing/scrolling without a timer that continuously redraws.
      webView.requestedFrameRate = View.REQUESTED_FRAME_RATE_CATEGORY_HIGH
    } else {
      val display = webView.display ?: return
      val current = display.mode
      val rate = display.supportedModes
        .filter { it.physicalWidth == current.physicalWidth && it.physicalHeight == current.physicalHeight }
        .maxOfOrNull { it.refreshRate } ?: return
      val attributes = window.attributes
      if (attributes.preferredRefreshRate != rate) {
        attributes.preferredRefreshRate = rate
        window.attributes = attributes
      }
    }
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) preferSmoothRendering()
  }

  override fun onPause() {
    floatingSelection?.finish()
    LifeAlarms.leaveForeground()
    OrvimDictation.stopAll()
    lifeWebView?.evaluateJavascript(
      "window.dispatchEvent(new Event('life-os:pause'))", null
    )
    super.onPause()
  }
  override fun onResume() {
    super.onResume()
    applySystemBarAppearance()
    LifeAlarms.enterForeground(this)
    lifeWebView?.evaluateJavascript("window.dispatchEvent(new Event('life-os:resume'))", null)
  }
}
