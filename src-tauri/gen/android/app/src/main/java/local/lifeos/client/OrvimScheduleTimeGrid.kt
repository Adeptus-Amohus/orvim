package local.lifeos.client

import android.content.Context
import android.graphics.*
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.widget.ScrollView
import org.json.JSONObject
import kotlin.math.roundToInt

/** An ordinary Activity view. RemoteViews deliberately contains no drag controls. */
internal class OrvimScheduleTimeGrid(
  context:Context,private val theme:OrvimWidgetTheme,private val item:JSONObject,
  private val changed:(Int,Int)->Unit
):View(context){
  private fun dp(v:Float)=v*resources.displayMetrics.density
  private fun sp(v:Float)=android.util.TypedValue.applyDimension(android.util.TypedValue.COMPLEX_UNIT_SP,v,resources.displayMetrics)
  private val perMinute=dp(1.2f)
  private val ink=TextPaint(Paint.ANTI_ALIAS_FLAG).apply{color=theme.ink;textSize=sp(14f)}
  private val paint=Paint(Paint.ANTI_ALIAS_FLAG)
  private val moveHit=RectF();private val resizeHit=RectF()
  var neighbors=emptyList<JSONObject>()
  var start=0;private set
  var duration=30;private set
  private var mode=0;private var initialY=0f;private var initialStart=0;private var initialDuration=0;private var rawY=0f
  init{tag="orvim-schedule-time-grid";isFocusable=true;minimumWidth=dp(200f).toInt();setWillNotDraw(false)}
  fun maximumDuration(at:Int=start)=minOf(1440-at,if(item.optString("kind")=="task")1439 else 1440)
  fun updateRange(at:Int,length:Int){start=at.coerceIn(0,1439);duration=length.coerceIn(1,maximumDuration());contentDescription=(if(OrvimWidgetLanguage.english(context))"Time grid · " else "Временная сетка · ")+OrvimTimeText.range(context,start,start+duration);invalidate()}
  fun scrollToTask(){(parent as? ScrollView)?.post{(parent as? ScrollView)?.scrollTo(0,((start-60).coerceAtLeast(0)*perMinute).toInt())}}
  override fun onMeasure(widthSpec:Int,heightSpec:Int){setMeasuredDimension(MeasureSpec.getSize(widthSpec),(1440*perMinute+dp(90f)).toInt())}
  private val twelveHour=OrvimTimeText.twelveHour(context)
  private fun title(canvas:Canvas,text:String,rect:RectF,color:Int,beside:Float=46f){
    ink.color=color;ink.textSize=sp(14f)
    val layout=StaticLayout.Builder.obtain(text,0,text.length,ink,(rect.width()-dp(beside)).toInt().coerceAtLeast(20))
      .setIncludePad(false).setAlignment(Layout.Alignment.ALIGN_NORMAL).setMaxLines(((rect.height()-dp(36f)-sp(12f))/ink.fontSpacing).toInt().coerceIn(1,3)).setEllipsize(TextUtils.TruncateAt.END).build()
    canvas.save();canvas.clipRect(rect);canvas.translate(rect.left+dp(10f),rect.top+dp(12f));layout.draw(canvas);canvas.restore()
  }
  /** Names of records at one time stand one under another; what does not fit is counted. */
  private fun names(canvas:Canvas,cluster:OrvimWidgetSchedule.Cluster<JSONObject>,left:Float){
    ink.color=theme.muted;ink.textSize=sp(13f)
    val cards=cluster.cards.map{it.first};val line=ink.fontSpacing;val bottom=cluster.end*perMinute-dp(4f)
    var y=0f
    for((index,card) in cards.withIndex()){
      y=maxOf(y,card.start*perMinute+dp(10f))
      val next=cards.getOrNull(index+1)?.let{maxOf(y+line,it.start*perMinute+dp(10f))}
      val last=next!=null && next+line>bottom
      val text=if(last)"+"+(cards.size-index) else TextUtils.ellipsize(card.item.optString("title"),ink,width-left-dp(16f),TextUtils.TruncateAt.END).toString()
      canvas.drawText(text,left+dp(10f),y-ink.ascent(),ink)
      if(last)return
      y+=line
    }
  }
  override fun onDraw(canvas:Canvas){
    super.onDraw(canvas);canvas.drawColor(theme.surface)
    for(hour in 0..24){val y=hour*60*perMinute;paint.color=theme.line;paint.strokeWidth=dp(1f);canvas.drawLine(dp(42f),y,width.toFloat(),y,paint);paint.color=theme.muted;paint.textSize=sp(11f);canvas.drawText(OrvimTimeText.hour(hour*60,twelveHour),0f,y+dp(13f),paint)}
    val overlap=neighbors.any{val s=OrvimWidgetSchedule.minute(it.optString("start")) ?: -1;s>=0&&s<start+duration&&OrvimWidgetSchedule.end(it,s)>start}
    val selectedRight=if(overlap)(width+dp(42f))/2-dp(3f) else width.toFloat()
    for(cluster in OrvimWidgetSchedule.clusters(neighbors)){
      val touching=cluster.cards.any{(card,_)->card.start<start+duration&&OrvimWidgetSchedule.end(card.item,card.start)>start}
      val left=if(touching)selectedRight+dp(6f) else dp(42f)
      for((card,_) in cluster.cards){
        val rect=RectF(left,card.start*perMinute,width.toFloat(),(OrvimWidgetSchedule.end(card.item,card.start)*perMinute).coerceAtLeast(card.start*perMinute+dp(44f)))
        paint.color=theme.soft;paint.alpha=120;canvas.drawRoundRect(rect,dp(12f),dp(12f),paint);paint.alpha=255
        if(!cluster.shared)title(canvas,card.item.optString("title"),rect,theme.muted,20f)
      }
      if(cluster.shared)names(canvas,cluster,left)
    }
    val minimumCardHeight=maxOf(dp(64f),dp(40f)+sp(14f)*1.3f+sp(12f))
    val rect=RectF(dp(42f),start*perMinute,selectedRight,(start*perMinute+duration*perMinute).coerceAtLeast(start*perMinute+minimumCardHeight))
    paint.color=theme.soft;paint.style=Paint.Style.FILL;canvas.drawRoundRect(rect,dp(12f),dp(12f),paint)
    paint.color=theme.accentText;paint.style=Paint.Style.STROKE;paint.strokeWidth=dp(2f);canvas.drawRoundRect(rect,dp(12f),dp(12f),paint);paint.style=Paint.Style.FILL
    title(canvas,item.optString("title"),rect,theme.ink)
    paint.color=theme.muted;paint.textSize=sp(12f);canvas.drawText(OrvimTimeText.range(start,start+duration,twelveHour),rect.left+dp(10f),rect.bottom-dp(22f),paint)
    paint.color=theme.accentText
    for(x in 0..1)for(y in 0..2)canvas.drawCircle(rect.right-dp(15f)+x*dp(5f),rect.top+dp(14f)+y*dp(5f),dp(1.6f),paint)
    canvas.drawRoundRect(rect.centerX()-dp(12f),rect.bottom-dp(9f),rect.centerX()+dp(12f),rect.bottom-dp(6f),dp(2f),dp(2f),paint)
    moveHit.set(rect.right-dp(44f),rect.top,rect.right,rect.top+dp(44f));resizeHit.set(rect.centerX()-dp(26f),rect.bottom-dp(30f),rect.centerX()+dp(26f),rect.bottom)
    // Exposes the same hit rectangles to the dependency-free packaged UI test.
    setTag(R.id.widget_schedule_card,arrayOf(RectF(moveHit),RectF(resizeHit)))
  }
  private fun drag(y:Float){val delta=(((y-initialY)/perMinute/5).roundToInt()*5);if(mode==1){start=(initialStart+delta).coerceIn(0,1440-initialDuration);duration=initialDuration}else{start=initialStart;duration=(initialDuration+delta).coerceIn(1,maximumDuration())};changed(start,duration);invalidate()}
  private val autoScroll=object:Runnable{override fun run(){if(mode==0)return;val scroll=parent as? ScrollView ?: return;val visible=Rect();scroll.getGlobalVisibleRect(visible);val direction=if(rawY<visible.top+dp(30f))-1 else if(rawY>visible.bottom-dp(30f))1 else 0;if(direction!=0){scroll.scrollBy(0,(dp(5f)*direction).toInt());val location=IntArray(2);getLocationOnScreen(location);drag(rawY-location[1])};postDelayed(this,24)}}
  override fun onTouchEvent(event:MotionEvent):Boolean{
    when(event.actionMasked){
      MotionEvent.ACTION_DOWN->{mode=if(resizeHit.contains(event.x,event.y))2 else if(moveHit.contains(event.x,event.y))1 else 0;if(mode==0)return false;initialY=event.y;initialStart=start;initialDuration=duration;rawY=event.rawY;parent.requestDisallowInterceptTouchEvent(true);post(autoScroll);return true}
      MotionEvent.ACTION_MOVE->{if(mode==0)return false;rawY=event.rawY;drag(event.y);return true}
      MotionEvent.ACTION_UP->{if(mode==0)return false;mode=0;removeCallbacks(autoScroll);parent.requestDisallowInterceptTouchEvent(false);performClick();return true}
      MotionEvent.ACTION_CANCEL->{if(mode==0)return false;start=initialStart;duration=initialDuration;changed(start,duration);mode=0;removeCallbacks(autoScroll);parent.requestDisallowInterceptTouchEvent(false);invalidate();return true}
    };return super.onTouchEvent(event)
  }
  override fun performClick():Boolean{super.performClick();return true}
  override fun onKeyDown(keyCode:Int,event:KeyEvent):Boolean{if(keyCode !in listOf(KeyEvent.KEYCODE_DPAD_UP,KeyEvent.KEYCODE_DPAD_DOWN))return super.onKeyDown(keyCode,event);val delta=if(keyCode==KeyEvent.KEYCODE_DPAD_UP)-5 else 5;if(event.isShiftPressed)duration=(duration+delta).coerceIn(1,maximumDuration())else start=(start+delta).coerceIn(0,1440-duration);changed(start,duration);invalidate();return true}
  override fun onDetachedFromWindow(){removeCallbacks(autoScroll);super.onDetachedFromWindow()}
}
