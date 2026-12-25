package local.lifeos.client

import android.app.Activity
import android.graphics.drawable.GradientDrawable
import android.text.InputType
import android.text.Editable
import android.text.TextWatcher
import android.view.View
import android.widget.*
import org.json.JSONObject
import java.time.LocalDate
import java.time.LocalTime

/** Edits only an existing projected record; a launcher cannot invent a database ID. */
class OrvimWidgetScheduleEditor(val activity:Activity,val content:LinearLayout,val en:Boolean,raw:String?){
  private fun t(ru:String,enText:String)=if(en)enText else ru
  private fun dp(v:Int)=(v*activity.resources.displayMetrics.density).toInt()
  private val theme=OrvimWidgetTheme.load(activity)
  private fun field(value:String,numeric:Boolean=false)=EditText(theme.tinted(activity)).apply{
    setText(value);setTextColor(theme.ink);textSize=16f;minHeight=dp(48)
    inputType=if(numeric)InputType.TYPE_CLASS_NUMBER else InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
    setPadding(dp(12),dp(8),dp(12),dp(8))
    background=GradientDrawable().apply{setColor(theme.surface);setStroke(dp(1),theme.line);cornerRadius=dp(12).toFloat()}
  }
  private fun button(value:String)=Button(activity).apply{text=value;isAllCaps=false;stateListAnimator=null;minHeight=dp(52);setPadding(dp(12),dp(10),dp(12),dp(10));setTextColor(theme.accentText);background=GradientDrawable().apply{setColor(theme.soft);cornerRadius=dp(12).toFloat()}}
  init{
    val ref=runCatching{require(raw!=null && raw.length<=1000);JSONObject(raw)}.getOrNull()
    var found:JSONObject?=null;var selectedDate=LocalDate.now()
    val days=OrvimWidgets.read(activity).optJSONArray("days")
    if(ref!=null && days!=null)for(i in 0 until days.length())for(item in OrvimWidgets.rows(days.getJSONObject(i))){
      if((ref.has("targetOperation") && item.optString("operation")==ref.optString("targetOperation")) || (!ref.has("targetOperation") && item.optLong("id")==ref.optLong("id") && item.optString("kind")==ref.optString("kind"))){found=item;selectedDate=LocalDate.parse(days.getJSONObject(i).getString("date"))}
    }
    if(found==null || ref==null){Toast.makeText(activity,t("Запись уже недоступна. Обновите виджет.","Record unavailable. Refresh the widget."),Toast.LENGTH_LONG).show();activity.finish()}
    else{
      val item=found!!
      // A task without a time stays so until a time is chosen here.
      var timed=OrvimWidgetSchedule.minute(item.optString("start"))!=null
      var selectedTime=runCatching{LocalTime.parse(item.optString("start"))}.getOrDefault(LocalTime.now().withMinute(0).withSecond(0).withNano(0))
      val title=field(item.optString("title"));title.hint=t("Название","Title");title.setHintTextColor(theme.muted);content.addView(title)
      fun dateLabel()=t("Дата · ","Date · ")+OrvimWidgetLanguage.date(activity,selectedDate)
      val date=button(dateLabel());val time=button(selectedTime.toString());val endTime=button("")
      content.addView(date,LinearLayout.LayoutParams(-1,-2).apply{topMargin=dp(12);bottomMargin=dp(12)})
      val timeRow=LinearLayout(activity);timeRow.addView(time,LinearLayout.LayoutParams(0,-2,1f));timeRow.addView(endTime,LinearLayout.LayoutParams(0,-2,1f).apply{marginStart=dp(12)});content.addView(timeRow,LinearLayout.LayoutParams(-1,-2).apply{bottomMargin=dp(12)})
      // Without a time only the length counts: late in the evening midnight must not cut it.
      val length=item.optInt("duration",30).coerceIn(1,1439)
      val at=(selectedTime.toSecondOfDay()/60).let{if(timed)it else minOf(it,1440-length)}
      val minutes=OrvimWidgetSchedule.end(item,at)-at
      val minutesLabel=TextView(activity).apply{text=t("Длительность, минут","Duration, minutes");setTextColor(theme.muted);setPadding(0,0,0,dp(4))};content.addView(minutesLabel)
      val duration=field(minutes.coerceAtLeast(1).toString(),true);duration.hint=t("Длительность","Duration");duration.setHintTextColor(theme.muted);content.addView(duration)
      var synchronizing=false
      lateinit var grid:OrvimScheduleTimeGrid
      fun synchronize(start:Int,length:Int){
        selectedTime=LocalTime.of(start/60,start%60)
        time.text=t("Начало ","Start ")+selectedTime.toString()
        endTime.text=t("Конец ","End ")+String.format(java.util.Locale.US,"%02d:%02d",(start+length)/60,(start+length)%60)
        if(duration.text.toString()!=length.toString()){synchronizing=true;duration.setText(length.toString());synchronizing=false}
      }
      grid=OrvimScheduleTimeGrid(activity,theme,item){start,length->synchronize(start,length)}
      fun updateDay(){grid.neighbors=OrvimWidgets.rows(OrvimWidgets.day(OrvimWidgets.read(activity),selectedDate.toString())).filter{it.optLong("id")!=item.optLong("id")||it.optString("kind")!=item.optString("kind")};grid.invalidate()}
      fun applyRange(start:Int,length:Int){grid.updateRange(start,length);synchronize(grid.start,grid.duration)}
      val scroll=ScrollView(activity).apply{isFillViewport=false;isNestedScrollingEnabled=true;addView(grid)}
      content.addView(scroll,LinearLayout.LayoutParams(-1,dp(320)).apply{topMargin=dp(12);bottomMargin=dp(8)})
      fun showTime(){
        for(part in listOf(endTime,minutesLabel,duration,scroll))part.visibility=if(timed)View.VISIBLE else View.GONE
        if(!timed)time.text=t("Без времени","No time")
      }
      date.setOnClickListener{OrvimPickers.date(activity,selectedDate){selectedDate=it;date.text=dateLabel();updateDay()}.show()}
      time.setOnClickListener{OrvimPickers.time(activity,selectedTime.hour,selectedTime.minute){h,m->timed=true;applyRange(h*60+m,grid.duration);showTime();grid.scrollToTask()}.show()}
      endTime.setOnClickListener{val end=grid.start+grid.duration;OrvimPickers.time(activity,end/60%24,end%60){h,m->val minute=if(h==0&&m==0)1440 else h*60+m;if(minute>grid.start)applyRange(grid.start,minute-grid.start)else Toast.makeText(activity,t("Конец должен быть позже начала","End must follow start"),Toast.LENGTH_SHORT).show()}.show()}
      duration.addTextChangedListener(object:TextWatcher{
        override fun beforeTextChanged(s:CharSequence?,start:Int,count:Int,after:Int){}
        override fun onTextChanged(s:CharSequence?,start:Int,before:Int,count:Int){if(synchronizing)return;val length=s.toString().toIntOrNull() ?: return;if(length in 1..grid.maximumDuration()){grid.updateRange(grid.start,length);time.text=t("Начало ","Start ")+selectedTime.toString();endTime.text=t("Конец ","End ")+String.format(java.util.Locale.US,"%02d:%02d",(grid.start+length)/60,(grid.start+length)%60)}}
        override fun afterTextChanged(s:Editable?){}
      })
      applyRange(at,minutes.coerceAtLeast(1));showTime();updateDay();grid.scrollToTask()
      val status=TextView(activity).apply{setTextColor(theme.muted)};content.addView(status)
      val save=button(t("Сохранить","Save"));content.addView(save)
      save.setOnClickListener{
        val name=title.text.toString().trim();val length=duration.text.toString().toIntOrNull()
        if(name.isEmpty() || name.length>180){title.error=t("Название: 1–180 символов","Title: 1–180 characters");return@setOnClickListener}
        if(length==null || length !in 1..grid.maximumDuration()){duration.error=t("Конец не позже 24:00","End no later than 24:00");return@setOnClickListener}
        val command=JSONObject(ref.toString()).put("action","edit").put("text",name).put("date",selectedDate.toString()).put("time",if(timed)selectedTime.toString() else "").put("duration",length).put("at",System.currentTimeMillis())
        save.isEnabled=false
        Thread{try{OrvimWidgets.enqueue(activity.applicationContext,listOf(command)){activity.runOnUiThread{activity.finish()}}}catch(_:Exception){activity.runOnUiThread{save.isEnabled=true;status.text=t("Не сохранено. Повторите.","Not saved. Try again.")}}}.start()
      }
    }
  }
}
