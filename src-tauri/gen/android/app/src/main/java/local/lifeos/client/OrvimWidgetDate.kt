package local.lifeos.client

import java.time.LocalDate

/**
 * The schedule widget follows today unless a date was picked by hand.
 * A picked date lasts only for the day it was picked on, so the widget
 * never stays on an old day after midnight.
 */
object OrvimWidgetDate {
  fun shown(picked:String?, pickedOn:String?, today:LocalDate):LocalDate {
    if(picked==null || pickedOn!=today.toString()) return today
    return runCatching{LocalDate.parse(picked)}.getOrDefault(today)
  }
}
