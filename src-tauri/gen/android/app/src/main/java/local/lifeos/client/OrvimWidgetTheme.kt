package local.lifeos.client

import android.content.Context
import android.content.res.Configuration
import android.content.res.ColorStateList
import android.graphics.Color
import android.widget.RemoteViews

/** Non-sensitive appearance cache: a thought widget never needs to decrypt user records. */
data class OrvimWidgetTheme(val dark:Boolean,val custom:Int?,val baseAccent:Int,val baseSoft:Int,val baseText:Int,val surfaceRes:Int,val softRes:Int,val thoughtRes:Int,val pickerRes:Int){
  val ink=Color.parseColor(if(dark)"#f3f5f7" else "#171b20")
  val muted=Color.parseColor(if(dark)"#acb7c1" else "#606a74")
  val line=Color.parseColor(if(dark)"#363d44" else "#d7dde3")
  val surface=Color.parseColor(if(dark)"#1c2025" else "#ffffff")
  val accent=custom ?: baseAccent
  val soft=if(custom==null)baseSoft else mix(surface,custom,0.16f)
  val accentText=if(custom==null)baseText else mix(ink,custom,0.35f)
  /** The cursor and the selection of a text field take their colour from the theme of its context. */
  fun tinted(context:Context)=android.view.ContextThemeWrapper(context,pickerRes)
  /** Line and background of a record in the colour the user gave it. */
  fun tone(name:String):Pair<Int,Int> = if(name=="custom")accentText to soft else when(name){
    "pine" -> if(dark)"#68c596" to "#23372c" else "#177b51" to "#e8f3ec"
    "winter" -> if(dark)"#82d5f2" to "#223846" else "#1684b6" to "#e9f5fb"
    "scarlet" -> if(dark)"#ff7779" to "#3c2425" else "#dc393d" to "#fdeceb"
    "neutral" -> if(dark)"#bac3cc" to "#30363d" else "#75818c" to "#eef1f3"
    else -> if(dark)"#ffca4d" to "#3b3321" else "#946000" to "#fff4d5"
  }.let{(line,back)->Color.parseColor(line) to Color.parseColor(back)}
  fun resourceColor(id:Int)=when(id){R.color.widget_ink->ink;R.color.widget_muted->muted;R.color.widget_tint->soft;R.color.widget_surface->surface;else->ink}
  fun background(views:RemoteViews,id:Int,kind:String){
    views.setInt(id,"setBackgroundResource",when(kind){"soft"->softRes;"thought"->thoughtRes;else->surfaceRes})
    if(custom!=null && android.os.Build.VERSION.SDK_INT>=31){
      val tint=when(kind){"soft"->soft;"thought"->(soft and 0x00ffffff) or (230 shl 24);else->surface}
      views.setColorStateList(id,"setBackgroundTintList",ColorStateList.valueOf(tint))
    }else if(android.os.Build.VERSION.SDK_INT>=31)views.setColorStateList(id,"setBackgroundTintList",null as ColorStateList?)
  }
  companion object{
    private fun color(value:String)=Color.parseColor(value)
    private fun mix(a:Int,b:Int,t:Float)=Color.rgb((Color.red(a)*(1-t)+Color.red(b)*t).toInt(),(Color.green(a)*(1-t)+Color.green(b)*t).toInt(),(Color.blue(a)*(1-t)+Color.blue(b)*t).toInt())
    private val pickers=mapOf(
      "sun_light" to R.style.Orvim_Picker_Light_Sun,"sun_dark" to R.style.Orvim_Picker_Dark_Sun,
      "pine_light" to R.style.Orvim_Picker_Light_Pine,"pine_dark" to R.style.Orvim_Picker_Dark_Pine,
      "scarlet_light" to R.style.Orvim_Picker_Light_Scarlet,"scarlet_dark" to R.style.Orvim_Picker_Dark_Scarlet,
      "winter_light" to R.style.Orvim_Picker_Light_Winter,"winter_dark" to R.style.Orvim_Picker_Dark_Winter)
    /** Styles are fixed at build time, so a colour of one's own borrows the closest palette. */
    private fun nearest(color:Int):String{
      val hsv=FloatArray(3);Color.colorToHSV(color,hsv)
      return when(hsv[0]){in 25f..75f->"sun";in 75f..165f->"pine";in 165f..290f->"winter";else->"scarlet"}
    }
    fun load(context:Context):OrvimWidgetTheme{
      val prefs=context.getSharedPreferences("orvim_widgets",Context.MODE_PRIVATE)
      val dark=when(prefs.getString("appearance","system")){"dark"->true;"light"->false;else->context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK==Configuration.UI_MODE_NIGHT_YES}
      val palette=prefs.getString("palette","sun")
      val custom=if(palette=="custom")runCatching{color(prefs.getString("customColor","#8c6ad8")!!)}.getOrNull()else null
      val key=(if(palette in listOf("sun","pine","scarlet","winter"))palette else "sun")+"_"+if(dark)"dark" else "light"
      val picker=pickers.getValue((if(custom==null)key.substringBefore('_') else nearest(custom))+"_"+key.substringAfter('_'))
      return when(key){
        "sun_light" -> OrvimWidgetTheme(dark,custom,color("#d99c00"),color("#fff4d5"),color("#946000"),R.drawable.widget_sun_light_surface,R.drawable.widget_sun_light_soft,R.drawable.widget_sun_light_thought,picker)
        "sun_dark" -> OrvimWidgetTheme(dark,custom,color("#ffca4d"),color("#3b3321"),color("#ffca4d"),R.drawable.widget_sun_dark_surface,R.drawable.widget_sun_dark_soft,R.drawable.widget_sun_dark_thought,picker)
        "pine_light" -> OrvimWidgetTheme(dark,custom,color("#177b51"),color("#e8f3ec"),color("#166a47"),R.drawable.widget_pine_light_surface,R.drawable.widget_pine_light_soft,R.drawable.widget_pine_light_thought,picker)
        "pine_dark" -> OrvimWidgetTheme(dark,custom,color("#68c596"),color("#23372c"),color("#68c596"),R.drawable.widget_pine_dark_surface,R.drawable.widget_pine_dark_soft,R.drawable.widget_pine_dark_thought,picker)
        "scarlet_light" -> OrvimWidgetTheme(dark,custom,color("#dc393d"),color("#fdeceb"),color("#bd292d"),R.drawable.widget_scarlet_light_surface,R.drawable.widget_scarlet_light_soft,R.drawable.widget_scarlet_light_thought,picker)
        "scarlet_dark" -> OrvimWidgetTheme(dark,custom,color("#ff7779"),color("#3c2425"),color("#ff7779"),R.drawable.widget_scarlet_dark_surface,R.drawable.widget_scarlet_dark_soft,R.drawable.widget_scarlet_dark_thought,picker)
        "winter_light" -> OrvimWidgetTheme(dark,custom,color("#1684b6"),color("#e9f5fb"),color("#146786"),R.drawable.widget_winter_light_surface,R.drawable.widget_winter_light_soft,R.drawable.widget_winter_light_thought,picker)
        "winter_dark" -> OrvimWidgetTheme(dark,custom,color("#82d5f2"),color("#223846"),color("#82d5f2"),R.drawable.widget_winter_dark_surface,R.drawable.widget_winter_dark_soft,R.drawable.widget_winter_dark_thought,picker)
        else -> error("Unknown widget theme")
      }
    }
  }
}
