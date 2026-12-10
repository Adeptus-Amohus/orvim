package local.lifeos.client

import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import android.widget.RemoteViewsService
import org.json.JSONObject
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.util.Locale

class OrvimWidgetListService : RemoteViewsService() {
  override fun onGetViewFactory(intent: Intent): RemoteViewsFactory =
    Factory(applicationContext, intent.getStringExtra("section") ?: "hours", intent.getIntExtra("widgetId", 0))

  internal class Factory(val context: Context, val section: String, val widgetId: Int = 0) : RemoteViewsFactory {
    private var data = JSONObject()
    private var selected = LocalDate.now()
    private var items = emptyList<JSONObject>()
    private var blocks = emptyList<OrvimWidgetSchedule.Block>()
    private var theme = OrvimWidgetTheme.load(context)
    private var checked: android.graphics.Bitmap? = null
    private var unchecked: android.graphics.Bitmap? = null
    private fun dp(value: Int) = (value * context.resources.displayMetrics.density).toInt()
    override fun onCreate() {}
    override fun onDestroy() {}
    override fun onDataSetChanged() {
      data = OrvimWidgets.read(context)
      selected = OrvimWidgets.selectedDate(context, widgetId)
      // Timed items are already on the timeline above; the list keeps only work without a time.
      items = OrvimWidgets.rows(OrvimWidgets.day(data, selected.toString())).filter { section != "tasks" || it.optString("start").isBlank() }.sortedBy { it.optBoolean("done") }
      blocks = OrvimWidgetSchedule.blocks(selected,data)
      if(section=="hours")OrvimWidgets.applyPendingScroll(context,widgetId,blocks)
      theme = OrvimWidgetTheme.load(context)
      checked = OrvimWidgets.checkIcon(context, true)
      unchecked = OrvimWidgets.checkIcon(context, false)
    }
    override fun getCount() = if (section == "hours") blocks.size else items.size
    override fun getViewTypeCount() = if(section=="hours")2 else 1
    override fun getItemId(position: Int) = if(section=="hours")blocks.getOrNull(position)?.let{it.date.toEpochDay()*2000+it.start} ?: -1L else position.toLong()
    override fun hasStableIds() = section=="hours"
    override fun getLoadingView(): RemoteViews? = null
    private fun reference(item: JSONObject) = JSONObject().put("id", item.optLong("id")).put("kind", item.optString("kind")).also {
      if (item.has("operation")) it.put("targetOperation", item.optString("operation"))
    }
    private fun completion(item: JSONObject, date: LocalDate) = reference(item).put("action", "complete")
      .put("done", !item.optBoolean("done")).put("date", date.toString())
    private fun minute(value: String): Int? = OrvimWidgetSchedule.minute(value)
    private fun completionLabel(item:JSONObject):String = (if(OrvimWidgetLanguage.english(context)) {
      if(item.optBoolean("done"))"Undo completion: " else "Complete: "
    }else if(item.optBoolean("done"))"Вернуть: " else "Выполнить: ") + item.optString("title")
    private fun label(item:JSONObject,withTime:Boolean=false,oneLine:Boolean=false):CharSequence {
      val title=item.optString("title")
      val start=minute(item.optString("start")) ?: 0
      val end=OrvimWidgetSchedule.end(item,start)
      val result=android.text.SpannableString(title+(if(withTime)(if(oneLine)" · " else "\n")+item.optString("start")+"–"+String.format(Locale.US,"%02d:%02d",end/60,end%60)else ""))
      if(item.optBoolean("done"))result.setSpan(android.text.style.StrikethroughSpan(),0,title.length,android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
      return result
    }
    override fun getViewAt(position: Int): RemoteViews {
      if (section == "tasks") {
        val row = RemoteViews(context.packageName, R.layout.widget_task_row)
        val item = items.getOrNull(position) ?: JSONObject()
        row.setTextViewText(R.id.widget_task_text, label(item))
        row.setTextColor(R.id.widget_task_text, theme.ink)
        row.setImageViewBitmap(R.id.widget_task_check, if (item.optBoolean("done")) checked else unchecked)
        row.setContentDescription(R.id.widget_task_check, completionLabel(item))
        row.setOnClickFillInIntent(R.id.widget_task_check, Intent().putExtra("widgetRowAction", completion(item, selected).toString()))
        return row
      }
      val range = blocks.getOrNull(position) ?: return RemoteViews(context.packageName,R.layout.widget_schedule_hour)
      val date = range.date
      if(range.start<0)return RemoteViews(context.packageName,R.layout.widget_schedule_day).apply{
        setTextViewText(R.id.widget_schedule_date,date.format(java.time.format.DateTimeFormatter.ofPattern("d MMM, EEEE",if(OrvimWidgetLanguage.english(context))Locale.ENGLISH else Locale.forLanguageTag("ru"))))
        setTextColor(R.id.widget_schedule_date,theme.muted)
        setOnClickFillInIntent(R.id.widget_schedule_date,Intent().putExtra("widgetSelectDate",date.toString()))
      }
      val row = RemoteViews(context.packageName, R.layout.widget_schedule_hour)
      row.removeAllViews(R.id.widget_schedule_ticks)
      row.removeAllViews(R.id.widget_schedule_cards)
      row.removeAllViews(R.id.widget_schedule_now)
      row.setViewVisibility(R.id.widget_schedule_date, View.GONE)
      row.setTextViewText(R.id.widget_schedule_date, date.format(java.time.format.DateTimeFormatter.ofPattern("d MMMM, EEEE", if (OrvimWidgetLanguage.english(context)) Locale.ENGLISH else Locale.forLanguageTag("ru"))))
      row.setTextColor(R.id.widget_schedule_date, theme.muted)
      row.setOnClickFillInIntent(R.id.widget_schedule_date, Intent().putExtra("widgetSelectDate", date.toString()))
      for (at in range.start until range.end step 60) {
        val tick = RemoteViews(context.packageName,R.layout.widget_schedule_tick)
        tick.setTextViewText(R.id.widget_hour_label,String.format(Locale.US,"%02d:00",at/60))
        tick.setTextColor(R.id.widget_hour_label,theme.muted)
        tick.setInt(R.id.widget_hour_line,"setBackgroundColor",theme.line)
        row.addView(R.id.widget_schedule_ticks,tick)
      }
      val scheduled = OrvimWidgets.rows(OrvimWidgets.day(data, date.toString())).filter { minute(it.optString("start")) != null }
        .sortedWith(compareBy<JSONObject>{minute(it.optString("start"))}.thenBy{it.optLong("id")})
      val options = AppWidgetManager.getInstance(context).getAppWidgetOptions(widgetId)
      val width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 300).coerceAtLeast(220) - 28
      val visible = scheduled.filter { item ->
        val start = minute(item.optString("start"))!!
        val end = OrvimWidgetSchedule.displayEnd(item,start)
        start < range.end && end > range.start
      }
      // Assign columns to the whole overlap group, so a continued card never
      // changes column or width at an hour boundary.
      val occupied=mutableListOf<Int>();var group=0;var groupEnd=-1
      val laneCounts=mutableMapOf<Int,Int>()
      val positioned=scheduled.map{item->
        val start=minute(item.optString("start"))!!
        if(start>=groupEnd){occupied.clear();group++;groupEnd=start}
        var lane=occupied.indexOfFirst{it<=start}
        if(lane<0){lane=occupied.size;occupied.add(0)}
        occupied[lane]=OrvimWidgetSchedule.displayEnd(item,start)
        groupEnd=maxOf(groupEnd,occupied[lane]);laneCounts[group]=occupied.size
        Triple(lane,group,item)
      }.filter{it.third in visible}
      for ((lane, groupId, item) in positioned) {
        val start = minute(item.optString("start"))!!
        val end = OrvimWidgetSchedule.displayEnd(item,start)
        val top = (start - range.start).coerceAtLeast(0)
        val height = (end.coerceAtMost(range.end) - range.start.coerceAtLeast(start)).coerceAtLeast(1)
        // A long record may span the current-hour scroll anchor. Render its title and
        // completion control exactly once, on the segment containing that anchor.
        val nowHour=LocalDateTime.now().hour*60
        val anchor=if(date==LocalDate.now() && start<nowHour && end>=nowHour+OrvimWidgetSchedule.HEAD_MINUTES)nowHour else start
        val primary=anchor in range.start until range.end
        val slot = RemoteViews(context.packageName, R.layout.widget_schedule_position)
        val lanes = (laneCounts[groupId] ?: 1).coerceAtLeast(1)
        slot.setViewPadding(R.id.widget_schedule_position, dp(43+(width-43)*lane/lanes+(if(lane>0)2 else 0)), dp(top), dp((width-43)*(lanes-lane-1)/lanes+(if(lane<lanes-1)2 else 0)), 0)
        val block = RemoteViews(context.packageName, R.layout.widget_schedule_card)
        block.setInt(R.id.widget_schedule_card, "setMinimumHeight", dp(height))
        if (Build.VERSION.SDK_INT >= 31) block.setViewLayoutHeight(R.id.widget_schedule_card, height.toFloat(), TypedValue.COMPLEX_UNIT_DIP)
        val palette = when (item.optString("tone")) {
          "pine" -> if (theme.dark) "#68c596" to "#23372c" else "#177b51" to "#e8f3ec"
          "winter" -> if (theme.dark) "#82d5f2" to "#223846" else "#1684b6" to "#e9f5fb"
          "scarlet" -> if (theme.dark) "#ff7779" to "#3c2425" else "#dc393d" to "#fdeceb"
          else -> if (theme.dark) "#ffca4d" to "#3b3321" else "#946000" to "#fff4d5"
        }
        val accent=if(item.optString("tone")=="custom")theme.accentText else Color.parseColor(palette.first)
        val soft=if(item.optString("tone")=="custom")theme.soft else Color.parseColor(palette.second)
        block.setImageViewResource(R.id.widget_schedule_background,when{start<range.start && end>range.end->R.drawable.widget_schedule_middle;start<range.start->R.drawable.widget_schedule_end;end>range.end->R.drawable.widget_schedule_start;else->R.drawable.widget_schedule_background})
        block.setImageViewResource(R.id.widget_schedule_stripe,when{start<range.start && end>range.end->R.drawable.widget_schedule_stripe_middle;start<range.start->R.drawable.widget_schedule_stripe_end;end>range.end->R.drawable.widget_schedule_stripe_start;else->R.drawable.widget_schedule_stripe})
        block.setInt(R.id.widget_schedule_background,"setColorFilter",soft)
        block.setInt(R.id.widget_schedule_stripe,"setColorFilter",accent)
        block.setInt(R.id.widget_schedule_stripe,"setImageLevel",(4f/((width-43f)/lanes).coerceAtLeast(44f)*10000).toInt().coerceIn(1,10000))
        block.setTextColor(R.id.widget_hour_event, theme.ink)
        val lineHeight=TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP,12f,context.resources.displayMetrics)/context.resources.displayMetrics.density*1.25f
        val maxLines=if(lanes>1)1 else ((height.coerceAtLeast(44)-16)/lineHeight).toInt().coerceIn(1,6)
        block.setInt(R.id.widget_hour_event,"setMaxLines",maxLines)
        // One line fits: put the time after the title instead of cutting it off.
        block.setTextViewText(R.id.widget_hour_event, if(primary)label(item,lanes==1,maxLines==1)else "")
        block.setContentDescription(R.id.widget_hour_event, item.optString("title")+" · "+item.optString("start")+"–"+item.optString("end"))
        block.setViewVisibility(R.id.widget_task_check,if(primary)View.VISIBLE else View.GONE)
        block.setImageViewBitmap(R.id.widget_task_check, if(item.optBoolean("done"))checked else unchecked)
        block.setContentDescription(R.id.widget_task_check,completionLabel(item))
        block.setOnClickFillInIntent(R.id.widget_task_check, Intent().putExtra("widgetRowAction",completion(item,date).toString()))
        val edit = Intent().putExtra("widgetEditItem",reference(item).toString())
        block.setOnClickFillInIntent(R.id.widget_hour_event,edit)
        slot.addView(R.id.widget_schedule_slot,block)
        row.addView(R.id.widget_schedule_cards,slot)
      }
      val now = LocalDateTime.now()
      if (date == now.toLocalDate() && now.hour*60+now.minute in range.start until range.end) {
        val slot = RemoteViews(context.packageName,R.layout.widget_schedule_position)
        slot.setViewPadding(R.id.widget_schedule_position,dp(42),dp(now.hour*60+now.minute-range.start),0,0)
        val line = RemoteViews(context.packageName,R.layout.widget_schedule_now)
        line.setTextViewText(R.id.widget_now_time,now.toLocalTime().format(java.time.format.DateTimeFormatter.ofPattern("HH:mm")))
        line.setTextColor(R.id.widget_now_time,theme.accentText)
        line.setInt(R.id.widget_now_line,"setBackgroundColor",theme.accent)
        slot.addView(R.id.widget_schedule_slot,line);row.addView(R.id.widget_schedule_now,slot)
      }
      return row
    }
  }
}
