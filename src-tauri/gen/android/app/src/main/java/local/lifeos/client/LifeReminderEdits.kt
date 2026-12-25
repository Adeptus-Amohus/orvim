package local.lifeos.client

import java.time.LocalDateTime

/** Reminders planned by the app together with the widget edits it has not taken yet. */
internal object LifeReminderEdits {
  /** A record as a reminder needs it. Only events remind, so a task of the app has no [start] here. */
  data class Row(val title:String,val date:String,val start:String,val done:Boolean=false)
  /** A row of the widget journal. [target] is the key of the row that added a task the app has no id for yet. */
  data class Edit(val key:String,val action:String,val kind:String="",val id:Long=0,val target:String="",val title:String="",val date:String="",val time:String="",val done:Boolean=false)
  private const val NEW="widget-"
  /**
   * [planned] has no records that were done or over, those come from [known], by kind and id. Edits
   * the app has [applied] are in both already. A task moved in a widget becomes an event of the app
   * and keeps its id, so its reminder is called the same before and after that.
   */
  fun merge(planned:Map<String,Row>,known:Map<String,Row>,edits:List<Edit>,applied:Set<String>):Map<String,Row> {
    val rows=LinkedHashMap(planned)
    for(edit in edits){
      if(edit.key in applied)continue
      val id=when{edit.action=="task"->NEW+edit.key;edit.target.isNotEmpty()->NEW+edit.target;else->"event-"+edit.id}
      val old=rows[id] ?: known[edit.kind+"-"+edit.id] ?: known["event-"+edit.id]
      rows[id]=when(edit.action){
        // The app cuts the title to the same length.
        "task"->Row(edit.title.trim().take(180),edit.date,edit.time)
        // Edited without a time, a task has none and an event keeps its own.
        "edit"->(old ?: continue).let{it.copy(title=edit.title,date=edit.date,start=edit.time.ifEmpty{it.start})}
        "complete"->(old ?: continue).copy(done=edit.done)
        else->continue
      }
    }
    // The app plans a new task under its own id a moment before it tells that the edit is applied.
    val own=rows.filterKeys{!it.startsWith(NEW)}.values.toSet()
    // One time that cannot be read would stop all the other reminders.
    return rows.filter{(id,row)->!row.done && !(id.startsWith(NEW) && row in own) && runCatching{LocalDateTime.parse(row.date+"T"+row.start)}.isSuccess}
  }
}
