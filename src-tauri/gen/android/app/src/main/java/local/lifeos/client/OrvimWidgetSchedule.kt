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
  fun blocks(selected:LocalDate):List<Block> {
    val result=mutableListOf<Block>()
    for(offset in -3L..3L){
      val date=selected.plusDays(offset)
      result.add(Block(date,-1,0))
      for(start in 0 until 1440 step 60)result.add(Block(date,start,start+60))
    }
    return result
  }
}
