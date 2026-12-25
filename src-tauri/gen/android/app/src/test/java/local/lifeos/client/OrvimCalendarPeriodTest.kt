package local.lifeos.client

import java.time.LocalDate
import java.time.ZoneOffset
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class OrvimCalendarPeriodTest {
  private val from=LocalDate.of(2026,12,25)
  private val until=LocalDate.of(2026,12,31)
  private fun included(first:LocalDate,days:Long=1):Boolean {
    fun midnight(day:LocalDate)=day.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()
    return OrvimCalendarPeriod.includes(midnight(first),midnight(first.plusDays(days)),from,until)
  }

  @Test fun daysBesideThePeriodStayOut() {
    assertFalse("East of UTC the query brings the day before",included(from.minusDays(1)))
    assertFalse("West of UTC it brings the day after",included(until.plusDays(1)))
  }

  @Test fun bothEndsOfThePeriodAreTaken() {
    assertTrue(included(from))
    assertTrue(included(until))
  }

  @Test fun longEventCountsWhenItReachesThePeriod() {
    assertTrue("20 to 25 December",included(LocalDate.of(2026,12,20),6))
    assertFalse("20 to 24 December",included(LocalDate.of(2026,12,20),5))
    assertTrue("Longer than the period",included(LocalDate.of(2026,12,1),60))
  }

  @Test fun eventWithoutLengthTakesItsDay() {
    assertTrue(included(from,0))
    assertFalse(included(from.minusDays(1),0))
  }
}
