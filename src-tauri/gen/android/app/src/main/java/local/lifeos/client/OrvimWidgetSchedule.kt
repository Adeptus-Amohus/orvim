package local.lifeos.client

import org.json.JSONObject
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime

/** Break only at free hour boundaries, keeping ordinary appointments in one card. */
internal object OrvimWidgetSchedule {
  data class Block(val date:LocalDate,val start:Int,val end:Int)
  fun minute(value:String):Int?=runCatching{LocalTime.parse(value).toSecondOfDay()/60}.getOrNull()
  fun end(item:JSONObject,start:Int)=minute(item.optString("end"))?.takeIf{it>start}
    ?: (start+item.optInt("duration",30).coerceAtLeast(1)).coerceAtMost(1440)
  fun blocks(data:JSONObject,selected:LocalDate,now:LocalDateTime=LocalDateTime.now()):List<Block> {
    val result=mutableListOf<Block>()
    for(offset in -3L..3L){
      val date=selected.plusDays(offset)
      val intervals=OrvimWidgets.rows(OrvimWidgets.day(data,date.toString())).mapNotNull{item->minute(item.optString("start"))?.let{it to end(item,it)}}
      var start=0
      while(start<1440){
        var end=start+60
        while(end<1440 && !(date==now.toLocalDate() && end==now.hour*60) && intervals.any{it.first<end && it.second>end})end+=60
        result.add(Block(date,start,end));start=end
      }
    }
    return result
  }
}
