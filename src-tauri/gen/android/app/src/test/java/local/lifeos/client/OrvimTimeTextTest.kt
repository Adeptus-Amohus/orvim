package local.lifeos.client

import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class OrvimTimeTextTest {
  private fun String.plain()=replace('\u00a0',' ')
  @Test fun twentyFourHoursStayAsTheyWere() {
    assertEquals("09:05",OrvimTimeText.clock(545,false))
    assertEquals("09:00",OrvimTimeText.hour(540,false))
    assertEquals("23:00–24:00",OrvimTimeText.range(1380,1440,false))
  }
  @Test fun theFirstLanguageOrvimSpeaksIsChosen() {
    assertEquals("ru",OrvimWidgetLanguage.choose(listOf("ru","en")))
    assertEquals("en",OrvimWidgetLanguage.choose(listOf("en","ru")))
    assertEquals("ru",OrvimWidgetLanguage.choose(listOf("de","ru")))
    assertEquals("ru",OrvimWidgetLanguage.choose(listOf("kk")))
    assertEquals("en",OrvimWidgetLanguage.choose(listOf("de","fr")))
    assertEquals("en",OrvimWidgetLanguage.choose(emptyList()))
  }
  @Test fun twelveHours() {
    assertEquals("12:00 AM",OrvimTimeText.clock(0,true).plain())
    assertEquals("9:05 AM",OrvimTimeText.clock(545,true).plain())
    assertEquals("12:00 PM",OrvimTimeText.clock(720,true).plain())
    assertEquals("1 PM",OrvimTimeText.hour(780,true).plain())
  }
  @Test fun rangesMatchTheApp() {
    assertEquals("10–11:30 AM",OrvimTimeText.range(600,690,true).plain())
    assertEquals("11 AM–12 PM",OrvimTimeText.range(660,720,true).plain())
    assertEquals("11 PM–12 AM",OrvimTimeText.range(1380,1440,true).plain())
    assertEquals("12 AM–12 AM",OrvimTimeText.range(0,1440,true).plain())
  }
  @Test fun theDayStandsWhereTheLanguagePutsIt() {
    val day=LocalDate.of(2026,12,24)
    assertEquals("Dec 24",OrvimTimeText.date(day,true,"d MMM","MMM d"))
    assertEquals("Thursday, December 24",OrvimTimeText.date(day,true,"d MMMM, EEEE","EEEE, MMMM d"))
    assertTrue(OrvimTimeText.date(day,false,"d MMM","MMM d").startsWith("24 "))
  }
}
