package local.lifeos.client

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

/**
 * Android keeps whole-day events in UTC, while a period is asked for from one local midnight to
 * another. So the day before or after the period comes with it and has to be left out here.
 */
internal object OrvimCalendarPeriod {
  fun includes(start:Long,end:Long,from:LocalDate,until:LocalDate):Boolean {
    fun day(at:Long)=Instant.ofEpochMilli(at).atZone(ZoneOffset.UTC).toLocalDate()
    // The end is the midnight after the last day.
    return day(start)<=until && day(maxOf(start,end-1))>=from
  }
}
