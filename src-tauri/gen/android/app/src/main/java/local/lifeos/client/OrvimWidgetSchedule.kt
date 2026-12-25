package local.lifeos.client

import org.json.JSONObject
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime

/** Stable hour IDs let the launcher retain the current row when surrounding days load. */
internal object OrvimWidgetSchedule {
  data class Block(val date:LocalDate,val start:Int,val end:Int)
  fun minute(value:String):Int?=if(value=="24:00")1440 else runCatching{LocalTime.parse(value).toSecondOfDay()/60}.getOrNull()
  fun end(item:JSONObject,start:Int)=minute(item.optString("end"))?.takeIf{it>start}
    ?: (start+item.optInt("duration",30).coerceAtLeast(1)).coerceAtMost(1440)
  fun displayEnd(item:JSONObject,start:Int)=maxOf(end(item,start),start+44)
  /** The part of a card that is never split between two rows: its checkbox, name and time. */
  private const val HEAD_MINUTES=60
  /** Only the beginning of a long record stays whole: "work, 9 to 18" in one row would open at 9, not at the current hour. */
  fun head(start:Int,end:Int)=maxOf(start+44,minOf(end,start+HEAD_MINUTES))
  /** Where the name of a record is written: at its beginning, or in the current hour while it goes on. */
  fun nameAt(start:Int,end:Int,hour:Int?)=if(hour!=null && start<hour && end-hour>=20)hour else start
  /** Two columns with readable names fit in a widget, the rest waits behind a "+N" button. */
  const val COLUMNS=2
  /** A record and the minutes its card takes. */
  data class Span<T>(val item:T,val start:Int,val end:Int)
  /** Records whose cards share time, each with its column. */
  class Cluster<T>(val start:Int){
    var end=start;private set
    private val ends=mutableListOf<Int>()
    val cards=mutableListOf<Pair<Span<T>,Int>>()
    val shared get()=ends.size>1
    val crowded get()=ends.size>COLUMNS
    val hidden get()=cards.filter{it.second>=COLUMNS}.map{it.first}
    internal fun add(span:Span<T>){
      var column=ends.indexOfFirst{it<=span.start}
      if(column<0){column=ends.size;ends.add(0)}
      ends[column]=span.end
      end=maxOf(end,span.end)
      cards.add(span to column)
    }
  }
  /** The columns belong to the whole group, so a card keeps its place at an hour boundary. */
  fun <T> arrange(spans:List<Span<T>>):List<Cluster<T>> {
    val result=mutableListOf<Cluster<T>>()
    for(span in spans.sortedBy{it.start}){
      if(result.isEmpty() || span.start>=result.last().end)result.add(Cluster(span.start))
      result.last().add(span)
    }
    return result
  }
  fun clusters(items:List<JSONObject>)=arrange(items.sortedBy{it.optLong("id")}.mapNotNull{item->
    minute(item.optString("start"))?.let{Span(item,it,displayEnd(item,it))}
  })
  fun blocks(selected:LocalDate,data:JSONObject=JSONObject()):List<Block> {
    val result=mutableListOf<Block>()
    for(offset in -3L..3L){
      val date=selected.plusDays(offset)
      result.add(Block(date,-1,0))
      // Keep each card's head (checkbox, title and time) inside one row: an
      // hour boundary just after the start would clip it to a few dp.
      val short=OrvimWidgets.rows(OrvimWidgets.day(data,date.toString())).mapNotNull { item ->
        minute(item.optString("start"))?.let { start -> start to head(start,end(item,start)) }
      }
      val boundaries=(0..1440 step 60).filter { at -> at==0 || at==1440 || short.none { at>it.first && at<it.second } }.toMutableList()
      if(short.any{it.second>1440})boundaries[boundaries.lastIndex]=1500
      boundaries.zipWithNext().forEach{(start,end)->result.add(Block(date,start,end))}
    }
    return result
  }
  /** Rows to scroll to: [first] belongs at the top, [beyond] is low enough to push it out of view. */
  data class Target(val first:Int,val beyond:Int)
  /**
   * Today opens on the current hour, another day at 09:00 or at its first record
   * if that is earlier. [height] is the tallest possible list in dp; a minute takes one dp.
   */
  fun target(blocks:List<Block>,selected:LocalDate,now:LocalDateTime,earliest:Int?,height:Int):Target {
    val at=if(selected==now.toLocalDate())now.hour*60 else minOf(9*60,(earliest ?: 1440)/60*60)
    val row=blocks.indexOfFirst{it.date==selected && at in it.start until it.end}.coerceAtLeast(0)
    // The first hour of a day opens together with the date above it.
    val first=if(row>0 && blocks[row-1].start<0)row-1 else row
    var filled=0
    var beyond=first
    for(index in first until blocks.size){
      beyond=index
      filled+=blocks[index].let{if(it.start<0)DAY_HEADING else it.end-it.start}
      if(filled>height)break
    }
    return Target(first,beyond)
  }
  /** Up to this many rows the list simply runs, more of them are folded away. */
  private const val NEAR_ROWS=3
  /** One step of a list on its way: the row to run to, the rows without height meanwhile, and whether to look again. */
  data class Move(val row:Int,val fold:IntRange,val again:Boolean)
  /**
   * A launcher list can only be scrolled smoothly: coming from above it stops with the row
   * at the bottom edge, from below with the row at the top one. So a list standing at [at]
   * first runs past the opening row and then returns to it, whatever its real height is.
   * A rebuilt list starts three days above. With those rows folded away the opening one is
   * in view at once and only a few rows remain to run. They stay folded until the list has
   * left them behind: one still hanging on the upper edge would open there later.
   */
  fun move(at:Int,target:Target,folded:Boolean,last:Boolean):Move=
    if(last || at>target.first)Move(target.first,IntRange.EMPTY,false)
    else Move(target.beyond,if(folded || target.first-at>NEAR_ROWS)0 until target.first else IntRange.EMPTY,true)
  /**
   * Launchers are not exact about the size: a Motorola one reports 576 dp for a widget of
   * 752 dp. The result is meant to be too large rather than too small.
   */
  fun tallest(reported:Int,screen:Int)=maxOf(reported,minOf(reported*3/2,screen))
  /** Height of the hours list that widget_day.xml or widget_day_compact.xml leaves in a widget. */
  fun listHeight(widget:Int,compact:Boolean,tasks:Boolean)=when{
    compact -> if(tasks)(widget-160)*10/11 else widget-142
    else -> if(tasks)(widget-216)*5/6 else widget-198
  }
  private const val DAY_HEADING=44
}
