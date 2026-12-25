package local.lifeos.client

import java.time.LocalDate
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Test

class OrvimWidgetDateTest {
  private val today=LocalDate.of(2026,12,14)

  @Test fun followsTodayWithoutPickedDate() {
    assertEquals(today,OrvimWidgetDate.shown(null,null,today))
  }

  @Test fun keepsDatePickedToday() {
    assertEquals(LocalDate.of(2026,12,20),OrvimWidgetDate.shown("2026-12-20","2026-12-14",today))
  }

  @Test fun returnsToTodayAfterMidnight() {
    assertEquals(today,OrvimWidgetDate.shown("2026-12-10","2026-12-10",today))
  }

  @Test fun oldBuildsWithoutPickDayFollowToday() {
    assertEquals(today,OrvimWidgetDate.shown("2026-12-10",null,today))
  }

  @Test fun theNextHourMayBeTheNextDay() {
    val zone=ZoneId.of("Asia/Almaty")
    assertEquals(today.atTime(16,0).atZone(zone),OrvimWidgetDate.nextHour(today.atTime(15,10,5).atZone(zone)))
    assertEquals("Exactly on the hour",today.atTime(16,0).atZone(zone),OrvimWidgetDate.nextHour(today.atTime(15,0).atZone(zone)))
    assertEquals(today.plusDays(1).atStartOfDay(zone),OrvimWidgetDate.nextHour(today.atTime(23,59,59).atZone(zone)))
  }

  @Test fun brokenValueFollowsToday() {
    assertEquals(today,OrvimWidgetDate.shown("bad","2026-12-14",today))
  }
}
