package local.lifeos.client;

import android.app.*;
import android.appwidget.*;
import android.content.*;
import android.graphics.*;
import android.os.Bundle;
import android.view.*;
import android.widget.*;
import java.io.*;

/** No test/library or app-code dependencies: exercises the distributed minified APK. */
public class WidgetReleaseInstrumentation extends Instrumentation {
  private boolean exerciseMeals;
  private int dayWidth=300,dayHeight=400;
  private String appearance;
  private boolean testNow;
  private boolean visualOnly,expectedFixed,shortOnly;
  private void shortChecks(View widget)throws Exception {
    ListView list=(ListView)inside(widget,"widget_timeline_list");
    runOnMainSync(()->inside(widget,"widget_now").performClick());Thread.sleep(2500);
    Rect[] boxes=new Rect[3];
    for(int i=0;i<3;i++){
      View title=labeled(list,"Short QA "+i,false);if(title==null)throw new AssertionError("Short card missing: "+i+" / "+text(list));
      View card=title;while(card.getParent() instanceof View && (card.getId()==View.NO_ID || !"widget_schedule_card".equals(card.getResources().getResourceEntryName(card.getId()))))card=(View)card.getParent();
      boxes[i]=new Rect();if(!card.getGlobalVisibleRect(boxes[i]))throw new AssertionError("Card not visible");
    }
    for(int i=0;i<3;i++)for(int j=i+1;j<3;j++)if(Rect.intersects(boxes[i],boxes[j]))throw new AssertionError("Short cards overlap: "+boxes[i]+" / "+boxes[j]);
    capture(widget,"short-widget.png");
    boolean late=false;
    for(int index=0;index<list.getCount();index++){
      final int row=index;runOnMainSync(()->list.setSelection(row));Thread.sleep(80);
      if(labeled(list,"Late QA",false)!=null){late=true;capture(widget,"late-widget.png");break;}
    }
    if(!late)throw new AssertionError("Late card missing");
  }
  private void capture(View view,String name)throws Exception{
    final Bitmap[] bitmap=new Bitmap[1];runOnMainSync(()->{bitmap[0]=Bitmap.createBitmap(view.getWidth(),view.getHeight(),Bitmap.Config.ARGB_8888);view.draw(new Canvas(bitmap[0]));});
    File folder=getTargetContext().getExternalFilesDir("widget-release-qa");folder.mkdirs();try(FileOutputStream stream=new FileOutputStream(new File(folder,name))){bitmap[0].compress(Bitmap.CompressFormat.PNG,100,stream);}bitmap[0].recycle();
  }
  private void visualChecks(View widget)throws Exception{
    ListView list=(ListView)inside(widget,"widget_timeline_list");runOnMainSync(()->list.setSelection(88));Thread.sleep(2000);
    capture(widget,"visual-widget.png");
    final int[] alpha=new int[2];runOnMainSync(()->{
      View row=list.getChildAt(89-list.getFirstVisiblePosition());ImageView stripe=(ImageView)inside(row,"widget_schedule_stripe");
      Bitmap image=Bitmap.createBitmap(stripe.getWidth(),stripe.getHeight(),Bitmap.Config.ARGB_8888);stripe.draw(new Canvas(image));int x=Math.max(0,Math.min(image.getWidth()-1,(int)(2*stripe.getResources().getDisplayMetrics().density)));
      alpha[0]=Color.alpha(image.getPixel(x,0));alpha[1]=Color.alpha(image.getPixel(x,image.getHeight()/2));image.recycle();
    });
    ActivityMonitor monitor=addMonitor("local.lifeos.client.OrvimWidgetCaptureActivity",null,false);
    View body=labeled(list,"Визуальная проверка QA",false);if(body==null)throw new AssertionError("Visual fixture missing: "+text(list));runOnMainSync(body::performClick);
    Activity editor=waitForMonitorWithTimeout(monitor,6000);removeMonitor(monitor);if(editor==null)throw new AssertionError("Editor did not open");Thread.sleep(1000);
    Rect date=new Rect(),start=new Rect(),end=new Rect();described(editor.getWindow().getDecorView(),"Дата").getGlobalVisibleRect(date);described(editor.getWindow().getDecorView(),"Начало").getGlobalVisibleRect(start);described(editor.getWindow().getDecorView(),"Конец").getGlobalVisibleRect(end);
    File folder=getTargetContext().getExternalFilesDir("widget-release-qa");try(FileOutputStream stream=new FileOutputStream(new File(folder,"visual-editor.png"))){getUiAutomation().takeScreenshot().compress(Bitmap.CompressFormat.PNG,100,stream);}
    org.json.JSONObject metrics=new org.json.JSONObject().put("dateToTimeGapPx",start.top-date.bottom).put("timeButtonGapPx",end.left-start.right).put("stripeTopAlpha",alpha[0]).put("stripeMiddleAlpha",alpha[1]);
    try(FileOutputStream stream=new FileOutputStream(new File(folder,"visual-metrics.json"))){stream.write(metrics.toString(2).getBytes("UTF-8"));}
    if(expectedFixed){float density=widget.getResources().getDisplayMetrics().density;if(start.top-date.bottom<8*density||end.left-start.right<8*density)throw new AssertionError("Editor controls still merge: "+metrics);if(alpha[0]!=alpha[1]||alpha[0]==0)throw new AssertionError("Middle stripe still has rounded hour seams: "+metrics);}
    runOnMainSync(editor::finish);
  }
  private View inside(View root,String name){
    if(root.getVisibility()!=View.VISIBLE)return null;
    if(root.getId()!=View.NO_ID){try{if(root.getResources().getResourceEntryName(root.getId()).equals(name))return root;}catch(Exception ignored){}}
    if(root instanceof ViewGroup)for(int i=0;i<((ViewGroup)root).getChildCount();i++){View found=inside(((ViewGroup)root).getChildAt(i),name);if(found!=null)return found;}
    return null;
  }
  private String text(View root){String result=root instanceof TextView?((TextView)root).getText().toString()+"\n":"";
    if(root instanceof ViewGroup)for(int i=0;i<((ViewGroup)root).getChildCount();i++)result+=text(((ViewGroup)root).getChildAt(i));return result;}
  private View labeled(View root,String value,boolean hint){
    if(root instanceof TextView){CharSequence label=hint?((TextView)root).getHint():((TextView)root).getText();if(label!=null&&label.toString().startsWith(value))return root;}
    if(root instanceof ViewGroup)for(int i=0;i<((ViewGroup)root).getChildCount();i++){View found=labeled(((ViewGroup)root).getChildAt(i),value,hint);if(found!=null)return found;}
    return null;
  }
  private View described(View root,String description){
    if(root.getVisibility()!=View.VISIBLE)return null;
    if(description.equals(String.valueOf(root.getContentDescription())))return root;
    // The buttons say what they are together with their value, the fields say it in the hint.
    if(root instanceof Button&&((Button)root).getText().toString().startsWith(description+" "))return root;
    if(root instanceof EditText&&description.equals(String.valueOf(((EditText)root).getHint())))return root;
    if(root instanceof ViewGroup)for(int i=0;i<((ViewGroup)root).getChildCount();i++){View found=described(((ViewGroup)root).getChildAt(i),description);if(found!=null)return found;}return null;
  }
  private View tagged(View root,String tag){if(tag.equals(root.getTag()))return root;if(root instanceof ViewGroup)for(int i=0;i<((ViewGroup)root).getChildCount();i++){View found=tagged(((ViewGroup)root).getChildAt(i),tag);if(found!=null)return found;}return null;}
  private void dragGrid(View grid,int handle,float delta)throws Exception{
    final float[] point=new float[]{Float.NaN,Float.NaN};runOnMainSync(()->{int[] origin=new int[2];grid.getLocationOnScreen(origin);int key=grid.getResources().getIdentifier("widget_schedule_card","id",getTargetContext().getPackageName());Object boxes=grid.getTag(key);if(!(boxes instanceof RectF[]))return;RectF box=((RectF[])boxes)[handle];point[0]=origin[0]+box.centerX();point[1]=origin[1]+box.centerY();});
    if(Float.isNaN(point[0])){Rect visible=new Rect();boolean drawn=grid.getGlobalVisibleRect(visible);throw new AssertionError("Time grid not drawn: "+grid.getWidth()+"x"+grid.getHeight()+", shown="+grid.isShown()+", visible="+drawn+":"+visible+", key="+grid.getResources().getIdentifier("widget_schedule_card","id",getTargetContext().getPackageName()));}
    long down=android.os.SystemClock.uptimeMillis();
    for(int step=0;step<=9;step++){int action=step==0?MotionEvent.ACTION_DOWN:step==9?MotionEvent.ACTION_UP:MotionEvent.ACTION_MOVE;float y=point[1]+delta*Math.min(step,8)/8;MotionEvent event=MotionEvent.obtain(down,android.os.SystemClock.uptimeMillis(),action,point[0],y,0);event.setSource(android.view.InputDevice.SOURCE_TOUCHSCREEN);if(!getUiAutomation().injectInputEvent(event,true))throw new AssertionError("Touch injection failed");event.recycle();Thread.sleep(20);}
  }
  private android.view.accessibility.AccessibilityNodeInfo nodeText(android.view.accessibility.AccessibilityNodeInfo root,String text){
    if(root==null)return null;if(root.isVisibleToUser()&&text.equals(String.valueOf(root.getText())))return root;
    for(int i=0;i<root.getChildCount();i++){android.view.accessibility.AccessibilityNodeInfo found=nodeText(root.getChild(i),text);if(found!=null)return found;}return null;
  }
  private void scheduleChecks(View widget)throws Exception{
    runOnMainSync(()->inside(widget,"widget_now").performClick());Thread.sleep(2500);
    View timeline=inside(widget,"widget_timeline_list");
    View nowLine=inside(timeline,"widget_now_line");Rect nowBounds=new Rect();if(nowLine==null||!nowLine.getGlobalVisibleRect(nowBounds))throw new AssertionError("Now did not reveal current time: "+text(timeline));
    View check=inside(timeline,"widget_task_check");if(check==null)throw new AssertionError("No task checkbox in timeline");
    String previous=String.valueOf(check.getContentDescription());
    String next=previous.startsWith("Выполнить: ")?previous.replace("Выполнить: ","Вернуть: "):previous.replace("Вернуть: ","Выполнить: ");
    runOnMainSync(()->check.performClick());Thread.sleep(3000);
    View checked=described(inside(widget,"widget_timeline_list"),next);
    if(checked==null)throw new AssertionError("Timeline completion did not change from "+previous+"; visible: "+text(widget));
    TextView completed=(TextView)inside((View)checked.getParent(),"widget_hour_event");CharSequence value=completed.getText();int strikes=value instanceof android.text.Spanned?((android.text.Spanned)value).getSpans(0,value.length(),android.text.style.StrikethroughSpan.class).length:0;if(strikes!=(next.startsWith("Вернуть: ")?1:0))throw new AssertionError("Title strike does not match completion state: "+next+" / "+value);
    runOnMainSync(()->checked.performClick());Thread.sleep(1800);
    View restored=described(inside(widget,"widget_timeline_list"),previous);
    if(restored==null)throw new AssertionError("Repeated tap did not undo completion");
    ActivityMonitor dateMonitor=addMonitor("local.lifeos.client.OrvimWidgetCaptureActivity",null,false);
    runOnMainSync(()->inside(widget,"widget_date").performClick());
    Activity picker=waitForMonitorWithTimeout(dateMonitor,6000);removeMonitor(dateMonitor);
    if(picker==null)throw new AssertionError("Date picker did not open");Thread.sleep(800);
    android.view.accessibility.AccessibilityNodeInfo calendar=getUiAutomation().getRootInActiveWindow();
    android.view.accessibility.AccessibilityNodeInfo first=nodeText(calendar,"1");
    if(first==null || !first.performAction(android.view.accessibility.AccessibilityNodeInfo.ACTION_CLICK))throw new AssertionError("Calendar day not selectable");
    Thread.sleep(250);calendar=getUiAutomation().getRootInActiveWindow();
    java.util.List<android.view.accessibility.AccessibilityNodeInfo> confirm=calendar.findAccessibilityNodeInfosByViewId("android:id/button1");
    if(confirm.isEmpty())throw new AssertionError("Date confirmation missing");boolean confirmed=confirm.get(0).performAction(android.view.accessibility.AccessibilityNodeInfo.ACTION_CLICK);Thread.sleep(3500);
    int widgetId=((AppWidgetHostView)widget).getAppWidgetId();
    String selected=getTargetContext().getSharedPreferences("orvim_widgets",Context.MODE_PRIVATE).getString("selected-date-"+widgetId,"missing");
    if(!text(inside(widget,"widget_date")).startsWith("1 "))throw new AssertionError("Selected date not reflected (confirmation="+confirmed+", pref="+selected+"): "+text(widget));
    View datedTasks=inside(widget,"widget_task_list");if(datedTasks!=null&&((ListView)datedTasks).getCount()!=0)throw new AssertionError("Other-day task list contains today's records");
    runOnMainSync(()->inside(widget,"widget_now").performClick());Thread.sleep(2500);
    if(inside(inside(widget,"widget_timeline_list"),"widget_now_line")==null)throw new AssertionError("Now did not return from selected date");
    runOnMainSync(()->((ListView)inside(widget,"widget_timeline_list")).setSelection(0));Thread.sleep(1200);
    if(inside(inside(widget,"widget_timeline_list"),"widget_schedule_date")==null)throw new AssertionError("Adjacent days did not scroll");
    runOnMainSync(()->inside(widget,"widget_now").performClick());Thread.sleep(4000);
    if(inside(inside(widget,"widget_timeline_list"),"widget_now_line")==null)throw new AssertionError("Now did not return after scrolling: "+text(widget));
    ActivityMonitor editMonitor=addMonitor("local.lifeos.client.OrvimWidgetCaptureActivity",null,false);
    if(inside(widget,"widget_schedule_grip")!=null||inside(widget,"widget_schedule_resize")!=null)throw new AssertionError("Widget still advertises drag handles");
    View body=labeled(inside(widget,"widget_timeline_list"),"Проверка отметки QA",false);if(body==null)throw new AssertionError("Task body not visible: "+text(widget));
    runOnMainSync(()->body.performClick());
    Activity edit=waitForMonitorWithTimeout(editMonitor,6000);removeMonitor(editMonitor);
    if(edit==null)throw new AssertionError("Time handle did not open editor");Thread.sleep(600);
    View grid=tagged(edit.getWindow().getDecorView(),"orvim-schedule-time-grid");if(grid==null)throw new AssertionError("Native time grid missing");
    runOnMainSync(()->{View viewport=(View)grid.getParent();viewport.requestRectangleOnScreen(new Rect(0,0,viewport.getWidth(),viewport.getHeight()),true);});Thread.sleep(800);
    File editorImage=new File(getTargetContext().getExternalFilesDir("widget-release-qa"),"editor.png");try(FileOutputStream stream=new FileOutputStream(editorImage)){getUiAutomation().takeScreenshot().compress(Bitmap.CompressFormat.PNG,100,stream);}
    String beforeStart=text(described(edit.getWindow().getDecorView(),"Начало"));String beforeDuration=text(described(edit.getWindow().getDecorView(),"Длительность"));float density=grid.getResources().getDisplayMetrics().density;
    dragGrid(grid,0,-36*density);Thread.sleep(250);
    if(beforeStart.equals(text(described(edit.getWindow().getDecorView(),"Начало"))))throw new AssertionError("Native drag did not change start");
    if(!beforeDuration.equals(text(described(edit.getWindow().getDecorView(),"Длительность"))))throw new AssertionError("Moving changed duration");
    dragGrid(grid,1,-12*density);Thread.sleep(250);
    if(beforeDuration.equals(text(described(edit.getWindow().getDecorView(),"Длительность"))))throw new AssertionError("Native resize did not change duration");
    runOnMainSync(()->((EditText)described(edit.getWindow().getDecorView(),"Длительность")).setText("15"));
    runOnMainSync(()->labeled(edit.getWindow().getDecorView(),"Сохранить",false).performClick());
    for(int attempt=0;attempt<25&&!edit.isFinishing()&&!edit.isDestroyed();attempt++)Thread.sleep(200);
    if(!edit.isFinishing()&&!edit.isDestroyed())throw new AssertionError("Schedule edit not saved: "+text(edit.getWindow().getDecorView()));
  }
  private void nowChecks(View widget)throws Exception{
    for(int attempt=0;attempt<2;attempt++){
      if(attempt==1){runOnMainSync(()->((ListView)inside(widget,"widget_timeline_list")).setSelection(0));Thread.sleep(600);}
      runOnMainSync(()->inside(widget,"widget_now").performClick());Thread.sleep(3500);
      ListView list=(ListView)inside(widget,"widget_timeline_list");View line=inside(list,"widget_now_line");Rect bounds=new Rect();if(line==null||!line.getGlobalVisibleRect(bounds)){try(FileOutputStream stream=new FileOutputStream(new File(getTargetContext().getExternalFilesDir("widget-release-qa"),"compact-fail.png"))){getUiAutomation().takeScreenshot().compress(Bitmap.CompressFormat.PNG,100,stream);}throw new AssertionError("Current-time line not visible in compact widget: attempt="+attempt+", row="+list.getFirstVisiblePosition()+".."+list.getLastVisiblePosition()+", height="+list.getHeight()+", line="+line+", bounds="+bounds);}
    }
  }
  private void foodPicker(View widget)throws Exception{
    ActivityMonitor monitor=addMonitor("local.lifeos.client.OrvimWidgetFoodActivity",null,false);
    runOnMainSync(()->inside(widget,"widget_add_food").performClick());
    Activity editor=waitForMonitorWithTimeout(monitor,6000);removeMonitor(monitor);
    if(editor==null)throw new AssertionError("Food picker did not open");Thread.sleep(1200);
    final View root=editor.getWindow().getDecorView();
    if(labeled(root,"Гречка QA",false)==null)throw new AssertionError("Saved meal missing: "+text(root));
    runOnMainSync(()->labeled(root,"Недавние",false).performClick());
    if(labeled(root,"Курица QA",false)==null)throw new AssertionError("Recent meal missing");
    runOnMainSync(()->{labeled(root,"Мои блюда",false).performClick();labeled(root,"Гречка QA",false).performClick();});
    runOnMainSync(()->((EditText)labeled(root,"Вес порции",true)).setText("300"));
    if(labeled(root,"330",false)==null)throw new AssertionError("Meal calories did not scale");
    runOnMainSync(()->labeled(root,"+ Добавить",false).performClick());Thread.sleep(1200);
    if(!editor.isFinishing()&&!editor.isDestroyed())throw new AssertionError("Meal not committed: "+text(root));
  }
  @Override public void onCreate(Bundle args){super.onCreate(args);exerciseMeals=args!=null&&"true".equals(args.getString("exerciseMeals"));if(args!=null){dayWidth=Integer.parseInt(args.getString("dayWidth","300"));dayHeight=Integer.parseInt(args.getString("dayHeight","400"));appearance=args.getString("appearance");testNow="true".equals(args.getString("testNow"));shortOnly="true".equals(args.getString("shortOnly"));visualOnly=shortOnly||"true".equals(args.getString("visualOnly"));expectedFixed="true".equals(args.getString("expectedFixed"));}start();}
  @Override public void onStart(){
    Bundle result=new Bundle();Activity activity=null;AppWidgetHost host=null;int outcome=Activity.RESULT_CANCELED;
    try{
      getUiAutomation().adoptShellPermissionIdentity("android.permission.START_ACTIVITIES_FROM_BACKGROUND");
      try{activity=startActivitySync(new Intent().setClassName(getTargetContext().getPackageName(),"local.lifeos.client.MainActivity").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));}
      finally{getUiAutomation().dropShellPermissionIdentity();}
      Thread.sleep(1500);
      Context context=getTargetContext();AppWidgetManager manager=AppWidgetManager.getInstance(context);
      if("light".equals(appearance)||"dark".equals(appearance))context.getSharedPreferences("orvim_widgets",Context.MODE_PRIVATE).edit().putString("appearance",appearance).commit();
      host=new AppWidgetHost(context,38124);host.deleteHost();host.startListening();int passed=0;StringBuilder errors=new StringBuilder();
      for(boolean compat:visualOnly?new boolean[]{false}:new boolean[]{false,true})for(String suffix:visualOnly?new String[]{"Day"}:new String[]{"Day","Thought","Food"}){
        int id=host.allocateAppWidgetId();ComponentName component=new ComponentName(context.getPackageName(),"local.lifeos.client.Orvim"+suffix+"Widget");
        if(!manager.bindAppWidgetIdIfAllowed(id,component))throw new AssertionError("Cannot bind "+component);
        final Activity owner=activity;final AppWidgetHost widgetHost=host;
        final AppWidgetHostView[] view=new AppWidgetHostView[1];
        final int width=suffix.equals("Day")?dayWidth:suffix.equals("Food")?150:180;
        final int height=suffix.equals("Day")?dayHeight:suffix.equals("Food")?150:64;
        runOnMainSync(()->{
          Context hostContext=compat?owner:new ContextThemeWrapper(context,android.R.style.Theme_DeviceDefault_DayNight);
          view[0]=widgetHost.createView(hostContext,id,manager.getAppWidgetInfo(id));
          view[0].updateAppWidgetSize(null,width,height,width,height);owner.setContentView(view[0]);
          float scale=context.getResources().getDisplayMetrics().density;owner.getWindow().setLayout((int)(width*scale),(int)(height*scale));
        });
        context.sendBroadcast(new Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE).setComponent(component).putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS,new int[]{id}));
        Thread.sleep(4000);
        if(visualOnly&&!shortOnly)visualChecks(view[0]);
        if(shortOnly)shortChecks(view[0]);
        runOnMainSync(()->{
          try{Bitmap bitmap=Bitmap.createBitmap(Math.max(1,view[0].getWidth()),Math.max(1,view[0].getHeight()),Bitmap.Config.ARGB_8888);view[0].draw(new Canvas(bitmap));
            File folder=context.getExternalFilesDir("widget-release-qa");folder.mkdirs();try(FileOutputStream stream=new FileOutputStream(new File(folder,suffix+"-"+compat+".png"))){bitmap.compress(Bitmap.CompressFormat.PNG,100,stream);}}
          catch(Exception e){throw new RuntimeException(e);}
        });
        if(inside(view[0],"widget_title")==null)errors.append(suffix+" compat="+compat+": "+text(view[0])+"\n");
        if(text(view[0]).contains("Couldn't add widget"))errors.append(suffix+" compat="+compat+": row inflation failed\n");
        if(exerciseMeals&&suffix.equals("Day")){runOnMainSync(()->inside(view[0],"widget_now").performClick());Thread.sleep(3000);if(inside(inside(view[0],"widget_timeline_list"),"widget_task_check")==null)errors.append("Timeline task cards missing after Now compat="+compat+"\n");}
        if(suffix.equals("Day")){View list=inside(view[0],"widget_timeline_list");if(!(list instanceof ListView)||(((ListView)list).getCount()<7 || ((ListView)list).getCount()>175))errors.append("Hours not loaded compat="+compat+": "+text(view[0])+"\n");}
        if(exerciseMeals&&suffix.equals("Day")&&!compat)scheduleChecks(view[0]);
        if(testNow&&suffix.equals("Day"))nowChecks(view[0]);
        if(exerciseMeals&&suffix.equals("Food")&&!compat)foodPicker(view[0]);
        host.deleteAppWidgetId(id);passed++;
      }
      if(errors.length()>0)throw new AssertionError(errors.toString());
      result.putString("stream","OK: "+passed+" packaged widget hosts\n");outcome=Activity.RESULT_OK;
    }catch(Throwable failure){StringWriter trace=new StringWriter();failure.printStackTrace(new PrintWriter(trace));result.putString("stream",trace.toString());}
    finally{if(host!=null){host.stopListening();host.deleteHost();}if(activity!=null){final Activity owner=activity;runOnMainSync(owner::finish);}}
    finish(outcome,result);
  }
}
