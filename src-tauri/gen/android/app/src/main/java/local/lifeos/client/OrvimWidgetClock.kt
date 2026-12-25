package local.lifeos.client

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.os.PowerManager
import androidx.core.content.ContextCompat
import java.time.ZonedDateTime
import java.util.concurrent.atomic.AtomicBoolean

/** Best-effort minute refresh while this process is alive and the screen is on. */
object OrvimWidgetClock {
  private var registered=false
  private val busy=AtomicBoolean(false)
  @Synchronized fun register(context:Context) {
    if(registered)return
    val app=context.applicationContext
    val receiver=object:BroadcastReceiver(){
      override fun onReceive(context:Context,intent:Intent){
        if(!(app.getSystemService(Context.POWER_SERVICE) as PowerManager).isInteractive || !busy.compareAndSet(false,true))return
        val pending=goAsync()
        Thread{try{OrvimWidgets.refresh(app)}catch(cause:Exception){android.util.Log.w("OrvimWidgets","Clock refresh failed",cause)}finally{busy.set(false);pending.finish()}}.start()
      }
    }
    val filter=IntentFilter().apply{addAction(Intent.ACTION_TIME_TICK);addAction(Intent.ACTION_TIME_CHANGED);addAction(Intent.ACTION_TIMEZONE_CHANGED);addAction(Intent.ACTION_SCREEN_ON);addAction(Intent.ACTION_CONFIGURATION_CHANGED)}
    ContextCompat.registerReceiver(app,receiver,filter,ContextCompat.RECEIVER_NOT_EXPORTED)
    registered=true
  }
  /**
   * Without the process a widget hears of a new hour or day only from its half-hourly update, so while
   * it is [placed] it sets an alarm for the next hour. The alarm waits for the phone instead of waking it.
   */
  fun nextHour(context:Context,provider:Class<out AppWidgetProvider>,placed:Boolean) {
    val alarm=context.getSystemService(AlarmManager::class.java)
    val tick=PendingIntent.getBroadcast(context,0,Intent(context,provider).setAction("local.lifeos.client.WIDGET_HOUR"),PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    if(!placed){alarm.cancel(tick);return}
    val at=OrvimWidgetDate.nextHour(ZonedDateTime.now()).toInstant().toEpochMilli()
    if(Build.VERSION.SDK_INT<31 || alarm.canScheduleExactAlarms())alarm.setExact(AlarmManager.RTC,at,tick)
    else alarm.setWindow(AlarmManager.RTC,at,600_000L,tick)
  }
}
