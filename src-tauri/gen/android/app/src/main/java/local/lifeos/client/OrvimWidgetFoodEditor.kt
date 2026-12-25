package local.lifeos.client

import android.app.Activity
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.text.InputFilter
import android.text.InputType
import android.text.Editable
import android.text.TextWatcher
import android.view.Gravity
import android.widget.*
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDateTime
import java.time.ZoneId

/** Editable meal drafts. AI fills these exact fields; nothing is saved implicitly. */
class OrvimWidgetFoodEditor(private val activity:Activity,private val content:LinearLayout,private val en:Boolean){
  private val theme=OrvimWidgetTheme.load(activity)
  private val controls=OrvimCaptureControls(activity,theme)
  private val tabButtons=linkedMapOf<String,Button>()
  private data class Meal(val view:LinearLayout,val name:EditText,val values:Map<String,EditText>,val remove:Button,val estimated:Boolean,val grams:EditText,val source:JSONObject?)
  private val meals=mutableListOf<Meal>()
  private val list=LinearLayout(activity).apply{orientation=LinearLayout.VERTICAL}
  private val status=TextView(activity)
  private val ai=button(t("Оценить с ИИ","Estimate with AI"))
  private val more=button(t("+ Ещё блюдо","+ Another meal"))
  private val save=button(t("+ Добавить","+ Add"))
  private var busy=false
  private val chooser=LinearLayout(activity).apply{orientation=LinearLayout.VERTICAL}
  private val editor=LinearLayout(activity).apply{orientation=LinearLayout.VERTICAL;visibility=android.view.View.GONE}
  private var selectedMoment=LocalDateTime.now().withSecond(0).withNano(0)
  private val date=button("")
  private val time=button("")
  private var projection=JSONObject()
  private var selectedTab="savedMeals"
  private val search=field(t("Найти блюдо","Find a meal"))
  private val choices=LinearLayout(activity).apply{orientation=LinearLayout.VERTICAL}
  private fun t(ru:String,english:String)=if(en)english else ru
  private fun dp(value:Int)=(value*activity.resources.displayMetrics.density).toInt()
  private fun color(id:Int)=theme.resourceColor(id)
  private fun button(text:String,accent:Boolean=false)=controls.button(text,accent)
  private fun field(hint:String,numeric:Boolean=false)=controls.field(hint,numeric).apply{
    filters=arrayOf(InputFilter.LengthFilter(if(numeric)8 else 1000))
  }
  private fun spaced(top:Int=12)=LinearLayout.LayoutParams(-1,-2).apply{topMargin=dp(top)}
  init{
    content.addView(chooser);content.addView(editor)
    val tabs=LinearLayout(activity).apply{setPadding(dp(4),dp(4),dp(4),dp(4));background=controls.background(theme.soft)}
    search.setSingleLine(true);search.inputType=InputType.TYPE_CLASS_TEXT;search.imeOptions=android.view.inputmethod.EditorInfo.IME_ACTION_SEARCH
    for((key,title)in listOf("savedMeals" to t("Мои блюда","My meals"),"recentMeals" to t("Недавние","Recent"))){
      val tab=button(title).apply{setOnClickListener{selectedTab=key;renderChoices()}}
      tabButtons[key]=tab
      tabs.addView(tab,LinearLayout.LayoutParams(0,-2,1f).apply{if(key=="recentMeals")marginStart=dp(4)})
    }
    chooser.addView(tabs,spaced(8));chooser.addView(search,spaced())
    // Above the meals: under a long list nobody finds it.
    chooser.addView(button(t("+ Ввести вручную","+ Enter manually"),true).apply{setOnClickListener{if(meals.isEmpty())addMeal();showEditor()}},spaced(8))
    chooser.addView(choices,spaced(4))
    search.addTextChangedListener(object:TextWatcher{
      override fun beforeTextChanged(s:CharSequence?,start:Int,count:Int,after:Int){}
      override fun onTextChanged(s:CharSequence?,start:Int,before:Int,count:Int){renderChoices()}
      override fun afterTextChanged(s:Editable?){}
    })
    editor.addView(button(t("‹ К списку блюд","‹ Back to meals")).apply{setOnClickListener{editor.visibility=android.view.View.GONE;chooser.visibility=android.view.View.VISIBLE}},spaced(8))
    editor.addView(ai,spaced(8))
    val moment=LinearLayout(activity)
    showMoment()
    date.setOnClickListener{OrvimPickers.date(activity,selectedMoment.toLocalDate()){selectedMoment=it.atTime(selectedMoment.toLocalTime());showMoment()}.show()}
    time.setOnClickListener{OrvimPickers.time(activity,selectedMoment.hour,selectedMoment.minute){h,m->selectedMoment=selectedMoment.withHour(h).withMinute(m);showMoment()}.show()}
    moment.addView(date,LinearLayout.LayoutParams(0,-2,1f));moment.addView(time,LinearLayout.LayoutParams(0,-2,1f).apply{marginStart=dp(8)})
    editor.addView(moment,spaced());editor.addView(list)
    editor.addView(more,spaced(8))
    status.textSize=12f;status.setTextColor(color(R.color.widget_muted));status.setPadding(0,dp(8),0,dp(8));editor.addView(status)
    controls.style(save,accent=true);editor.addView(save,spaced(4))
    more.setOnClickListener{if(meals.size<20)addMeal()else status.text=t("До 20 блюд за одно добавление","Up to 20 meals per entry")}
    ai.setOnClickListener{estimate()}
    save.setOnClickListener{commit()}
    Thread{try{val data=OrvimWidgets.read(activity);activity.runOnUiThread{if(alive()){projection=data;renderChoices()}}}catch(cause:Exception){activity.runOnUiThread{if(alive()){renderChoices();status.text=t("Не удалось прочитать блюда. Повторите.","Couldn't load meals. Try again.")}}}}.start()
  }
  private fun showMoment(){
    date.text=OrvimWidgetLanguage.date(activity,selectedMoment.toLocalDate());time.text=OrvimTimeText.clock(activity,selectedMoment.hour*60+selectedMoment.minute)
  }
  /** Everything typed here, as it is: Android may stop Orvim behind another app. Null while nothing is typed. */
  fun draft():String?{
    if(meals.all{meal->meal.name.text.isBlank() && meal.grams.text.isBlank() && meal.values.values.all{it.text.isBlank()}})return null
    val rows=JSONArray()
    for(meal in meals){
      val values=JSONObject()
      for((key,input)in meal.values)values.put(key,input.text.toString())
      rows.put(JSONObject().put("source",meal.source ?: JSONObject.NULL).put("name",meal.name.text.toString()).put("grams",meal.grams.text.toString()).put("values",values))
    }
    return JSONObject().put("editing",editor.visibility==android.view.View.VISIBLE).put("moment",selectedMoment.toString()).put("meals",rows).toString()
  }
  fun restore(raw:String?){
    val draft=raw?.let{runCatching{JSONObject(it)}.getOrNull()} ?: return
    selectedMoment=LocalDateTime.parse(draft.getString("moment"));showMoment()
    val rows=draft.getJSONArray("meals")
    for(i in 0 until rows.length()){
      val row=rows.getJSONObject(i)
      addMeal(row.optJSONObject("source"))
      val meal=meals.last()
      meal.name.setText(row.getString("name"))
      // The weight goes first: it fills in the other numbers by itself.
      meal.grams.setText(row.getString("grams"))
      val values=row.getJSONObject("values")
      for((key,input)in meal.values)input.setText(values.getString(key))
    }
    if(draft.getBoolean("editing"))showEditor()
  }
  private fun showEditor(){chooser.visibility=android.view.View.GONE;editor.visibility=android.view.View.VISIBLE}
  private fun renderChoices(){
    for((key,tab)in tabButtons){tab.isSelected=key==selectedTab;controls.style(tab,accent=key!=selectedTab);tab.setTypeface(null,if(key==selectedTab)android.graphics.Typeface.BOLD else android.graphics.Typeface.NORMAL)}
    choices.removeAllViews()
    val rows=projection.optJSONArray(selectedTab)
    var count=0
    if(rows!=null)for(i in 0 until rows.length()){
      val row=rows.getJSONObject(i);val name=row.optString("name")
      if(!name.contains(search.text.toString().trim(),ignoreCase=true))continue
      val title=name+"\n"+format(row.optDouble("calories"))+t(" ккал"," kcal")
      choices.addView(button(title).apply{
        gravity=Gravity.START or Gravity.CENTER_VERTICAL;setTypeface(null,android.graphics.Typeface.NORMAL)
        val label=android.text.SpannableString(title)
        label.setSpan(android.text.style.ForegroundColorSpan(theme.muted),name.length+1,title.length,0)
        label.setSpan(android.text.style.RelativeSizeSpan(0.88f),name.length+1,title.length,0)
        text=label
        setOnClickListener{
        if(meals.size>=20)return@setOnClickListener
        addMeal(JSONObject(row.toString()).put("text",name));showEditor()
      }},LinearLayout.LayoutParams(-1,-2).apply{topMargin=dp(8)})
      count++
    }
    val searching=search.text.toString().isNotBlank() && (rows?.length() ?: 0)>0
    if(count==0)choices.addView(TextView(activity).apply{text=if(searching)t("Ничего не найдено. Измените запрос или введите вручную.","Nothing found. Change the search or enter manually.") else t("Блюд пока нет. Откройте Orvim для обновления списка или введите вручную.","No meals yet. Open Orvim to refresh or enter manually.");setTextColor(theme.muted);setPadding(0,dp(12),0,dp(12))})
  }
  private fun addMeal(data:JSONObject?=null){
    val card=LinearLayout(activity).apply{orientation=LinearLayout.VERTICAL;setPadding(0,dp(6),0,dp(10))}
    val head=LinearLayout(activity).apply{gravity=Gravity.CENTER_VERTICAL}
    val name=field(t("Что вы съели?","What did you eat?"))
    name.setText(data?.optString("text") ?: "")
    val remove=button("×").apply{contentDescription=t("Удалить блюдо","Remove meal")}
    head.addView(name,LinearLayout.LayoutParams(0,-2,1f));head.addView(remove,LinearLayout.LayoutParams(dp(48),dp(48)).apply{marginStart=dp(6)})
    card.addView(head)
    val labels=linkedMapOf("calories" to t("Калории, ккал","Calories, kcal"),"protein" to t("Белки, г","Protein, g"),"fat" to t("Жиры, г","Fat, g"),"carbs" to t("Углеводы, г","Carbs, g"))
    val fields=linkedMapOf<String,EditText>()
    for(pair in labels.entries.chunked(2)){
      val line=LinearLayout(activity)
      pair.forEachIndexed{index,entry->
        val input=field("0",true).apply{contentDescription=entry.value}
        if(data?.has(entry.key)==true)input.setText(format(data.getDouble(entry.key)))
        fields[entry.key]=input
        val group=LinearLayout(activity).apply{orientation=LinearLayout.VERTICAL}
        group.addView(TextView(activity).apply{text=entry.value;textSize=12f;setTextColor(color(R.color.widget_muted));setPadding(dp(2),0,0,dp(4))})
        group.addView(input,LinearLayout.LayoutParams(-1,-2))
        line.addView(group,LinearLayout.LayoutParams(0,-2,1f).apply{if(index>0)marginStart=dp(8)})
      }
      card.addView(line,LinearLayout.LayoutParams(-1,-2).apply{topMargin=dp(8)})
    }
    val portion=t("Вес порции, г · по желанию","Portion weight, g · optional")
    val grams=field("0",true).apply{contentDescription=portion}
    if(data?.has("grams")==true)grams.setText(format(data.getDouble("grams")))
    // Same visible label as the nutrient fields: a hint alone vanishes once filled.
    card.addView(TextView(activity).apply{text=portion;textSize=12f;setTextColor(color(R.color.widget_muted));setPadding(dp(2),0,0,dp(4))},spaced(8))
    card.addView(grams,LinearLayout.LayoutParams(-1,-2))
    val baseGrams=data?.optDouble("grams",0.0) ?: 0.0
    if(baseGrams>0)grams.addTextChangedListener(object:TextWatcher{
      override fun beforeTextChanged(s:CharSequence?,start:Int,count:Int,after:Int){}
      override fun onTextChanged(s:CharSequence?,start:Int,before:Int,count:Int){
        val weight=s.toString().replace(',','.').toDoubleOrNull() ?: return
        if(weight>0 && weight<=10000)for((key,input)in fields)input.setText(format(kotlin.math.round(data!!.optDouble(key)*weight/baseGrams*100)/100))
      }
      override fun afterTextChanged(s:Editable?){}
    })
    val meal=Meal(card,name,fields,remove,data?.optBoolean("estimated",true) ?: false,grams,data)
    meals.add(meal);list.addView(card)
    remove.setOnClickListener{if(!busy){list.removeView(card);meals.remove(meal);save.isEnabled=meals.isNotEmpty()}}
    if(!busy)save.isEnabled=true
  }
  private fun format(value:Double)=if(value%1.0==0.0)value.toLong().toString()else value.toString()
  private fun setBusy(value:Boolean){
    busy=value;ai.isEnabled=!value;more.isEnabled=!value;save.isEnabled=!value && meals.isNotEmpty()
    for(meal in meals){meal.name.isEnabled=!value;meal.remove.isEnabled=!value;meal.grams.isEnabled=!value;meal.values.values.forEach{it.isEnabled=!value}}
  }
  private fun alive()=!activity.isFinishing && !activity.isDestroyed
  private fun estimate(){
    if(busy)return
    val description=meals.map{it.name.text.toString().trim()}.filter{it.isNotEmpty()}.joinToString("\n")
    if(description.isEmpty()){status.text=t("Сначала опишите еду и порции","Describe your food and portions first");return}
    if(description.length>10000){status.text=t("Сократите описание еды","Shorten the food description");return}
    setBusy(true);status.text=t("ИИ рассчитывает КБЖУ…","AI is estimating nutrition…")
    Thread{
      try{
        val result=OrvimWidgetNutrition.estimate(activity,description)
        activity.runOnUiThread{if(alive()){
          applyEstimate(result)
          status.text=t("Примерная оценка. Все поля можно исправить, лишние блюда — удалить.","Estimated. Edit any field or remove unwanted meals.")
          setBusy(false)
        }}
      }catch(cause:Exception){activity.runOnUiThread{if(alive()){setBusy(false);status.text=cause.message?.let{OrvimWidgetLanguage.message(activity,it)} ?: t("Не удалось оценить. Заполните вручную.","Could not estimate. Fill in manually.")}}}
    }.start()
  }
  internal fun applyEstimate(result:List<JSONObject>){
    meals.clear();list.removeAllViews();result.forEach{addMeal(it)}
  }
  private fun commit(){
    if(busy || meals.isEmpty())return
    val at=selectedMoment.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
    val date=selectedMoment.minusMinutes(projection.optLong("dayStartMinutes")).toLocalDate().toString()
    val rows=mutableListOf<JSONObject>()
    for(meal in meals){
      val name=meal.name.text.toString().trim()
      if(name.isEmpty() || name.length>180){meal.name.error=t("Название: от 1 до 180 символов","Use 1 to 180 characters");return}
      val row=JSONObject().put("action","food").put("text",name).put("date",date).put("at",at).put("estimated",meal.estimated)
      val gramsText=meal.grams.text.toString().trim()
      if(gramsText.isNotEmpty()){
        val grams=gramsText.replace(',','.').toDoubleOrNull()
        if(grams==null || !grams.isFinite() || grams !in 0.1..10000.0){meal.grams.error=t("Вес от 0,1 до 10000 г","Weight from 0.1 to 10000 g");return}
        row.put("grams",grams)
      }
      for((key,input)in meal.values){
        val text=input.text.toString().trim()
        if(text.isEmpty() && key!="calories")continue
        val number=text.replace(',','.').toDoubleOrNull()
        val limit=if(key=="calories")10000 else 1000
        if(number==null || !number.isFinite() || number<0 || number>limit){input.error=t("Число от 0 до $limit","Enter a number from 0 to $limit");return}
        row.put(key,number)
      }
      rows.add(row)
    }
    setBusy(true)
    Thread{try{
      OrvimWidgets.enqueue(activity.applicationContext,rows){OrvimWidgets.keepDraft(activity.applicationContext,"food",null);activity.runOnUiThread{if(alive()){Toast.makeText(activity,t("Сохранено","Saved"),Toast.LENGTH_SHORT).show();activity.finish()}}}
    }catch(cause:Exception){activity.runOnUiThread{if(alive()){setBusy(false);status.text=cause.message?.let{OrvimWidgetLanguage.message(activity,it)} ?: t("Не сохранено. Повторите.","Not saved. Try again.")}}}}.start()
  }
}
