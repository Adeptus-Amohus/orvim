package local.lifeos.client

import android.app.Activity
import android.graphics.Paint
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.LayerDrawable
import android.view.Gravity
import android.widget.*
import org.json.JSONObject
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

/** All records that share one time: the widget has room for two names, here all are readable. */
internal class OrvimWidgetOverlaps(private val activity:Activity,private val content:LinearLayout,title:TextView,private val en:Boolean,raw:String?,private val edit:(String?)->Unit){
  private fun t(ru:String,enText:String)=if(en)enText else ru
  private fun dp(v:Int)=(v*activity.resources.displayMetrics.density).toInt()
  private val theme=OrvimWidgetTheme.load(activity)
  init{
    val place=runCatching{require(raw!=null && raw.length<=1000);JSONObject(raw)}.getOrNull()
    val date=runCatching{LocalDate.parse(place?.optString("date"))}.getOrNull()
    val from=place?.optInt("from") ?: 0;val to=place?.optInt("to") ?: 0
    val records=if(date==null)emptyList() else OrvimWidgetSchedule.clusters(OrvimWidgets.rows(OrvimWidgets.day(OrvimWidgets.read(activity),date.toString())))
      .flatMap{it.cards}.map{it.first}.filter{it.start<to && it.end>from}
    if(date==null || records.isEmpty()){
      Toast.makeText(activity,t("Записи уже недоступны. Обновите виджет.","Records unavailable. Refresh the widget."),Toast.LENGTH_LONG).show();activity.finish()
    }else{
      val end=records.maxOf{OrvimWidgetSchedule.end(it.item,it.start)}
      title.text=date.format(DateTimeFormatter.ofPattern("d MMM",if(en)Locale.ENGLISH else Locale.forLanguageTag("ru")))+", "+clock(records.first().start)+"–"+clock(end)
      for(record in records)content.addView(row(record.item,record.start,date),LinearLayout.LayoutParams(-1,-2).apply{bottomMargin=dp(8)})
    }
  }
  private fun clock(minute:Int)=String.format(Locale.US,"%02d:%02d",minute/60,minute%60)
  private fun reference(item:JSONObject)=JSONObject().put("id",item.optLong("id")).put("kind",item.optString("kind")).also{
    if(item.has("operation"))it.put("targetOperation",item.optString("operation"))
  }
  private fun row(item:JSONObject,start:Int,date:LocalDate)=LinearLayout(activity).apply{
    gravity=Gravity.CENTER_VERTICAL
    val (line,back)=theme.tone(item.optString("tone"))
    // The coloured edge of the card in the schedule.
    background=LayerDrawable(arrayOf(line,back).map{GradientDrawable().apply{setColor(it);cornerRadius=dp(12).toFloat()}}.toTypedArray()).apply{setLayerInset(1,dp(4),0,0,0)}
    var done=item.optBoolean("done")
    val name=TextView(activity).apply{text=item.optString("title");textSize=15f;setTextColor(theme.ink);maxLines=3;ellipsize=android.text.TextUtils.TruncateAt.END}
    val check=ImageView(activity).apply{setPadding(dp(13),dp(13),dp(11),dp(11));scaleType=ImageView.ScaleType.FIT_CENTER}
    fun show(){
      check.setImageBitmap(OrvimWidgets.checkIcon(activity,done))
      check.contentDescription=(if(done)t("Вернуть: ","Undo completion: ") else t("Выполнить: ","Complete: "))+item.optString("title")
      name.paintFlags=if(done)name.paintFlags or Paint.STRIKE_THRU_TEXT_FLAG else name.paintFlags and Paint.STRIKE_THRU_TEXT_FLAG.inv()
    }
    show()
    check.setOnClickListener{
      done=!done;show();check.isEnabled=false
      val command=reference(item).put("action","complete").put("done",done).put("date",date.toString())
      Thread{
        val saved=runCatching{OrvimWidgets.enqueue(activity.applicationContext,listOf(command)){activity.runOnUiThread{check.isEnabled=true}}}.isSuccess
        if(!saved)activity.runOnUiThread{
          check.isEnabled=true
          done=!done;show();Toast.makeText(activity,t("Не сохранено. Повторите.","Not saved. Try again."),Toast.LENGTH_LONG).show()
        }
      }.start()
    }
    addView(check,LinearLayout.LayoutParams(dp(48),dp(48)))
    val text=LinearLayout(activity).apply{
      orientation=LinearLayout.VERTICAL;setPadding(0,dp(8),dp(12),dp(8));gravity=Gravity.CENTER_VERTICAL;minimumHeight=dp(56)
      addView(name)
      addView(TextView(activity).apply{text=item.optString("start")+"–"+clock(OrvimWidgetSchedule.end(item,start));textSize=13f;setTextColor(theme.muted)})
      contentDescription=t("Изменить: ","Edit: ")+item.optString("title")
      setOnClickListener{edit(reference(item).toString())}
    }
    addView(text,LinearLayout.LayoutParams(0,-2,1f))
  }
}
