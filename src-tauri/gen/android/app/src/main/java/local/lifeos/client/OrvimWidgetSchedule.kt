package local.lifeos.client

import org.json.JSONObject
import java.time.LocalDate
import java.time.LocalTime

/** Stable hour IDs let the launcher retain the current row when surrounding days load. */
internal object OrvimWidgetSchedule {
  data class Block(val date:LocalDate,val start:Int,val end:Int)
  fun minute(value:String):Int?=if(value=="24:00")1440 else runCatching{LocalTime.parse(value).toSecondOfDay()/60}.getOrNull()
  fun end(item:JSONObject,start:Int)=minute(item.optString("end"))?.takeIf{it>start}
    ?: (start+item.optInt("duration",30).coerceAtLeast(1)).coerceAtMost(1440)
  fun displayEnd(item:JSONObject,start:Int)=maxOf(end(item,start),start+44)
  const val HEAD_MINUTES=60
  fun headEnd(item:JSONObject,start:Int)=maxOf(displayEnd(item,start),minOf(end(item,start),start+HEAD_MINUTES))
  fun blocks(selected:LocalDate,data:JSONObject=JSONObject()):List<Block> {
    val result=mutableListOf<Block>()
    for(offset in -3L..3L){
      val date=selected.plusDays(offset)
      result.add(Block(date,-1,0))
      // Keep each card's head (checkbox, title and time) inside one row: an
      // hour boundary just after the start would clip it to a few dp.
      val short=OrvimWidgets.rows(OrvimWidgets.day(data,date.toString())).mapNotNull { item ->
        minute(item.optString("start"))?.let { start -> start to headEnd(item,start) }
      }
      val boundaries=(0..1440 step 60).filter { at -> at==0 || at==1440 || short.none { at>it.first && at<it.second } }.toMutableList()
      if(short.any{it.second>1440})boundaries[boundaries.lastIndex]=1500
      boundaries.zipWithNext().forEach{(start,end)->result.add(Block(date,start,end))}
    }
    return result
  }
}
