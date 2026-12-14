package local.lifeos.client

import java.time.LocalDate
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

  @Test fun brokenValueFollowsToday() {
    assertEquals(today,OrvimWidgetDate.shown("bad","2026-12-14",today))
  }
}
