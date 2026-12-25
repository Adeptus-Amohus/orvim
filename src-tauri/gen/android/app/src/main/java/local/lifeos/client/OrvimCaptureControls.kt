package local.lifeos.client

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.text.InputType
import android.view.Gravity
import android.widget.Button
import android.widget.EditText

/** Shared controls for native widget dialogs, which do not use the WebView CSS. */
internal class OrvimCaptureControls(private val context:Context,private val theme:OrvimWidgetTheme){
  private fun dp(v:Int)=(v*context.resources.displayMetrics.density).toInt()
  fun background(fill:Int,outline:Boolean=false)=GradientDrawable().apply{
    setColor(fill);cornerRadius=dp(12).toFloat()
    if(outline)setStroke(dp(1),theme.line)
  }
  fun style(button:Button,accent:Boolean=false,outline:Boolean=false){
    button.backgroundTintList=null
    button.setTextColor(if(accent)theme.accentText else theme.ink)
    val shape=background(if(accent)theme.soft else theme.surface,outline)
    button.background=RippleDrawable(ColorStateList.valueOf((theme.accent and 0x00ffffff) or 0x26000000),shape,null)
  }
  fun button(text:String,accent:Boolean=false)=Button(context).apply{
    this.text=text;isAllCaps=false;stateListAnimator=null;elevation=0f
    textSize=14f;minWidth=0;minimumWidth=0;minHeight=dp(48);minimumHeight=dp(48)
    setPadding(dp(12),dp(10),dp(12),dp(10));gravity=Gravity.CENTER
    style(this,accent,!accent)
  }
  fun field(hint:String,numeric:Boolean=false)=EditText(theme.tinted(context)).apply{
    this.hint=hint;textSize=16f;minHeight=dp(48)
    setTextColor(theme.ink);setHintTextColor(theme.muted)
    setPadding(dp(12),dp(12),dp(12),dp(12))
    inputType=if(numeric)InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL else InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
    maxLines=if(numeric)1 else 4
    backgroundTintList=null;background=background(theme.surface,true)
  }
}
