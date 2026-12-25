package local.lifeos.client

import java.time.LocalDateTime
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Test

class LifeAlarmsTextTest {
  private val start=LocalDateTime.of(2026,12,23,22,0).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
  private fun left(seconds:Long,russian:Boolean=true)=LifeAlarms.eventText(start,start-seconds*1000,russian)

  @Test fun onTimeReminderSaysFiveMinutes() {
    assertEquals("Начало через 5 минут",left(300))
    assertEquals("Начало через 5 минут",left(299))
  }

  @Test fun lateReminderSaysWhatIsLeft() {
    assertEquals("Начало через 3 минуты",left(180))
    assertEquals("Начало через 1 минуту",left(20))
    assertEquals("Starts in 2 minutes",left(110,false))
    assertEquals("Starts in 1 minute",left(60,false))
  }

  @Test fun startedEventSaysWhen() {
    assertEquals("Началось в 22:00",left(0))
    assertEquals("Началось в 22:00",left(-1200))
    assertEquals("Started at 10:00\u00a0PM",left(-60,false))
    assertEquals("Started at 22:00",LifeAlarms.eventText(start,start+60_000,false,false))
  }

  @Test fun russianCountsAreCorrect() {
    assertEquals("Начало через 11 минут",left(660))
    assertEquals("Начало через 21 минуту",left(1260))
    assertEquals("Начало через 22 минуты",left(1320))
  }
}
