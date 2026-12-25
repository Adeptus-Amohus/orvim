package local.lifeos.client

import android.app.AlertDialog
import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.content.Context
import java.time.LocalDate

/** Date and time pickers of the widget windows, in the colours of the widget itself. */
internal object OrvimPickers {
  fun date(context:Context,value:LocalDate,picked:(LocalDate)->Unit)=OrvimWidgetTheme.load(context).let{theme->
    DatePickerDialog(context,theme.pickerRes,{_,year,month,day->picked(LocalDate.of(year,month+1,day))},value.year,value.monthValue-1,value.dayOfMonth).apply{
      datePicker.firstDayOfWeek=if(OrvimTimeText.sundayFirst(context))java.util.Calendar.SUNDAY else java.util.Calendar.MONDAY
    }.coloured(theme)
  }
  fun time(context:Context,hour:Int,minute:Int,picked:(Int,Int)->Unit)=OrvimWidgetTheme.load(context).let{theme->
    TimePickerDialog(context,theme.pickerRes,{_,h,m->picked(h,m)},hour,minute,!OrvimTimeText.twelveHour(context)).coloured(theme)
  }
  /** Some phones paint the buttons themselves and ignore the style: black on dark. */
  private fun <D:AlertDialog> D.coloured(theme:OrvimWidgetTheme):D=apply{
    setOnShowListener{for(button in listOf(AlertDialog.BUTTON_NEGATIVE,AlertDialog.BUTTON_POSITIVE))getButton(button)?.setTextColor(theme.accentText)}
  }
}
