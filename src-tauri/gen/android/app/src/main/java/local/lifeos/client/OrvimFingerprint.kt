package local.lifeos.client

import android.app.Activity
import android.content.Context
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.os.CancellationSignal
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.annotation.RequiresApi
import org.json.JSONObject
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Opens a password-protected backup on this phone with a fingerprint.
 * The backup password is encrypted with an Android Keystore key that only a
 * strong biometric can unlock. Adding a new fingerprint invalidates the key;
 * then the password has to be typed again. The backup file itself is
 * unchanged and still opens with its password anywhere.
 */
@RequiresApi(30)
class OrvimFingerprint(private val activity:Activity) {
  private val alias="orvim-backup-fingerprint"
  private val prefs=activity.getSharedPreferences("orvim_backup_fingerprint",Context.MODE_PRIVATE)
  private val limit=20

  fun status():JSONObject {
    val available=activity.getSystemService(BiometricManager::class.java)
        ?.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)==BiometricManager.BIOMETRIC_SUCCESS
    return JSONObject().put("available",available)
  }

  fun has(id:String):JSONObject =
    JSONObject().put("saved",status().optBoolean("available") && prefs.contains(key(id)) && keyStore().containsAlias(alias))

  fun forget():JSONObject {
    prefs.edit().clear().apply()
    runCatching{keyStore().deleteEntry(alias)}
    return JSONObject().put("forgotten",true)
  }

  fun remember(id:String,password:String,en:Boolean,done:(JSONObject?,String?)->Unit) {
    require(password.length in 12..1024)
    if(!status().optBoolean("available"))throw IllegalStateException(
      if(en)"Add a fingerprint in Android settings first." else "Сначала добавьте отпечаток в настройках Android.")
    val cipher=try{
      Cipher.getInstance("AES/GCM/NoPadding").apply{init(Cipher.ENCRYPT_MODE,secret(true))}
    }catch(_:KeyPermanentlyInvalidatedException){
      forget()
      Cipher.getInstance("AES/GCM/NoPadding").apply{init(Cipher.ENCRYPT_MODE,secret(true))}
    }
    prompt(cipher,en,
      if(en)"Open this backup with a fingerprint" else "Открывать копию отпечатком",
      if(en)"Confirm to open this backup on this phone without typing the password." else "Подтвердите, чтобы на этом телефоне открывать копию без ввода пароля.",
    ){unlocked,error->
      if(unlocked==null){done(null,error);return@prompt}
      try{
        val data=unlocked.doFinal(password.toByteArray(Charsets.UTF_8))
        val entry=JSONObject().put("iv",b64(unlocked.iv)).put("data",b64(data)).put("at",System.currentTimeMillis())
        prefs.edit().putString(key(id),entry.toString()).apply()
        prune()
        done(JSONObject().put("saved",true),null)
      }catch(cause:Exception){done(null,cause.message)}
    }
  }

  fun open(id:String,en:Boolean,done:(JSONObject?,String?)->Unit) {
    val entry=JSONObject(prefs.getString(key(id),null) ?: throw IllegalStateException(
      if(en)"No fingerprint for this backup on this phone. Enter the password." else "Для этой копии отпечаток на этом телефоне не подключён. Введите пароль."))
    val cipher=try{
      Cipher.getInstance("AES/GCM/NoPadding").apply{
        init(Cipher.DECRYPT_MODE,secret(false,en),GCMParameterSpec(128,Base64.decode(entry.getString("iv"),Base64.NO_WRAP)))
      }
    }catch(_:KeyPermanentlyInvalidatedException){
      forget()
      throw IllegalStateException(if(en)"Fingerprints on this phone changed. Enter the backup password once; you can turn the fingerprint on again when saving a backup."
        else "Отпечатки на телефоне изменились. Введите пароль копии; отпечаток можно снова включить при сохранении копии.")
    }
    prompt(cipher,en,
      if(en)"Open backup" else "Открыть копию",
      if(en)"Touch the sensor to open the backup." else "Приложите палец, чтобы открыть копию.",
    ){unlocked,error->
      if(unlocked==null){done(null,error);return@prompt}
      try{
        val password=String(unlocked.doFinal(Base64.decode(entry.getString("data"),Base64.NO_WRAP)),Charsets.UTF_8)
        done(JSONObject().put("password",password),null)
      }catch(cause:Exception){done(null,cause.message)}
    }
  }

  private fun prompt(cipher:Cipher,en:Boolean,title:String,subtitle:String,done:(Cipher?,String?)->Unit) {
    if(!status().optBoolean("available"))throw IllegalStateException(
      if(en)"Add a fingerprint in Android settings first." else "Сначала добавьте отпечаток в настройках Android.")
    val prompt=BiometricPrompt.Builder(activity)
      .setTitle(title)
      .setSubtitle(subtitle)
      .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
      .setNegativeButton(if(en)"Cancel" else "Отмена",activity.mainExecutor){_,_->done(null,if(en)"Cancelled." else "Отменено.")}
      .build()
    prompt.authenticate(BiometricPrompt.CryptoObject(cipher),CancellationSignal(),activity.mainExecutor,object:BiometricPrompt.AuthenticationCallback(){
      override fun onAuthenticationSucceeded(result:BiometricPrompt.AuthenticationResult){done(result.cryptoObject?.cipher,null)}
      override fun onAuthenticationError(code:Int,message:CharSequence){
        done(null,if(code==BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED||code==BiometricPrompt.BIOMETRIC_ERROR_CANCELED)(if(en)"Cancelled." else "Отменено.") else message.toString())
      }
    })
  }

  private fun secret(create:Boolean,en:Boolean=false):SecretKey {
    val store=keyStore()
    if(!store.containsAlias(alias)){
      check(create){if(en)"Fingerprint is not turned on." else "Отпечаток не подключён."}
      KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore").apply{
        init(KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
          .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
          .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
          .setUserAuthenticationRequired(true)
          .setUserAuthenticationParameters(0,KeyProperties.AUTH_BIOMETRIC_STRONG)
          .setInvalidatedByBiometricEnrollment(true)
          .build())
        generateKey()
      }
    }
    return store.getKey(alias,null) as SecretKey
  }
  private fun keyStore()=KeyStore.getInstance("AndroidKeyStore").apply{load(null)}
  private fun key(id:String):String {
    require(id.length in 16..128 && id.all{it.isLetterOrDigit()||it in "+/=_-"})
    return "copy-$id"
  }
  private fun b64(bytes:ByteArray)=Base64.encodeToString(bytes,Base64.NO_WRAP)
  private fun prune() {
    val entries=prefs.all.keys.filter{it.startsWith("copy-")}
      .sortedByDescending{runCatching{JSONObject(prefs.getString(it,"{}")!!).optLong("at")}.getOrDefault(0L)}
    if(entries.size>limit)prefs.edit().apply{entries.drop(limit).forEach{remove(it)}}.apply()
  }
}
