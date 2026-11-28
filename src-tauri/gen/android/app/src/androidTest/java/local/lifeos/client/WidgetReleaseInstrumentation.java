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
  private View inside(View root,String name){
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
    if(description.equals(String.valueOf(root.getContentDescription())))return root;
    if(root instanceof ViewGroup)for(int i=0;i<((ViewGroup)root).getChildCount();i++){View found=described(((ViewGroup)root).getChildAt(i),description);if(found!=null)return found;}return null;
  }
  private android.view.accessibility.AccessibilityNodeInfo nodeText(android.view.accessibility.AccessibilityNodeInfo root,String text){
    if(root==null)return null;if(root.isVisibleToUser()&&text.equals(String.valueOf(root.getText())))return root;
    for(int i=0;i<root.getChildCount();i++){android.view.accessibility.AccessibilityNodeInfo found=nodeText(root.getChild(i),text);if(found!=null)return found;}return null;
  }
  private void scheduleChecks(View widget)throws Exception{
    runOnMainSync(()->inside(widget,"widget_now").performClick());Thread.sleep(2500);
    View timeline=inside(widget,"widget_timeline_list");
    if(inside(timeline,"widget_now_line")==null)throw new AssertionError("Now did not reveal current time: "+text(timeline));
    View check=inside(timeline,"widget_task_check");if(check==null)throw new AssertionError("No task checkbox in timeline");
    String previous=String.valueOf(check.getContentDescription());
    String next=previous.startsWith("Выполнить: ")?previous.replace("Выполнить: ","Вернуть: "):previous.replace("Вернуть: ","Выполнить: ");
    runOnMainSync(()->check.performClick());Thread.sleep(3000);
    View checked=described(inside(widget,"widget_timeline_list"),next);
    if(checked==null)throw new AssertionError("Timeline completion did not change from "+previous+"; visible: "+text(widget));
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
    runOnMainSync(()->inside(widget,"widget_now").performClick());Thread.sleep(2500);
    if(inside(inside(widget,"widget_timeline_list"),"widget_now_line")==null)throw new AssertionError("Now did not return from selected date");
    runOnMainSync(()->((ListView)inside(widget,"widget_timeline_list")).setSelection(0));Thread.sleep(1200);
    if(inside(inside(widget,"widget_timeline_list"),"widget_schedule_date")==null)throw new AssertionError("Adjacent days did not scroll");
    runOnMainSync(()->inside(widget,"widget_now").performClick());Thread.sleep(4000);
    if(inside(inside(widget,"widget_timeline_list"),"widget_now_line")==null)throw new AssertionError("Now did not return after scrolling: "+text(widget));
    ActivityMonitor editMonitor=addMonitor("local.lifeos.client.OrvimWidgetCaptureActivity",null,false);
    View grip=inside(inside(widget,"widget_timeline_list"),"widget_schedule_grip");if(grip==null)throw new AssertionError("Time handle not visible: "+text(widget));
    runOnMainSync(()->grip.performClick());
    Activity edit=waitForMonitorWithTimeout(editMonitor,6000);removeMonitor(editMonitor);
    if(edit==null)throw new AssertionError("Time handle did not open editor");Thread.sleep(600);
    runOnMainSync(()->((EditText)described(edit.getWindow().getDecorView(),"Длительность")).setText("150"));
    runOnMainSync(()->labeled(edit.getWindow().getDecorView(),"Сохранить",false).performClick());
    for(int attempt=0;attempt<25&&!edit.isFinishing()&&!edit.isDestroyed();attempt++)Thread.sleep(200);
    if(!edit.isFinishing()&&!edit.isDestroyed())throw new AssertionError("Schedule edit not saved: "+text(edit.getWindow().getDecorView()));
  }
  private void foodPicker(View widget)throws Exception{
    ActivityMonitor monitor=addMonitor("local.lifeos.client.OrvimWidgetCaptureActivity",null,false);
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
  @Override public void onCreate(Bundle args){super.onCreate(args);exerciseMeals=args!=null&&"true".equals(args.getString("exerciseMeals"));start();}
  @Override public void onStart(){
    Bundle result=new Bundle();Activity activity=null;AppWidgetHost host=null;int outcome=Activity.RESULT_CANCELED;
    try{
      getUiAutomation().adoptShellPermissionIdentity("android.permission.START_ACTIVITIES_FROM_BACKGROUND");
      try{activity=startActivitySync(new Intent().setClassName(getTargetContext().getPackageName(),"local.lifeos.client.MainActivity").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));}
      finally{getUiAutomation().dropShellPermissionIdentity();}
      Thread.sleep(1500);
      Context context=getTargetContext();AppWidgetManager manager=AppWidgetManager.getInstance(context);
      host=new AppWidgetHost(context,38124);host.deleteHost();host.startListening();int passed=0;StringBuilder errors=new StringBuilder();
      for(boolean compat:new boolean[]{false,true})for(String suffix:new String[]{"Day","Thought","Food"}){
        int id=host.allocateAppWidgetId();ComponentName component=new ComponentName(context.getPackageName(),"local.lifeos.client.Orvim"+suffix+"Widget");
        if(!manager.bindAppWidgetIdIfAllowed(id,component))throw new AssertionError("Cannot bind "+component);
        final Activity owner=activity;final AppWidgetHost widgetHost=host;
        final AppWidgetHostView[] view=new AppWidgetHostView[1];
        final int width=suffix.equals("Day")?300:suffix.equals("Food")?150:180;
        final int height=suffix.equals("Day")?400:suffix.equals("Food")?150:64;
        runOnMainSync(()->{
          Context hostContext=compat?owner:new ContextThemeWrapper(context,android.R.style.Theme_DeviceDefault_DayNight);
          view[0]=widgetHost.createView(hostContext,id,manager.getAppWidgetInfo(id));
          view[0].updateAppWidgetSize(null,width,height,width,height);owner.setContentView(view[0]);
          float scale=context.getResources().getDisplayMetrics().density;owner.getWindow().setLayout((int)(width*scale),(int)(height*scale));
        });
        context.sendBroadcast(new Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE).setComponent(component).putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS,new int[]{id}));
        Thread.sleep(4000);
        runOnMainSync(()->{
          try{Bitmap bitmap=Bitmap.createBitmap(Math.max(1,view[0].getWidth()),Math.max(1,view[0].getHeight()),Bitmap.Config.ARGB_8888);view[0].draw(new Canvas(bitmap));
            File folder=context.getExternalFilesDir("widget-release-qa");folder.mkdirs();try(FileOutputStream stream=new FileOutputStream(new File(folder,suffix+"-"+compat+".png"))){bitmap.compress(Bitmap.CompressFormat.PNG,100,stream);}}
          catch(Exception e){throw new RuntimeException(e);}
        });
        if(inside(view[0],"widget_title")==null)errors.append(suffix+" compat="+compat+": "+text(view[0])+"\n");
        if(text(view[0]).contains("Couldn't add widget"))errors.append(suffix+" compat="+compat+": row inflation failed\n");
        if(exerciseMeals&&suffix.equals("Day")&&inside(inside(view[0],"widget_timeline_list"),"widget_task_check")==null)errors.append("Timeline task cards missing compat="+compat+"\n");
        if(suffix.equals("Day")){View list=inside(view[0],"widget_timeline_list");if(!(list instanceof ListView)||(((ListView)list).getCount()<7 || ((ListView)list).getCount()>168))errors.append("Hours not loaded compat="+compat+": "+text(view[0])+"\n");}
        if(exerciseMeals&&suffix.equals("Day")&&!compat)scheduleChecks(view[0]);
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
