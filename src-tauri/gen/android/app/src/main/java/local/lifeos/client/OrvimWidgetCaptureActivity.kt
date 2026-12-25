package local.lifeos.client

import android.content.Context
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.text.InputFilter
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.*
import androidx.appcompat.app.AppCompatActivity
import org.json.JSONObject
import java.time.LocalDate
import java.time.LocalDateTime
import java.util.Locale

/** A small launcher-owned entry window. It never instantiates Tauri or MainActivity. */
open class OrvimWidgetCaptureActivity:AppCompatActivity(){
  override fun attachBaseContext(base:Context){
    val language=base.getSharedPreferences("orvim_widgets",Context.MODE_PRIVATE).getString("language",null)
    if(language in listOf("en","ru")){
      val configuration=android.content.res.Configuration(base.resources.configuration)
      configuration.setLocale(Locale.forLanguageTag(language!!))
      super.attachBaseContext(base.createConfigurationContext(configuration))
    }else super.attachBaseContext(base)
  }
  private companion object{var shown:java.lang.ref.WeakReference<OrvimWidgetCaptureActivity>?=null}
  private lateinit var content:LinearLayout
  private lateinit var error:TextView
  private lateinit var save:Button
  private var closed=false
  private var selectedDate=LocalDate.now()
  private var selectedTime=""
  private var mode="thought"
  private var en=false
  private var food:OrvimWidgetFoodEditor?=null
  private var body:EditText?=null
  /** Null while nothing is typed. */
  private fun typed():JSONObject? = food?.draft()?.let{JSONObject(it)} ?: body?.text?.toString()?.takeIf{it.isNotBlank()}?.let{
    JSONObject().put("text",it).put("date",selectedDate.toString()).put("time",selectedTime)
  }
  private fun t(ru:String,english:String)=if(en)english else ru
  private fun selectWidgetDate(widgetId:Int,date:LocalDate){
    val app=applicationContext
    Thread{
      try{OrvimWidgets.selectDate(app,widgetId,date)}
      catch(cause:Exception){runOnUiThread{Toast.makeText(this,t("Не удалось обновить виджет. Повторите.","Couldn't refresh widget. Try again."),Toast.LENGTH_LONG).show()}}
      finally{runOnUiThread{finish()}}
    }.start()
  }
  private fun dp(value:Int)=(value*resources.displayMetrics.density).toInt()
  private val widgetTheme by lazy { OrvimWidgetTheme.load(this) }
  private fun widgetColor(id:Int)=widgetTheme.resourceColor(id)
  private fun ink()=widgetTheme.ink
  private fun label(text:String,size:Float=14f)=TextView(this).apply{this.text=text;textSize=size;setTextColor(ink());setPadding(0,dp(8),0,dp(8))}
  private val controls by lazy { OrvimCaptureControls(this,widgetTheme) }
  private fun button(text:String)=controls.button(text)
  private fun field(hint:String,numeric:Boolean=false)=controls.field(hint,numeric).apply{
    filters=arrayOf(InputFilter.LengthFilter(if(numeric)8 else 10000));maxLines=if(numeric)1 else 5
  }
  override fun onCreate(state:Bundle?){
    super.onCreate(state)
    val action=OrvimWidgets.takeAction(this,intent)
    if(action==null || action.optString("action") !in listOf("task","thought","food","item","date")){finish();return}
    mode=action.optString("action")
    en=OrvimWidgetLanguage.english(this)
    val widgetId=intent.getIntExtra("widgetId",0)
    selectedDate=OrvimWidgets.selectedDate(this,widgetId)
    // Each tap opens a window of its own: a second tap must not leave a stale copy under the new one.
    if(mode=="date" || (mode=="item" && !intent.hasExtra("widgetSelectDate") && !intent.hasExtra("widgetRowAction"))) {
      shown?.get()?.takeIf{!it.closed}?.finish()
      shown=java.lang.ref.WeakReference(this)
    }
    if(mode=="date") {
      OrvimPickers.date(this,selectedDate){selectWidgetDate(widgetId,it)}.apply{setOnCancelListener{finish()};show()}
      return
    }
    if(mode=="item" && intent.hasExtra("widgetSelectDate")) {
      val date=runCatching{LocalDate.parse(intent.getStringExtra("widgetSelectDate"))}.getOrNull()
      if(date!=null)selectWidgetDate(widgetId,date) else finish()
      return
    }
    if(mode=="item" && intent.hasExtra("widgetRowAction")) {
      val command=runCatching{val raw=intent.getStringExtra("widgetRowAction") ?: "";require(raw.length<=1000);JSONObject(raw)}.getOrNull()
      if(command?.optString("action")=="complete" && command.optString("kind") in listOf("task","event")) {
        // Nothing to see here: the next tick goes to the launcher through this window.
        window.addFlags(WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE)
        window.attributes=window.attributes.apply{alpha=0f}
        // Only this call is remembered: a zero written into the attributes gives way to the dim of the theme.
        window.setDimAmount(0f)
        val app=applicationContext
        Thread{try{OrvimWidgets.enqueue(app,listOf(command)){runOnUiThread{finish()}}}catch(cause:Exception){runOnUiThread{Toast.makeText(app,t("Не сохранено. Повторите.","Not saved. Try again."),Toast.LENGTH_LONG).show();finish()}}}.start()
      }else finish()
      return
    }
    en=OrvimWidgetLanguage.english(this)
    content=LinearLayout(this).apply{orientation=LinearLayout.VERTICAL;setPadding(dp(20),dp(12),dp(20),dp(20))}
    val scroll=ScrollView(this).apply{isFillViewport=false;addView(content)}
    setContentView(scroll)
    window.setBackgroundDrawable(GradientDrawable().apply{setColor(widgetTheme.surface);cornerRadius=dp(24).toFloat()})
    window.setLayout(minOf(resources.displayMetrics.widthPixels-dp(32),dp(440)),WindowManager.LayoutParams.WRAP_CONTENT)
    window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
    val head=LinearLayout(this).apply{gravity=Gravity.CENTER_VERTICAL}
    head.addView(ImageView(this).apply{setImageResource(R.mipmap.ic_launcher_round)},LinearLayout.LayoutParams(dp(28),dp(28)))
    head.addView(label(when(mode){"task"->t("Новая задача","New task");"food"->t("Записать еду","Log food");else->t("Записать мысль","Write a thought")},18f),LinearLayout.LayoutParams(0,-2,1f).apply{marginStart=dp(10)})
    head.addView(button("×").apply{contentDescription=t("Закрыть","Close");setOnClickListener{finish()}},LinearLayout.LayoutParams(dp(44),dp(44)))
    content.addView(head,LinearLayout.LayoutParams(-1,-2).apply{bottomMargin=dp(12)})
    if(mode=="item"){
      window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE or WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN)
      val title=head.getChildAt(1) as TextView
      fun edit(raw:String?){
        title.text=t("Изменить задачу","Edit task")
        content.removeViews(1,content.childCount-1)
        OrvimWidgetScheduleEditor(this,content,en,raw)
      }
      if(intent.hasExtra("widgetMore"))OrvimWidgetOverlaps(this,content,title,en,intent.getStringExtra("widgetMore"),::edit)
      else edit(intent.getStringExtra("widgetEditItem"))
      return
    }
    if(mode=="food"){
      food=OrvimWidgetFoodEditor(this,content,en).apply{restore(state?.getString("food") ?: OrvimWidgets.draft(this@OrvimWidgetCaptureActivity,mode)?.toString())}
      window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE or WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN)
      return
    }
    val text=field(when(mode){"food"->t("Что вы съели?","What did you eat?");"task"->t("Что нужно сделать?","What needs doing?");else->t("Текст мысли","Your thought")})
    text.minLines=if(mode=="thought")3 else 2
    // By this id Android gives the draft back if it had to stop Orvim behind other apps.
    text.id=android.R.id.edit
    val draft=OrvimWidgets.draft(this,mode)
    draft?.let{text.setText(it.optString("text"));text.setSelection(text.length())}
    body=text
    content.addView(text)
    if(mode=="task"){
      val controls=LinearLayout(this)
      // The day and the time come back together with the text.
      // A day that has passed since then gives way to the day of the widget.
      (state?.getString("taskDate") ?: draft?.optString("date")?.takeIf{it>=LocalDate.now().toString()})?.let{selectedDate=LocalDate.parse(it)}
      selectedTime=state?.getString("taskTime") ?: draft?.optString("time") ?: ""
      val date=button(OrvimWidgetLanguage.date(this,selectedDate));fun timeLabel()=OrvimWidgetSchedule.minute(selectedTime)?.let{OrvimTimeText.clock(this,it)} ?: t("Без времени","No time")
      val time=button(timeLabel())
      date.setOnClickListener{OrvimPickers.date(this,selectedDate){selectedDate=it;date.text=OrvimWidgetLanguage.date(this,it)}.show()}
      time.setOnClickListener{OrvimPickers.time(this,LocalDateTime.now().hour,0){h,m->selectedTime=String.format(Locale.US,"%02d:%02d",h,m);time.text=timeLabel()}.show()}
      controls.addView(date,LinearLayout.LayoutParams(0,-2,1f));controls.addView(time,LinearLayout.LayoutParams(0,-2,1f).apply{marginStart=dp(8)})
      content.addView(controls,LinearLayout.LayoutParams(-1,-2).apply{topMargin=dp(8)})
    }
    error=label("",12f);error.setTextColor(widgetColor(R.color.widget_muted));content.addView(error)
    save=button(t("+ Добавить","+ Add"))
    save.setOnClickListener{
      val body=text.text.toString().trim()
      if(body.isEmpty()){text.error=t("Введите текст","Enter text");return@setOnClickListener}
      val at=System.currentTimeMillis()
      val row=JSONObject().put("action",mode).put("text",body).put("date",(if(mode=="task")selectedDate else LocalDate.now()).toString()).put("at",at)
      if(mode=="task")row.put("time",selectedTime)
      val rows=listOf(row)
      save.isEnabled=false
      Thread{
        try{OrvimWidgets.enqueue(applicationContext,rows){OrvimWidgets.keepDraft(applicationContext,mode,null);runOnUiThread{if(!closed){Toast.makeText(this,t("Сохранено","Saved"),Toast.LENGTH_SHORT).show();finish()}}}}
        catch(cause:Exception){runOnUiThread{if(!closed){save.isEnabled=true;error.text=cause.message?.let{OrvimWidgetLanguage.message(this,it)} ?: t("Не сохранено. Повторите.","Not saved. Try again.")}}}
      }.start()
    }
    controls.style(save,accent=true);content.addView(save,LinearLayout.LayoutParams(-1,-2))
    text.requestFocus()
    window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE or WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE)
  }
  /** Android may stop Orvim behind other apps; what was typed has to be here again after that. */
  override fun onSaveInstanceState(state:Bundle){
    super.onSaveInstanceState(state)
    if(mode=="task"){state.putString("taskDate",selectedDate.toString());state.putString("taskTime",selectedTime)}
    food?.draft()?.let{state.putString("food",it)}
  }
  override fun onPause(){
    if(!isFinishing && (food!=null || body!=null))OrvimWidgets.keepDraft(this,mode,typed())
    super.onPause()
  }
  /** Closed by the person or saved. When Android itself drops the window, this is not called. */
  override fun finish(){
    if(food!=null || body!=null)OrvimWidgets.keepDraft(this,mode,null)
    super.finish()
  }
  override fun onDestroy(){closed=true;super.onDestroy()}
}

// Android keeps windows of one class in one stack: a draft left with the Home gesture would come up instead
// of another window, or end up under an empty copy of itself. A class for each draft keeps them apart.
class OrvimWidgetTaskActivity:OrvimWidgetCaptureActivity()
class OrvimWidgetThoughtActivity:OrvimWidgetCaptureActivity()
class OrvimWidgetFoodActivity:OrvimWidgetCaptureActivity()
