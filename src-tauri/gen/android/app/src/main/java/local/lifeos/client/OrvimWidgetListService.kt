package local.lifeos.client

import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Binder
import android.os.Build
import android.os.Process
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
    private val clusters = mutableMapOf<LocalDate,List<OrvimWidgetSchedule.Cluster<JSONObject>>>()
    private var theme = OrvimWidgetTheme.load(context)
    private var checked: android.graphics.Bitmap? = null
    private var unchecked: android.graphics.Bitmap? = null
    /** Rows asked for since the launcher looked at the list anew, and the step of a list that is on its way. */
    private var asked = 0
    private var move: OrvimWidgetSchedule.Move? = null
    private val launchers = mutableSetOf<Int>()
    private fun byLauncher() = Binder.getCallingUid().let { it != Process.myUid() && it != Process.SYSTEM_UID }
    private fun dp(value: Int) = (value * context.resources.displayMetrics.density).toInt()
    override fun onCreate() {}
    override fun onDestroy() {}
    override fun onDataSetChanged() {
      data = OrvimWidgets.read(context)
      selected = OrvimWidgets.selectedDate(context, widgetId)
      // Timed items are already on the timeline above; the list keeps only work without a time.
      items = OrvimWidgets.rows(OrvimWidgets.day(data, selected.toString())).filter { section != "tasks" || it.optString("start").isBlank() }.sortedBy { it.optBoolean("done") }
      blocks = OrvimWidgetSchedule.blocks(selected,data)
      clusters.clear()
      if(section=="hours" && !byLauncher())OrvimWidgets.followBlindly(context,widgetId,selected,items,blocks)
      theme = OrvimWidgetTheme.load(context)
      checked = OrvimWidgets.checkIcon(context, true, section == "tasks")
      unchecked = OrvimWidgets.checkIcon(context, false)
    }
    /** A launcher asks for the number of rows before any of them, whether it reloads the list or builds a new one. */
    override fun getCount():Int {
      if(section!="hours")return items.size
      asked=0
      if(byLauncher() && launchers.add(Binder.getCallingPid()))OrvimWidgets.launcherStarted(context,widgetId,Binder.getCallingPid())
      return blocks.size
    }
    override fun getViewTypeCount() = if(section=="hours")4 else 1
    override fun getItemId(position: Int) = if(section=="hours")blocks.getOrNull(position)?.let{it.date.toEpochDay()*2000+it.start} ?: -1L else position.toLong()
    override fun hasStableIds() = section=="hours"
    /** Without it the launcher writes "Loading" in every row that is not there yet, and asks for row 0 to measure it. */
    override fun getLoadingView(): RemoteViews? = if(section=="hours")RemoteViews(context.packageName,R.layout.widget_schedule_loading) else null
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
        row.setOnClickFillInIntent(R.id.widget_task_text, editIntent(item))
        return row
      }
      // The first row a launcher asks for is the first one in view.
      if(++asked==1 && byLauncher())move=OrvimWidgets.follow(context,widgetId,position,move?.fold?.isEmpty()==false,selected,items,blocks)
      move?.let{
        if(position in it.fold){
          if(position==it.fold.last)OrvimWidgets.go(context,widgetId,it,200L)
          return RemoteViews(context.packageName,R.layout.widget_schedule_folded)
        }
      }
      val range = blocks.getOrNull(position) ?: return RemoteViews(context.packageName,R.layout.widget_schedule_hour)
      val date = range.date
      if(range.start<0)return RemoteViews(context.packageName,R.layout.widget_schedule_day).apply{
        setTextViewText(R.id.widget_schedule_date,date.format(java.time.format.DateTimeFormatter.ofPattern("d MMM, EEEE",if(OrvimWidgetLanguage.english(context))Locale.ENGLISH else Locale.forLanguageTag("ru"))))
        setTextColor(R.id.widget_schedule_date,theme.muted)
        setOnClickFillInIntent(R.id.widget_schedule_date,Intent().putExtra("widgetSelectDate",date.toString()))
      }
      val now = LocalDateTime.now()
      val minuteNow = if(date==now.toLocalDate())now.hour*60+now.minute else null
      val groups = clusters.getOrPut(date){OrvimWidgetSchedule.clusters(OrvimWidgets.rows(OrvimWidgets.day(data,date.toString())))}
        .filter{it.start<range.end && it.end>range.start}
      val shown = groups.flatMap{it.cards}.map{it.first}.filter{it.start<range.end && it.end>range.start}
      // Before Android 12 a launcher ignores taps on nested layouts, and the cards are nested.
      val plain = Build.VERSION.SDK_INT<31 && shown.isNotEmpty()
      val row = RemoteViews(context.packageName, if(plain)R.layout.widget_schedule_hour_plain else R.layout.widget_schedule_hour)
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
        // At the largest font sizes "09:00" would no longer fit its column.
        tick.setTextViewTextSize(R.id.widget_hour_label,TypedValue.COMPLEX_UNIT_PX,minOf(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP,11f,context.resources.displayMetrics),dp(16).toFloat()))
        tick.setInt(R.id.widget_hour_line,"setBackgroundColor",theme.line)
        row.addView(R.id.widget_schedule_ticks,tick)
      }
      if(plain)touches(row,shown,range,minuteNow)
      for (cluster in groups) {
        val columns = if(cluster.shared)RemoteViews(context.packageName,R.layout.widget_schedule_columns) else null
        for((span,column) in cluster.cards){
          if(column>=OrvimWidgetSchedule.COLUMNS || span.start>=range.end || span.end<=range.start)continue
          val slot = RemoteViews(context.packageName, R.layout.widget_schedule_position)
          slot.setViewPadding(R.id.widget_schedule_position,if(columns==null)dp(43) else 0,dp((span.start-range.start).coerceAtLeast(0)),0,0)
          slot.addView(R.id.widget_schedule_slot,card(span,column,cluster,range,minuteNow))
          if(columns==null)row.addView(R.id.widget_schedule_cards,slot)
          else columns.addView(if(column==0)R.id.widget_column_first else R.id.widget_column_second,slot)
        }
        if(columns!=null){
          if(cluster.crowded){
            // An empty column keeps the width of the cards in the other hours of the group.
            columns.setViewVisibility(R.id.widget_column_more,View.VISIBLE)
            more(cluster,range)?.let{columns.addView(R.id.widget_column_more,it)}
          }
          row.addView(R.id.widget_schedule_cards,columns)
        }
      }
      if (minuteNow!=null && minuteNow in range.start until range.end) {
        val slot = RemoteViews(context.packageName,R.layout.widget_schedule_position)
        val at = minuteNow-range.start
        val length = range.end-range.start
        val above = timeAbove(at,length)
        slot.setViewPadding(R.id.widget_schedule_position,dp(42),dp(if(above)minOf(at-18,length-20) else at),0,0)
        val line = RemoteViews(context.packageName,if(above)R.layout.widget_schedule_now_above else R.layout.widget_schedule_now)
        line.setTextViewText(R.id.widget_now_time,now.toLocalTime().format(java.time.format.DateTimeFormatter.ofPattern("HH:mm")))
        line.setTextColor(R.id.widget_now_time,theme.accentText)
        line.setInt(R.id.widget_now_line,"setBackgroundColor",theme.accent)
        slot.addView(R.id.widget_schedule_slot,line);row.addView(R.id.widget_schedule_now,slot)
      }
      return row
    }
    /** Late in the hour the time goes above its line: below, it would stretch the row. */
    private fun timeAbove(at:Int,length:Int)=at+20>length
    /** The name and checkbox of a long record are drawn in one of its rows. */
    private fun primary(span:OrvimWidgetSchedule.Span<JSONObject>,range:OrvimWidgetSchedule.Block,now:Int?)=
      OrvimWidgetSchedule.nameAt(span.start,span.end,now?.let{it/60*60}) in range.start until range.end
    private fun editIntent(item:JSONObject)=Intent().putExtra("widgetEditItem",reference(item).toString())
    /** Taps for the launchers that ignore them inside the cards: one record as usual, several open their list. */
    private fun touches(row:RemoteViews,shown:List<OrvimWidgetSchedule.Span<JSONObject>>,range:OrvimWidgetSchedule.Block,now:Int?){
      val only=shown.singleOrNull()
      row.setOnClickFillInIntent(R.id.widget_schedule_cards,if(only==null)listIntent(range.date,range.start,range.end)else editIntent(only.item))
      val tick=only!=null && primary(only,range,now)
      row.setViewVisibility(R.id.widget_touch_check,if(tick)View.VISIBLE else View.GONE)
      if(only==null || !tick)return
      val from=maxOf(only.start,range.start)
      row.setViewPadding(R.id.widget_touch,dp(43),dp(from-range.start),0,0)
      row.setInt(R.id.widget_touch_check,"setMinimumHeight",dp(minOf(only.end,range.end)-from))
      row.setContentDescription(R.id.widget_touch_check,completionLabel(only.item))
      row.setOnClickFillInIntent(R.id.widget_touch_check,Intent().putExtra("widgetRowAction",completion(only.item,range.date).toString()))
    }
    private fun card(span:OrvimWidgetSchedule.Span<JSONObject>,column:Int,cluster:OrvimWidgetSchedule.Cluster<JSONObject>,range:OrvimWidgetSchedule.Block,now:Int?):RemoteViews {
      val (item,start,end) = span
      val from = maxOf(start,range.start)
      val height = (minOf(end,range.end)-from).coerceAtLeast(1)
      val options = AppWidgetManager.getInstance(context).getAppWidgetOptions(widgetId)
      val whole = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 300).coerceAtLeast(220)-71f
      val width = if(cluster.crowded)(whole-50)/2 else if(cluster.shared)whole/2 else whole
      val narrow = cluster.shared && width<130
      val block = RemoteViews(context.packageName,if(narrow)R.layout.widget_schedule_card_narrow else R.layout.widget_schedule_card)
      block.setInt(R.id.widget_schedule_card, "setMinimumHeight", dp(height))
      if (Build.VERSION.SDK_INT >= 31) block.setViewLayoutHeight(R.id.widget_schedule_card, height.toFloat(), TypedValue.COMPLEX_UNIT_DIP)
      val (accent,soft)=theme.tone(item.optString("tone"))
      block.setImageViewResource(R.id.widget_schedule_background,when{start<range.start && end>range.end->R.drawable.widget_schedule_middle;start<range.start->R.drawable.widget_schedule_end;end>range.end->R.drawable.widget_schedule_start;else->R.drawable.widget_schedule_background})
      block.setImageViewResource(R.id.widget_schedule_stripe,when{start<range.start && end>range.end->R.drawable.widget_schedule_stripe_middle;start<range.start->R.drawable.widget_schedule_stripe_end;end>range.end->R.drawable.widget_schedule_stripe_start;else->R.drawable.widget_schedule_stripe})
      block.setInt(R.id.widget_schedule_background,"setColorFilter",soft)
      block.setInt(R.id.widget_schedule_stripe,"setColorFilter",accent)
      block.setInt(R.id.widget_schedule_stripe,"setImageLevel",(4f/width*10000).toInt().coerceIn(1,10000))
      block.setTextColor(R.id.widget_hour_event, theme.ink)
      val primary = primary(span,range,now)
      // The line of the current time never crosses the name: that stands in the larger part.
      val line = now?.minus(from)?.takeIf{it in 0 until height}
      // The time is written at the right end of the line, above or below it. A card of the
      // whole width leaves a place beside it, a narrow one leaves the whole strip.
      val above = line!=null && timeAbove(now-range.start,range.end-range.start)
      val strip = if(cluster.shared && !cluster.crowded && column==1)18 else 0
      val over = if(line==null)0 else line-(if(above)strip else 0)
      val under = if(line==null)height else height-line-2-(if(above)0 else strip)
      val upper = line!=null && over>=under
      val beside = line!=null && !cluster.shared && upper==above
      val top = if(upper)0 else dp(height-under)
      val bottom = if(upper)dp(height-over) else 0
      val lineHeight=TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP,if(narrow)11f else 12f,context.resources.displayMetrics)/context.resources.displayMetrics.density*1.25f
      val maxLines=((maxOf(over,under)-8)/lineHeight).toInt().coerceIn(1,6)
      block.setInt(R.id.widget_hour_event,"setMaxLines",maxLines)
      // One line fits: put the time after the title instead of cutting it off.
      block.setTextViewText(R.id.widget_hour_event, if(primary)label(item,!cluster.shared,maxLines==1)else "")
      block.setContentDescription(R.id.widget_hour_event, item.optString("title")+" · "+item.optString("start")+"–"+item.optString("end"))
      // Three and more at once leave no room for checkboxes: the list has them.
      val tick=primary && !cluster.crowded
      block.setViewPadding(R.id.widget_hour_event,if(tick)0 else dp(10),top,dp(if(beside)46 else if(!narrow)8 else if(tick)2 else 4),bottom)
      block.setViewVisibility(R.id.widget_task_check,if(tick)View.VISIBLE else View.GONE)
      if(tick){
        block.setViewPadding(R.id.widget_task_check,dp(if(narrow)7 else 8),top,dp(if(narrow)4 else 8),bottom)
        block.setImageViewBitmap(R.id.widget_task_check, if(item.optBoolean("done"))checked else unchecked)
        block.setContentDescription(R.id.widget_task_check,completionLabel(item))
        block.setOnClickFillInIntent(R.id.widget_task_check, Intent().putExtra("widgetRowAction",completion(item,range.date).toString()))
      }
      block.setOnClickFillInIntent(R.id.widget_hour_event,if(cluster.crowded)listIntent(range.date,cluster.start,cluster.end) else editIntent(item))
      return block
    }
    private fun listIntent(date:LocalDate,from:Int,to:Int)=
      Intent().putExtra("widgetMore",JSONObject().put("date",date.toString()).put("from",from).put("to",to).toString())
    /** "+N" beside two columns: it stands where the records without a place begin. */
    private fun more(cluster:OrvimWidgetSchedule.Cluster<JSONObject>,range:OrvimWidgetSchedule.Block):RemoteViews? {
      val hidden=cluster.hidden
      val start=hidden.minOf{it.start}
      if(start !in range.start until range.end)return null
      val button=RemoteViews(context.packageName,R.layout.widget_schedule_more)
      theme.background(button,R.id.widget_schedule_more,"soft")
      button.setInt(R.id.widget_schedule_more,"setMinimumHeight",dp((minOf(hidden.maxOf{it.end},range.end)-start).coerceAtLeast(44)))
      button.setTextViewText(R.id.widget_schedule_more,"+"+hidden.size)
      button.setTextColor(R.id.widget_schedule_more,theme.accentText)
      button.setContentDescription(R.id.widget_schedule_more,(if(OrvimWidgetLanguage.english(context))"More at this time: " else "Ещё в это время: ")+hidden.size)
      button.setOnClickFillInIntent(R.id.widget_schedule_more,listIntent(range.date,cluster.start,cluster.end))
      return RemoteViews(context.packageName,R.layout.widget_schedule_position).apply{
        setViewPadding(R.id.widget_schedule_position,0,dp(start-range.start),0,0)
        addView(R.id.widget_schedule_slot,button)
      }
    }
  }
}
