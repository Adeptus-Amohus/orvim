package local.lifeos.client

import android.content.Context
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

/** The clock as the person reads it in Orvim. Records keep "HH:MM" whatever is shown here. */
internal object OrvimTimeText {
  private const val SPACE="\u00a0"
  private fun preference(context:Context,key:String):Boolean =
    context.getSharedPreferences("orvim_widgets",Context.MODE_PRIVATE).let{if(it.contains(key))it.getBoolean(key,false) else OrvimWidgetLanguage.english(context)}
  fun twelveHour(context:Context)=preference(context,"twelveHour")
  fun sundayFirst(context:Context)=preference(context,"sundayFirst")

  fun clock(context:Context,minute:Int)=clock(minute,twelveHour(context))
  fun range(context:Context,from:Int,to:Int)=range(from,to,twelveHour(context))
  /** Day and month stand in the order of the language: "24 дек." but "Dec 24". */
  fun date(value:LocalDate,english:Boolean,ru:String,en:String):String=
    value.format(DateTimeFormatter.ofPattern(if(english)en else ru,if(english)Locale.US else Locale.forLanguageTag("ru")))
  fun hour(context:Context,minute:Int)=hour(minute,twelveHour(context))

  private fun half(minute:Int)=if(minute/60%24<12)"AM" else "PM"
  private fun twelve(minute:Int)=(minute/60%12).let{if(it==0)12 else it}
  fun clock(minute:Int,twelveHour:Boolean):String =
    if(twelveHour)String.format(Locale.US,"%d:%02d",twelve(minute),minute%60)+SPACE+half(minute)
    else String.format(Locale.US,"%02d:%02d",minute/60,minute%60)
  fun hour(minute:Int,twelveHour:Boolean):String =
    if(twelveHour)twelve(minute).toString()+SPACE+half(minute) else clock(minute,false)
  /** "10–11:30 AM": the shared half of the day is written once, as in the app. */
  fun range(from:Int,to:Int,twelveHour:Boolean):String {
    if(!twelveHour)return clock(from,false)+"–"+clock(to,false)
    fun short(minute:Int)=twelve(minute).toString()+if(minute%60==0)"" else String.format(Locale.US,":%02d",minute%60)
    val shared=to<1440 && from<=to && half(from)==half(to)
    return short(from)+(if(shared)"" else SPACE+half(from))+"–"+short(to)+SPACE+half(to)
  }
}
