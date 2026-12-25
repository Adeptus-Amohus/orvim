package local.lifeos.client

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.*
import android.os.Bundle
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.text.TextUtils
import android.util.Base64
import android.view.View
import android.widget.RemoteViews
import android.net.Uri
import org.json.JSONArray
import org.json.JSONObject
import java.security.KeyStore
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import kotlin.math.*

/** Minimal, encrypted launcher projection. No credentials, conversation or full DB. */
object OrvimWidgets {
  private const val STORE="orvim_widgets"
  private const val EXTRA="orvimWidgetAction"
  private const val TOKEN="orvimWidgetToken"
  private val providers=listOf(OrvimDayWidget::class.java,OrvimFoodWidget::class.java,OrvimThoughtWidget::class.java)
  private fun preferences(context:Context)=context.getSharedPreferences(STORE,Context.MODE_PRIVATE)
  @Synchronized private fun key():SecretKey {
    val store=KeyStore.getInstance("AndroidKeyStore").apply{load(null)}
    val alias="orvim-widget-cache"
    if(!store.containsAlias(alias))KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore").apply {
      init(KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());generateKey()
    }
    return store.getKey(alias,null) as SecretKey
  }
  fun save(context:Context, data:JSONObject) {
    synchronized(this) {
    val bytes=data.toString().toByteArray(Charsets.UTF_8)
    require(bytes.size<=2_000_000 && data.optInt("version")==1){"Некорректные данные виджета"}
    val cipher=Cipher.getInstance("AES/GCM/NoPadding").apply{init(Cipher.ENCRYPT_MODE,key())}
    val encoded=Base64.encodeToString(cipher.iv,Base64.NO_WRAP)+":"+Base64.encodeToString(cipher.doFinal(bytes),Base64.NO_WRAP)
    val english=data.optString("language")=="en"
    check(preferences(context).edit().putString("projection",encoded)
      .putBoolean("twelveHour",data.optBoolean("twelveHour",english)).putBoolean("sundayFirst",data.optBoolean("sundayFirst",english))
      .putString("language",data.optString("language","ru"))
      .putString("appearance",data.optString("appearance","system")).putString("palette",data.optString("palette","sun"))
      .putString("customColor",data.optString("customColor","#8c6ad8")).commit())
    }
    refresh(context)
  }
  /** The records as the app gave them last, without the journal. */
  internal fun stored(context:Context):JSONObject = try {
    val encoded=preferences(context).getString("projection",null)
    if(encoded==null) JSONObject() else {
      val parts=encoded.split(":")
      val cipher=Cipher.getInstance("AES/GCM/NoPadding").apply{init(Cipher.DECRYPT_MODE,key(),GCMParameterSpec(128,Base64.decode(parts[0],Base64.NO_WRAP)))}
      JSONObject(String(cipher.doFinal(Base64.decode(parts[1],Base64.NO_WRAP)),Charsets.UTF_8))
    }
  } catch(_:Exception) {JSONObject()}
  @Synchronized private fun writeJournal(context:Context,rows:JSONArray) {
    val raw=rows.toString().toByteArray(Charsets.UTF_8)
    require(rows.length()<=500 && raw.size<=1_000_000){"Слишком много записей: откройте Orvim для переноса в базу."}
    val cipher=Cipher.getInstance("AES/GCM/NoPadding").apply{init(Cipher.ENCRYPT_MODE,key())}
    val value=Base64.encodeToString(cipher.iv,Base64.NO_WRAP)+":"+Base64.encodeToString(cipher.doFinal(raw),Base64.NO_WRAP)
    check(preferences(context).edit().putString("journal",value).commit()){"Не удалось сохранить запись"}
  }
  @Synchronized fun pending(context:Context):JSONArray {
    val value=preferences(context).getString("journal",null) ?: return JSONArray()
    val parts=value.split(":")
    val cipher=Cipher.getInstance("AES/GCM/NoPadding").apply{init(Cipher.DECRYPT_MODE,key(),GCMParameterSpec(128,Base64.decode(parts[0],Base64.NO_WRAP)))}
    return JSONArray(String(cipher.doFinal(Base64.decode(parts[1],Base64.NO_WRAP)),Charsets.UTF_8))
  }
  /** [saved] runs as soon as the records are safe: a window closes then, the widget and the reminders follow. */
  fun enqueue(context:Context,rows:List<JSONObject>,saved:()->Unit={}) {
    synchronized(this) {
    val journal=pending(context)
    for(row in rows){row.put("key",UUID.randomUUID().toString());if(!row.has("at"))row.put("at",System.currentTimeMillis());journal.put(row)}
    writeJournal(context,journal)
    }
    saved()
    try{refresh(context)}catch(_:Exception){}
    // Never under the lock above: the reminders take it under their own. Thoughts and meals have no reminders.
    if(rows.any{it.optString("action") in listOf("task","edit","complete")})try{LifeAlarms.refresh(context)}catch(_:Exception){}
  }
  fun ack(context:Context,keys:JSONArray) {
    synchronized(this) {
    val selected=(0 until keys.length()).map{keys.optString(it)}.toSet()
    val old=pending(context);val remaining=JSONArray()
    for(i in 0 until old.length()){val row=old.getJSONObject(i);if(row.optString("key") !in selected)remaining.put(row)}
    writeJournal(context,remaining)
    }
    try{LifeAlarms.refresh(context)}catch(_:Exception){}
    refresh(context)
  }
  /** What was typed in a window and not added yet; null forgets it. Android drops hidden windows whenever it likes. */
  fun keepDraft(context:Context,mode:String,draft:JSONObject?) {
    try{
      val value=draft?.let{
        val cipher=Cipher.getInstance("AES/GCM/NoPadding").apply{init(Cipher.ENCRYPT_MODE,key())}
        Base64.encodeToString(cipher.iv,Base64.NO_WRAP)+":"+Base64.encodeToString(cipher.doFinal(it.toString().toByteArray(Charsets.UTF_8)),Base64.NO_WRAP)
      }
      preferences(context).edit().putString("draft-$mode",value).apply()
    }catch(_:Exception){}
  }
  fun draft(context:Context,mode:String):JSONObject? = try {
    preferences(context).getString("draft-$mode",null)?.split(":")?.let{parts->
      val cipher=Cipher.getInstance("AES/GCM/NoPadding").apply{init(Cipher.DECRYPT_MODE,key(),GCMParameterSpec(128,Base64.decode(parts[0],Base64.NO_WRAP)))}
      JSONObject(String(cipher.doFinal(Base64.decode(parts[1],Base64.NO_WRAP)),Charsets.UTF_8))
    }
  } catch(_:Exception) {null}
  fun clear(context:Context) {
    synchronized(this) {
    check(preferences(context).edit().remove("projection").remove("journal")
      .remove("draft-task").remove("draft-thought").remove("draft-food").commit())
    }
    try{refresh(context)}catch(_:Exception){}
  }
  fun read(context:Context):JSONObject {
    val data=stored(context)
    val days=data.optJSONArray("days") ?: JSONArray().also{data.put("days",it)}
    val applied=data.optJSONArray("appliedOperations") ?: JSONArray()
    val receipts=(0 until applied.length()).map{applied.optString(it)}.toSet()
    val journal=try{pending(context)}catch(_:Exception){JSONArray()}
    for(i in 0 until journal.length()){
      val op=journal.getJSONObject(i)
      if(op.optString("key") in receipts)continue
      val date=op.optString("date",LocalDate.now().toString())
      val entry=day(data,date) ?: JSONObject().put("date",date).put("items",JSONArray()).put("total",0).put("calories",0).put("foodTarget",0).also{days.put(it)}
      val items=entry.getJSONArray("items")
      when(op.optString("action")){
        "edit" -> for(d in 0 until days.length()){
          val source=days.getJSONObject(d);val sourceItems=source.optJSONArray("items") ?: continue
          for(j in sourceItems.length()-1 downTo 0){val item=sourceItems.getJSONObject(j)
            if((op.has("targetOperation") && item.optString("operation")==op.optString("targetOperation")) || (!op.has("targetOperation") && item.optLong("id")==op.optLong("id") && item.optString("kind")==op.optString("kind"))){
              item.put("title",op.getString("text"))
              // Edited without a time, a task has none and a record with one keeps it.
              OrvimWidgetSchedule.minute(op.optString("time"))?.let{start->
                val end=(start+op.getInt("duration")).coerceAtMost(1440)
                item.put("start",op.getString("time")).put("duration",op.getInt("duration")).put("end",String.format(Locale.US,"%02d:%02d",end/60,end%60))
              }
              if(source!==entry){sourceItems.remove(j);items.put(item);source.put("total",maxOf(0,source.optInt("total")-1));entry.put("total",entry.optInt("total")+1)}
            }
          }
        }
        "task" -> {items.put(JSONObject().put("id",-1L-i).put("operation",op.getString("key")).put("kind","task").put("title",op.optString("text")).put("start",op.optString("time")).put("done",false));entry.put("total",entry.optInt("total")+1)}
        "food" -> {
          entry.put("calories",entry.optDouble("calories")+op.optDouble("calories"))
          val old=data.optJSONArray("recentMeals") ?: JSONArray()
          val recent=JSONArray()
          val meal=JSONObject(op.toString()).put("name",op.optString("text"))
          recent.put(meal)
          for(j in 0 until old.length())if(recent.length()<50 && !old.getJSONObject(j).optString("name").equals(meal.optString("name"),true))recent.put(old.getJSONObject(j))
          data.put("recentMeals",recent)
        }
        "complete" -> for(j in 0 until items.length()){val item=items.getJSONObject(j);if((op.has("targetOperation") && item.optString("operation")==op.optString("targetOperation")) || (!op.has("targetOperation") && item.optLong("id")==op.optLong("id") && item.optString("kind")==op.optString("kind")))item.put("done",op.optBoolean("done"))}
      }
    }
    return data
  }
  @Synchronized private fun token(context:Context):String {
    val prefs=preferences(context)
    return prefs.getString("intent-token",null) ?: UUID.randomUUID().toString().also{check(prefs.edit().putString("intent-token",it).commit())}
  }
  fun takeAction(context:Context,intent:Intent?):JSONObject? {
    if(intent==null)return null
    val raw=intent.getStringExtra(EXTRA) ?: return null
    val supplied=intent.getStringExtra(TOKEN)
    intent.removeExtra(EXTRA);intent.removeExtra(TOKEN)
    if(supplied!=token(context) || raw.length>1000)return null
    return try {JSONObject(raw).takeIf{it.optString("action") in listOf("home","task","thought","food","item","date","complete","rows")}}catch(_:Exception){null}
  }
  private fun background(action:String)=action in listOf("home","complete","rows")
  private fun target(action:String):Class<*> = when {
    background(action)->OrvimWidgetActionReceiver::class.java
    action=="task"->OrvimWidgetTaskActivity::class.java
    action=="thought"->OrvimWidgetThoughtActivity::class.java
    action=="food"->OrvimWidgetFoodActivity::class.java
    else->OrvimWidgetCaptureActivity::class.java
  }
  /** What a tap on a widget sends: a broadcast where nothing has to be shown, otherwise a window. */
  fun intent(context:Context,widgetId:Int,action:String,item:JSONObject?=null):Intent {
    val payload=JSONObject().put("action",action)
    if(item!=null)payload.put("id",item.optLong("id")).put("kind",item.optString("kind")).put("done",!item.optBoolean("done"))
    if(item?.has("operation")==true)payload.put("targetOperation",item.optString("operation"))
    val identity="$widgetId/$action/${item?.optString("kind") ?: ""}/${item?.optLong("id") ?: 0}"
    // Instead of a second window Android brings back the one left with the Home gesture. That is right for a
    // draft, but a record, its checkbox and the date always need a new window, apart from the draft.
    val own=action in listOf("item","date")
    val intent=Intent(context,target(action)).setAction("local.lifeos.client.WIDGET/$identity")
      .addFlags(if(own)Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NEW_DOCUMENT or Intent.FLAG_ACTIVITY_MULTIPLE_TASK else Intent.FLAG_ACTIVITY_NEW_TASK)
      .putExtra("widgetId",widgetId)
      .putExtra(EXTRA,payload.toString()).putExtra(TOKEN,token(context))
    // The address keeps these windows apart from drafts. It also makes a new PendingIntent: the old one would keep its flags.
    if(own)intent.data=Uri.parse("orvim-widget://window/$identity")
    return intent
  }
  fun launch(context:Context,widgetId:Int,action:String,item:JSONObject?=null):PendingIntent {
    val intent=intent(context,widgetId,action,item);val code=intent.action!!.substringAfter('/').hashCode()
    val flags=PendingIntent.FLAG_UPDATE_CURRENT or (if(action in listOf("rows","item")) PendingIntent.FLAG_MUTABLE else PendingIntent.FLAG_IMMUTABLE)
    return if(background(action))PendingIntent.getBroadcast(context,code,intent,flags)else PendingIntent.getActivity(context,code,intent,flags)
  }
  fun refresh(context:Context) {
    val app=context.applicationContext
    OrvimWidgetClock.register(app)
    val manager=AppWidgetManager.getInstance(app)
    for(provider in providers)for(id in manager.getAppWidgetIds(ComponentName(app,provider)))render(app,manager,id,provider)
    reloadLists(app,manager,manager.getAppWidgetIds(ComponentName(app,OrvimDayWidget::class.java)))
  }
  /** The rows live in the launcher's list: a new RemoteViews alone leaves them as they were. */
  fun reloadLists(context:Context,manager:AppWidgetManager,dayIds:IntArray) {
    manager.notifyAppWidgetViewDataChanged(dayIds,R.id.widget_timeline_list)
    manager.notifyAppWidgetViewDataChanged(dayIds,R.id.widget_task_list)
    // Android 17 puts the new rows into the widget it had before and shows that last, with the old heading.
    if(android.os.Build.VERSION.SDK_INT>=37)for(id in dayIds)render(context,manager,id,OrvimDayWidget::class.java)
  }
  fun day(data:JSONObject,date:String):JSONObject? {
    val days=data.optJSONArray("days") ?: return null
    for(i in 0 until days.length()){val row=days.optJSONObject(i);if(row?.optString("date")==date)return row}
    return null
  }
  fun rows(day:JSONObject?):List<JSONObject> {
    val items=day?.optJSONArray("items") ?: JSONArray()
    return (0 until items.length()).mapNotNull{items.optJSONObject(it)}
  }
  private fun colors(context:Context)=OrvimWidgetTheme.load(context)
  private fun dayLayout(context:Context,id:Int)=if(AppWidgetManager.getInstance(context).getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT,400)<340)R.layout.widget_day_compact else R.layout.widget_day
  /** Current height in dp: launchers report the portrait one as the maximum. */
  private fun height(context:Context,id:Int,fallback:Int):Int {
    val landscape=context.resources.configuration.orientation==Configuration.ORIENTATION_LANDSCAPE
    val option=if(landscape)AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT else AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT
    return AppWidgetManager.getInstance(context).getAppWidgetOptions(id).getInt(option,0).takeIf{it>0} ?: fallback
  }
  private fun scrollTarget(context:Context,id:Int,selected:LocalDate,items:List<JSONObject>,blocks:List<OrvimWidgetSchedule.Block>):OrvimWidgetSchedule.Target {
    val starts=items.map{OrvimWidgetSchedule.minute(it.optString("start"))}
    val widget=OrvimWidgetSchedule.tallest(height(context,id,400),context.resources.configuration.screenHeightDp)
    val list=OrvimWidgetSchedule.listHeight(widget,dayLayout(context,id)==R.layout.widget_day_compact,starts.any{it==null})
    return OrvimWidgetSchedule.target(blocks,selected,LocalDateTime.now(),starts.filterNotNull().minOrNull(),list)
  }
  fun render(context:Context,manager:AppWidgetManager,id:Int,provider:Class<out AppWidgetProvider>) {
    if(provider==OrvimThoughtWidget::class.java){
      val english=preferences(context).getString("language",Locale.getDefault().language)=="en"
      val thought=RemoteViews(context.packageName,R.layout.widget_thought)
      thought.setTextViewText(R.id.widget_title,if(english)"Write a thought" else "Записать мысль")
      val theme=colors(context)
      theme.background(thought,R.id.widget_thought_pill,"thought")
      thought.setTextColor(R.id.widget_title,theme.ink)
      thought.setOnClickPendingIntent(R.id.widget_thought_pill,launch(context,id,"thought"))
      manager.updateAppWidget(id,thought)
      return
    }
    val data=read(context)
    val en=data.optString("language").let{if(it.isEmpty())Locale.getDefault().language=="en" else it=="en"}
    fun t(ru:String,english:String)=if(en)english else ru
    val today=LocalDate.now()
    val selected=selectedDate(context,id)
    val current=day(data,selected.toString())
    val c=colors(context)
    // One launcher row is 56 dp on some phones and over 100 dp on others.
    val layout=when(provider){OrvimFoodWidget::class.java->if(height(context,id,0)>=96)R.layout.widget_food_tall else R.layout.widget_food;OrvimThoughtWidget::class.java->R.layout.widget_thought;else->dayLayout(context,id)}
    val views=RemoteViews(context.packageName,layout)
    c.background(views,R.id.widget_root,"surface")
    views.setTextColor(R.id.widget_title,c.ink)
    if(provider==OrvimThoughtWidget::class.java){
      views.setTextViewText(R.id.widget_title,t("Записать мысль","Write a thought"))
      views.setOnClickPendingIntent(R.id.widget_thought_pill,launch(context,id,"thought"))
    }else if(provider==OrvimFoodWidget::class.java){
      views.setTextColor(R.id.widget_calories,c.ink)
      views.setTextColor(R.id.widget_calorie_goal,c.muted)
      views.setImageViewBitmap(R.id.widget_add_food,plus(c.accentText))
      views.setContentDescription(R.id.widget_calorie_bar,t("Прогресс калорий","Calorie progress"))
      val personalDate=LocalDateTime.now().minusMinutes(data.optLong("dayStartMinutes")).toLocalDate()
      val nutrition=day(data,personalDate.toString())
      val calories=nutrition?.optInt("calories") ?: 0
      val goal=nutrition?.optInt("foodTarget") ?: 0
      views.setTextViewText(R.id.widget_title,t("Питание","Nutrition"))
      fun number(value:Int)=String.format(if(en)Locale.US else Locale.forLanguageTag("ru"),"%,d",value)
      views.setTextViewText(R.id.widget_calories,if(nutrition==null)"—" else amount(number(calories),t("ккал","kcal"),c.muted))
      // The line is one row beside the button: the short form always fits, the goal
      // is added when the launcher gives the widget enough width.
      val wide=manager.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH,0)>=220
      val rest=number(abs(goal-calories))
      val short=if(calories>goal)t("+$rest сверх цели","+$rest over goal")else t("осталось $rest","$rest left")
      val full=if(calories>goal)t("+$rest сверх ${number(goal)}","+$rest over ${number(goal)}")else t("осталось $rest из ${number(goal)}","$rest left of ${number(goal)}")
      views.setTextViewText(R.id.widget_calorie_goal,if(nutrition==null)t("Откройте Orvim","Open Orvim")else if(goal>0)(if(wide)full else short)else t("за сегодня","today"))
      views.setContentDescription(R.id.widget_calorie_goal,if(nutrition!=null&&goal>0)full else null)
      views.setViewVisibility(R.id.widget_calorie_bar,if(goal>0)View.VISIBLE else View.GONE)
      views.setImageViewBitmap(R.id.widget_calorie_bar,bar(c,if(goal>0)calories.toFloat()/goal else 0f))
      c.background(views,R.id.widget_add_food,"soft")
      views.setContentDescription(R.id.widget_add_food,t("Записать еду","Log food"))
      views.setOnClickPendingIntent(R.id.widget_root,launch(context,id,"food"))
      views.setOnClickPendingIntent(R.id.widget_add_food,launch(context,id,"food"))
    }else{

      for(viewId in listOf(R.id.widget_date,R.id.widget_empty))views.setTextColor(viewId,c.muted)
      views.setTextColor(R.id.widget_tasks_title,c.ink)
      for(viewId in listOf(R.id.widget_now,R.id.widget_add_task,R.id.widget_add_thought)){
        c.background(views,viewId,"soft");views.setTextColor(viewId,c.accentText)
      }
      val items=rows(current)
      val locale=if(en)Locale.ENGLISH else Locale.forLanguageTag("ru")
      views.setTextViewText(R.id.widget_title,t("Расписание","Schedule"))
      views.setContentDescription(R.id.widget_timeline_list,t("Расписание по часам","Hourly schedule"))
      val date=selected.format(DateTimeFormatter.ofPattern("d MMM",locale))
      views.setTextViewText(R.id.widget_date,"$date ▾")
      views.setContentDescription(R.id.widget_date,t("Выбрать дату: $date","Choose a date: $date"))
      views.setOnClickPendingIntent(R.id.widget_date,launch(context,id,"date"))
      views.setTextViewText(R.id.widget_now,t("Сейчас","Now"))
      for(viewId in listOf(R.id.widget_now,R.id.widget_now_touch))views.setOnClickPendingIntent(viewId,launch(context,id,"home"))
      for((viewId,section) in listOf(R.id.widget_timeline_list to "hours",R.id.widget_task_list to "tasks")){
        val service=Intent(context,OrvimWidgetListService::class.java).putExtra("widgetId",id).putExtra("section",section).setData(Uri.parse("orvim-widget://list/$id/$section"))
        views.setRemoteAdapter(viewId,service)
      }
      // A broadcast ticks a task without any window. Phones of Xiaomi and vivo do not let an app open
      // a window after a broadcast, so there the list opens it itself, as the schedule does.
      val strict=android.os.Build.MANUFACTURER.lowercase(Locale.ROOT) in listOf("xiaomi","vivo")
      views.setPendingIntentTemplate(R.id.widget_task_list,launch(context,id,if(strict)"item" else "rows"))
      views.setPendingIntentTemplate(R.id.widget_timeline_list,launch(context,id,"item"))
      // The schedule follows the clock: every hour it opens on the current row again,
      // and a resized widget shows other rows. A launcher keeps the number of the row in view,
      // so records that add or remove rows above the current one would leave another hour there.
      val row=scrollTarget(context,id,selected,items,OrvimWidgetSchedule.blocks(selected,data)).first
      val place=listOf(selected,if(selected==today)LocalDateTime.now().hour else "",height(context,id,400),row).joinToString("|")
      // After an app update, a reboot or a change of the layout the launcher rebuilds the list from its first row.
      // So it does when the text size, the screen density, the dark theme or the language of the phone changes.
      val build=runCatching{context.packageManager.getPackageInfo(context.packageName,0).lastUpdateTime}.getOrDefault(0L)
      val boot=runCatching{android.provider.Settings.Global.getInt(context.contentResolver,android.provider.Settings.Global.BOOT_COUNT,0)}.getOrDefault(0)
      val phone=android.content.res.Resources.getSystem().configuration
      val look=listOf(phone.fontScale,phone.densityDpi,phone.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK,phone.locales.toLanguageTags()).joinToString("/")
      val host="$build|$boot|${layout==R.layout.widget_day_compact}|$look"
      val rebuilt=preferences(context).getString("scroll-host-$id",null)!=host
      if(rebuilt || preferences(context).getString("scroll-place-$id",null)!=place){
        // The list moves when the launcher reloads the rows. A hidden launcher does that only
        // when it is shown again, so a schedule that moved on meanwhile is put right at that moment.
        preferences(context).edit().putString("scroll-place-$id",place).putString("scroll-host-$id",host)
          .putInt("scroll-tries-$id",SCROLL_TRIES).putBoolean("scroll-rebuilt-$id",rebuilt).remove("scroll-wait-$id").apply()
      }
      val tasks=items.filter{it.optString("start").isBlank()}.sortedBy{it.optBoolean("done")}
      // What is left to do, so that a tick changes the number.
      val left=tasks.count{!it.optBoolean("done")}
      views.setTextViewText(R.id.widget_tasks_title,t("Задачи без времени","Tasks without time")+when{tasks.isEmpty()->"";left==0->t(" · готово"," · done");else->" · $left"})
      views.setViewVisibility(R.id.widget_task_list,if(tasks.isEmpty())View.GONE else View.VISIBLE)
      views.setViewVisibility(R.id.widget_empty,if(tasks.isEmpty())View.VISIBLE else View.GONE)
      views.setTextViewText(R.id.widget_empty,t("Задач без времени нет","No tasks without a time"))
      views.setTextViewText(R.id.widget_add_task,t("+ Задача","+ Task"));views.setTextViewText(R.id.widget_add_thought,t("+ Мысль","+ Thought"))
      views.setOnClickPendingIntent(R.id.widget_add_task,launch(context,id,"task"));views.setOnClickPendingIntent(R.id.widget_add_thought,launch(context,id,"thought"))
    }
    manager.updateAppWidget(id,views)
  }
  /** "340 ккал": the unit is small and muted, so the number stays the first thing seen. */
  private fun amount(number:String,unit:String,muted:Int):CharSequence=android.text.SpannableString("$number $unit").apply{
    setSpan(android.text.style.RelativeSizeSpan(0.45f),number.length,length,android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
    setSpan(android.text.style.ForegroundColorSpan(muted),number.length,length,android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
  }
  private fun plus(color:Int):Bitmap {
    val bitmap=Bitmap.createBitmap(96,96,Bitmap.Config.ARGB_8888)
    val paint=Paint(Paint.ANTI_ALIAS_FLAG).apply{this.color=color;strokeWidth=8f;strokeCap=Paint.Cap.ROUND}
    Canvas(bitmap).apply{drawLine(48f,20f,48f,76f,paint);drawLine(20f,48f,76f,48f,paint)}
    return bitmap
  }
  private fun bar(c:OrvimWidgetTheme,value:Float):Bitmap {
    val b=Bitmap.createBitmap(300,12,Bitmap.Config.ARGB_8888);val canvas=Canvas(b);val paint=Paint(Paint.ANTI_ALIAS_FLAG)
    paint.color=c.line;canvas.drawRoundRect(0f,0f,300f,12f,6f,6f,paint)
    // Over the goal the bar turns red, so 12 000 of 2 000 kcal is not shown as "done".
    paint.color=if(value>1.05f)(if(c.dark)Color.parseColor("#ff7779") else Color.parseColor("#dc393d")) else c.accent
    canvas.drawRoundRect(0f,0f,300f*value.coerceIn(0f,1f),12f,6f,6f,paint);return b
  }
  /** Done is a cross in the schedule and a tick in the task list, as in the app itself. */
  private fun check(c:OrvimWidgetTheme,done:Boolean,tick:Boolean):Bitmap {
    val b=Bitmap.createBitmap(48,48,Bitmap.Config.ARGB_8888);val canvas=Canvas(b);val p=Paint(Paint.ANTI_ALIAS_FLAG)
    p.color=if(done)c.accentText else c.muted;p.style=Paint.Style.STROKE;p.strokeWidth=2.8f;canvas.drawRoundRect(5f,5f,43f,43f,9f,9f,p)
    if(done){
      p.strokeWidth=3.6f;p.strokeCap=Paint.Cap.ROUND;p.strokeJoin=Paint.Join.ROUND
      if(tick)canvas.drawPath(Path().apply{moveTo(15f,25f);lineTo(21.5f,31f);lineTo(33f,18f)},p)
      else{canvas.drawLine(16f,16f,32f,32f,p);canvas.drawLine(32f,16f,16f,32f,p)}
    }
    return b
  }
  fun checkIcon(context:Context,done:Boolean,tick:Boolean=false)=check(colors(context),done,tick)
  fun selectedDate(context:Context,id:Int):LocalDate {
    val prefs=preferences(context)
    return OrvimWidgetDate.shown(prefs.getString("selected-date-$id",null),prefs.getString("selected-on-$id",null),LocalDate.now())
  }
  fun selectDate(context:Context,id:Int,date:LocalDate) {
    preferences(context).edit().putString("selected-date-$id",date.toString()).putString("selected-on-$id",LocalDate.now().toString()).remove("scroll-place-$id").apply()
    refresh(context)
  }
  // "Now" follows today from then on instead of pinning the current date.
  fun resetScroll(context:Context,id:Int){
    preferences(context).edit().remove("selected-date-$id").remove("selected-on-$id").remove("scroll-place-$id").apply()
    refresh(context)
  }
  /** How often a list on its way is looked at before it is left where it stands. */
  private const val SCROLL_TRIES=6
  private val scrollRuns=mutableMapOf<Int,Int>()
  /** Commands for the hours list of one widget. A newer set replaces what is left of the older one. */
  private fun later(id:Int,vararg steps:Pair<Long,()->Unit>){
    val run=synchronized(scrollRuns){((scrollRuns[id] ?: 0)+1).also{scrollRuns[id]=it}}
    val handler=android.os.Handler(android.os.Looper.getMainLooper())
    for((after,step) in steps)handler.postDelayed({
      try{if(synchronized(scrollRuns){scrollRuns[id]}==run)step()}
      catch(cause:Exception){android.util.Log.w("OrvimWidgets","Scroll failed",cause)}
    },after)
  }
  private fun scrollTo(context:Context,id:Int,row:Int){
    val views=RemoteViews(context.packageName,dayLayout(context,id))
    views.setScrollPosition(R.id.widget_timeline_list,row)
    AppWidgetManager.getInstance(context).partiallyUpdateAppWidget(id,views)
  }
  /** A launcher that was started again builds its list anew, from the first row, and nothing else tells about it. */
  internal fun launcherStarted(context:Context,id:Int,process:Int){
    val prefs=preferences(context)
    if(prefs.getInt("scroll-launcher-$id",0)==process)return
    prefs.edit().putInt("scroll-launcher-$id",process).putInt("scroll-tries-$id",SCROLL_TRIES).putBoolean("scroll-rebuilt-$id",true).apply()
  }
  /**
   * One step of a list that has to move, see [OrvimWidgetSchedule.move]. Where it stands is
   * known only from the first row the launcher asks for, [at], so after every step the
   * launcher has to ask again. Returns the step with the rows to fold until then, null when
   * the list is not on its way.
   */
  internal fun follow(context:Context,id:Int,at:Int,folded:Boolean,selected:LocalDate,items:List<JSONObject>,blocks:List<OrvimWidgetSchedule.Block>):OrvimWidgetSchedule.Move? {
    val prefs=preferences(context)
    val left=prefs.getInt("scroll-tries-$id",0)
    if(left<=0)return null
    val move=OrvimWidgetSchedule.move(at,scrollTarget(context,id,selected,items,blocks),folded,left==1)
    prefs.edit().putInt("scroll-tries-$id",if(move.again)left-1 else 0).apply()
    // Folded rows have to be there first, or the list runs through them as if they were not.
    // The list service tells when the last of them is asked for, the long wait is only for safety.
    go(context,id,move,if(move.fold.isEmpty())150L else 1500L)
    return move
  }
  internal fun go(context:Context,id:Int,move:OrvimWidgetSchedule.Move,start:Long){
    val run=start to {scrollTo(context,id,move.row)}
    if(move.again)later(id,run,start+450L to {AppWidgetManager.getInstance(context).notifyAppWidgetViewDataChanged(id,R.id.widget_timeline_list)})
    else later(id,run)
  }
  /**
   * New Android versions hand the launcher all rows at once, and nothing tells where its list
   * stands. There only time helps: a rebuilt list runs about one row per frame, on a slow
   * phone or while the home screen is being edited half as fast.
   */
  internal fun followBlindly(context:Context,id:Int,selected:LocalDate,items:List<JSONObject>,blocks:List<OrvimWidgetSchedule.Block>){
    val prefs=preferences(context)
    if(prefs.getInt("scroll-tries-$id",0)<=0)return
    prefs.edit().putInt("scroll-tries-$id",0).apply()
    val target=scrollTarget(context,id,selected,items,blocks)
    val down={scrollTo(context,id,target.beyond)}
    val back={scrollTo(context,id,target.first)}
    if(prefs.getBoolean("scroll-rebuilt-$id",false))later(id,150L to down,1450L to down,2750L to down,3750L to back)
    else later(id,150L to down,650L to back)
  }
}

open class OrvimWidgetProvider:AppWidgetProvider(){
  override fun onUpdate(context:Context,manager:AppWidgetManager,ids:IntArray){for(id in ids)OrvimWidgets.render(context,manager,id,javaClass)}
  override fun onAppWidgetOptionsChanged(context:Context,manager:AppWidgetManager,id:Int,options:Bundle){OrvimWidgets.render(context,manager,id,javaClass)}
  override fun onReceive(context:Context,intent:Intent){
    OrvimWidgetClock.register(context)
    val pending=goAsync()
    val app=context.applicationContext
    val provider=javaClass
    Thread{try{
      val manager=AppWidgetManager.getInstance(app)
      val placed=manager.getAppWidgetIds(ComponentName(app,provider))
      if(provider!=OrvimThoughtWidget::class.java)runCatching{OrvimWidgetClock.nextHour(app,provider,placed.isNotEmpty())}
      val ids=intent.getIntArrayExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS) ?: placed
      for(id in ids)OrvimWidgets.render(app,manager,id,provider)
      if(provider==OrvimDayWidget::class.java)OrvimWidgets.reloadLists(app,manager,ids)
    }catch(error:Exception){android.util.Log.e("OrvimWidget","Widget update failed",error)}finally{pending.finish()}}.start()
  }
}
class OrvimDayWidget:OrvimWidgetProvider()
class OrvimFoodWidget:OrvimWidgetProvider()
class OrvimThoughtWidget:OrvimWidgetProvider()
