package local.lifeos.client

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.PowerManager
import androidx.core.content.ContextCompat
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
    val filter=IntentFilter().apply{addAction(Intent.ACTION_TIME_TICK);addAction(Intent.ACTION_TIME_CHANGED);addAction(Intent.ACTION_TIMEZONE_CHANGED);addAction(Intent.ACTION_SCREEN_ON)}
    ContextCompat.registerReceiver(app,receiver,filter,ContextCompat.RECEIVER_NOT_EXPORTED)
    registered=true
  }
}
