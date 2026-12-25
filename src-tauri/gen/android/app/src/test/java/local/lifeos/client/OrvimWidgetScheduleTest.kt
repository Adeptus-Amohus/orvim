package local.lifeos.client

import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class OrvimWidgetScheduleTest {
  private val today=LocalDate.of(2026,12,24)
  private val height=446 // The list of a 752 dp widget with tasks under it.

  /** Seven days like the widget shows, each with a date heading and one row per hour. */
  private val week=(-3L..3L).flatMap{offset->
    val date=today.plusDays(offset)
    listOf(OrvimWidgetSchedule.Block(date,-1,0))+(0 until 1440 step 60).map{OrvimWidgetSchedule.Block(date,it,it+60)}
  }
  private fun target(date:LocalDate,hour:Int,earliest:Int?=null,blocks:List<OrvimWidgetSchedule.Block> =week)=
    OrvimWidgetSchedule.target(blocks,date,today.atTime(hour,25),earliest,height)

  /** Height of the rows from the opening one down to the row the list runs to. */
  private fun filled(shown:OrvimWidgetSchedule.Target,blocks:List<OrvimWidgetSchedule.Block> =week)=
    blocks.subList(shown.first,shown.beyond+1).sumOf{if(it.start<0)44 else it.end-it.start}

  @Test fun currentHourOpensTheList() {
    val shown=target(today,15)
    assertEquals(OrvimWidgetSchedule.Block(today,15*60,16*60),week[shown.first])
    assertTrue("The opening row is pushed out of view",filled(shown)>height)
    assertTrue("But not further than needed",filled(shown)<=height+60)
  }

  @Test fun midnightOpensWithTheDate() {
    val shown=target(today,0)
    assertEquals(OrvimWidgetSchedule.Block(today,-1,0),week[shown.first])
    assertTrue(filled(shown)>height)
  }

  @Test fun anotherDayOpensAtNineOrAtItsFirstRecord() {
    val tomorrow=today.plusDays(1)
    assertEquals(9*60,week[target(tomorrow,15).first].start)
    assertEquals(9*60,week[target(tomorrow,15,earliest=11*60).first].start)
    assertEquals(7*60,week[target(tomorrow,15,earliest=7*60+40).first].start)
  }

  @Test fun rowJoinedByARecordStaysWhole() {
    // A record from 14:30 joins two hours into one row of 120 dp.
    val joined=week.filterNot{it.date==today && it.start==15*60}.map{if(it.date==today && it.start==14*60)it.copy(end=16*60) else it}
    val shown=target(today,15,blocks=joined)
    assertEquals(14*60,joined[shown.first].start)
    assertTrue(filled(shown,joined)>height)
  }

  @Test fun recordAboveChangesTheNumberOfTheOpeningRow() {
    // A launcher keeps that number, so the widget has to notice the change and scroll again.
    fun joined(date:LocalDate,hour:Int)=week.filterNot{it.date==date && it.start==(hour+1)*60}
      .map{if(it.date==date && it.start==hour*60)it.copy(end=(hour+2)*60) else it}
    val plain=target(today,15).first
    assertEquals(plain-1,target(today,15,blocks=joined(today.minusDays(1),20)).first)
    assertEquals("Records after the current hour leave it alone",plain,target(today,15,blocks=joined(today,18)).first)
  }

  @Test fun endOfTheLastDayAndEmptyListsStayInRange() {
    val last=today.plusDays(3)
    val shown=OrvimWidgetSchedule.target(week,last,last.atTime(23,59),null,height)
    assertEquals(week.lastIndex,shown.first)
    assertEquals(week.lastIndex,shown.beyond)
    assertEquals(OrvimWidgetSchedule.Target(0,0),OrvimWidgetSchedule.target(emptyList(),today,today.atTime(12,0),null,height))
  }

  @Test fun listComesToTheOpeningRowFromBelow() {
    val shown=target(today,17)
    fun move(at:Int,folded:Boolean=false,last:Boolean=false)=OrvimWidgetSchedule.move(at,shown,folded,last)
    val none=IntRange.EMPTY
    assertEquals("A rebuilt list is folded",OrvimWidgetSchedule.Move(shown.beyond,0 until shown.first,true),move(0))
    assertEquals("The hour before just runs",OrvimWidgetSchedule.Move(shown.beyond,none,true),move(shown.first-1))
    assertEquals("Exactly on the row is not past it",OrvimWidgetSchedule.Move(shown.beyond,none,true),move(shown.first))
    assertEquals("Folded until past it",OrvimWidgetSchedule.Move(shown.beyond,0 until shown.first,true),move(shown.first,folded=true))
    assertEquals(OrvimWidgetSchedule.Move(shown.first,none,false),move(shown.first+1,folded=true))
    assertEquals("Not tried for ever",OrvimWidgetSchedule.Move(shown.first,none,false),move(0,folded=true,last=true))
  }

  private fun span(name:String,from:Int,to:Int)=OrvimWidgetSchedule.Span(name,from,to)
  private fun columns(cluster:OrvimWidgetSchedule.Cluster<String>)=cluster.cards.associate{(card,column)->card.item to column}

  @Test fun recordsAtOneTimeStandSideBySide() {
    val shown=OrvimWidgetSchedule.arrange(listOf(span("lunch",13*60,14*60),span("call",10*60,11*60),span("visit",10*60+30,12*60)))
    assertEquals(2,shown.size)
    assertEquals(mapOf("call" to 0,"visit" to 1),columns(shown[0]))
    assertTrue(shown[0].shared && !shown[0].crowded && shown[0].hidden.isEmpty())
    assertEquals(10*60 to 12*60,shown[0].start to shown[0].end)
    assertTrue("A record of its own takes the whole width",!shown[1].shared)
  }

  @Test fun moreThanTwoAtOnceWaitBehindTheButton() {
    val shown=OrvimWidgetSchedule.arrange(listOf(span("a",600,660),span("b",615,690),span("c",630,675),span("d",630,674),span("e",665,720))).single()
    assertTrue(shown.crowded)
    assertEquals(listOf("c","d"),shown.hidden.map{it.item})
    // A column that became free is used again.
    assertEquals(0,columns(shown)["e"])
    assertEquals(720,shown.end)
  }

  @Test fun neighboursThatOnlyTouchStayApart() {
    val shown=OrvimWidgetSchedule.arrange(listOf(span("a",600,660),span("b",660,720)))
    assertEquals(2,shown.size)
    assertTrue(shown.none{it.shared})
  }

  @Test fun onlyTheBeginningOfALongRecordStaysWhole() {
    assertEquals("A short one takes the smallest card",9*60+44,OrvimWidgetSchedule.head(9*60,9*60+15))
    assertEquals(9*60+50,OrvimWidgetSchedule.head(9*60,9*60+50))
    assertEquals("Work from 9 to 18 may be split from 10 on",10*60,OrvimWidgetSchedule.head(9*60,18*60))
  }

  @Test fun nameFollowsTheCurrentHourOfALongRecord() {
    assertEquals(15*60,OrvimWidgetSchedule.nameAt(9*60,18*60,15*60))
    assertEquals("Not today",9*60,OrvimWidgetSchedule.nameAt(9*60,18*60,null))
    assertEquals("Started in this hour",15*60,OrvimWidgetSchedule.nameAt(15*60,17*60,15*60))
    assertEquals("Not enough room for a name",9*60,OrvimWidgetSchedule.nameAt(9*60,15*60+10,15*60))
    assertEquals("Already over",9*60,OrvimWidgetSchedule.nameAt(9*60,12*60,15*60))
  }

  @Test fun launcherThatReportsTooLittleIsCovered() {
    // Moto G84: 576 dp reported, 752 dp drawn, 960 dp of screen.
    val list=OrvimWidgetSchedule.listHeight(OrvimWidgetSchedule.tallest(576,900),compact=false,tasks=true)
    assertTrue(list>446)
    val shown=OrvimWidgetSchedule.target(week,today,today.atTime(15,25),null,list)
    assertTrue(filled(shown)>446)
    // A widget is never taller than the screen, but a report is not cut down either.
    assertEquals(700,OrvimWidgetSchedule.tallest(600,700))
    assertEquals(800,OrvimWidgetSchedule.tallest(800,700))
  }

  @Test fun listHeightFollowsTheLayouts() {
    assertEquals(446,OrvimWidgetSchedule.listHeight(752,compact=false,tasks=true))
    assertEquals(554,OrvimWidgetSchedule.listHeight(752,compact=false,tasks=false))
    assertTrue(OrvimWidgetSchedule.listHeight(320,compact=true,tasks=true) in 100..178)
  }
}
