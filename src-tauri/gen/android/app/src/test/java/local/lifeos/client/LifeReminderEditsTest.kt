package local.lifeos.client

import local.lifeos.client.LifeReminderEdits.Edit
import local.lifeos.client.LifeReminderEdits.Row
import org.junit.Assert.assertEquals
import org.junit.Test

class LifeReminderEditsTest {
  private val day="2026-12-25"
  private val meeting=Row("Meeting",day,"15:00")
  private val planned=mapOf("event-5" to meeting)
  /** The widget also has what the plan leaves out: a finished event and a task without reminders. */
  private val known=mapOf("event-5" to meeting,"event-6" to Row("Lunch",day,"13:00",done=true),"task-9" to Row("Report",day,""))
  private val call=Edit("K","task",title="Call",date=day,time="18:00")
  private fun tick(id:Long,done:Boolean,kind:String="event",target:String="")=Edit("tick-$id-$done","complete",kind,id,target,date=day,done=done)
  private fun move(id:Long,title:String,time:String,date:String=day,kind:String="event",target:String="")=Edit("move-$id-$time","edit",kind,id,target,title,date,time)
  private fun reminders(vararg edits:Edit,plan:Map<String,Row> =planned,applied:Set<String> =emptySet())=LifeReminderEdits.merge(plan,known,edits.toList(),applied)

  @Test fun doneInTheWidgetStaysSilent() {
    assertEquals(emptyMap<String,Row>(),reminders(tick(5,true)))
  }

  @Test fun removedTickBringsTheReminderBack() {
    assertEquals(planned,reminders(tick(5,true),tick(5,false)))
    assertEquals("Finished before the plan was made",Row("Lunch",day,"13:00"),reminders(tick(6,false))["event-6"])
  }

  @Test fun movedEventRemindsAtItsNewTime() {
    assertEquals(mapOf("event-5" to Row("Meeting 2","2026-12-26","16:30")),reminders(move(5,"Meeting 2","16:30","2026-12-26")))
    assertEquals("Moving does not remove a tick",planned,reminders(move(6,"Lunch","17:00")))
    assertEquals(Row("Lunch",day,"17:00"),reminders(move(6,"Lunch","17:00"),tick(6,false))["event-6"])
  }

  @Test fun newTaskRemindsOnlyWithATime() {
    assertEquals(planned+("widget-K" to Row("Call",day,"18:00")),reminders(call))
    assertEquals(planned,reminders(call.copy(time="")))
    // Its later edits know it only by the key: the app has not given it an id yet.
    assertEquals(Row("Call",day,"19:15"),reminders(call.copy(time=""),move(-1,"Call","19:15",kind="task",target="K"))["widget-K"])
    assertEquals(planned,reminders(call,tick(-1,true,"task","K")))
  }

  @Test fun taskOfTheAppRemindsUnderTheIdItKeeps() {
    assertEquals(Row("Report",day,"12:00"),reminders(move(9,"Report","12:00",kind="task"))["event-9"])
    assertEquals("Without a time there is nothing to remind of",planned,reminders(tick(9,true,"task"),tick(9,false,"task")))
  }

  @Test fun editWithoutATimeKeepsWhatTheRecordHad() {
    assertEquals("A task still has none",planned,reminders(move(9,"Report 2","",kind="task")))
    assertEquals("The time comes later",Row("Report 2","2026-12-26","12:00"),reminders(move(9,"Report 2","","2026-12-26",kind="task"),move(9,"Report 2","12:00","2026-12-26",kind="task"))["event-9"])
    assertEquals("Got its time in the app meanwhile",Row("Meeting 2","2026-12-26","15:00"),reminders(move(5,"Meeting 2","","2026-12-26",kind="task"))["event-5"])
  }

  @Test fun appThatTookTheJournalRemindsOnce() {
    val taken=planned+("event-12" to Row("Call",day,"18:00"))
    assertEquals("Planned by the app, not marked as applied yet",taken,reminders(call,plan=taken))
    assertEquals("Marked, the journal is still there",taken,reminders(call,plan=taken,applied=setOf("K")))
    assertEquals("A tick on the record of the app",planned,reminders(call,tick(12,true),plan=taken,applied=setOf("K")))
    assertEquals("The journal is cleared",taken,reminders(plan=taken))
  }

  @Test fun rowsThatCannotRemindAreLeftOut() {
    assertEquals("Deleted in the app",planned,reminders(move(77,"Gone","12:00"),tick(77,false)))
    assertEquals("Unreadable",planned,reminders(call.copy(date="bad"),call.copy(key="L",time="25:00")))
    assertEquals("Thoughts and meals",planned,reminders(call.copy(action="thought"),call.copy(action="food")))
  }
}
