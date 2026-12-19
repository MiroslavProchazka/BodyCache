package app.bodycache.rest

import android.app.*
import android.content.*
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream

class RestModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BodyCacheAndroid")

    Function("rest") { deadline: Double ->
      val context = requireNotNull(appContext.reactContext).applicationContext
      Rest.schedule(context, deadline.toLong())
    }

    // Read only a user-selected content URI. No shared storage permission or
    // unencrypted backup copy in app cache, even when the file is too big.
    AsyncFunction("readBackup") { source: String, limit: Int ->
      val uri = Uri.parse(source)
      require(uri.scheme == ContentResolver.SCHEME_CONTENT)
      require(limit in 1..16 * 1024 * 1024)
      val resolver = requireNotNull(appContext.reactContext).contentResolver
      requireNotNull(resolver.openInputStream(uri)).use { input ->
        val output = ByteArrayOutputStream()
        val block = ByteArray(16384)
        while (true) {
          val n = input.read(block)
          if (n < 0) break
          require(output.size() + n <= limit)
          output.write(block, 0, n)
        }
        output.toString("UTF-8")
      }
    }
  }
}

class RestReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    Rest.finish(context, intent.getLongExtra("until", 0))
  }
}

private object Rest {
  private const val ID = 711
  private const val TIMER = "rest-timer"
  private const val DONE = "rest-finished"
  private val handler = Handler(Looper.getMainLooper())
  private var callback: Runnable? = null
  private fun prefs(c: Context) = c.getSharedPreferences("rest", Context.MODE_PRIVATE)
  private fun alarm(c: Context, until: Long) = PendingIntent.getBroadcast(c, ID,
    Intent(c, RestReceiver::class.java).putExtra("until", until),
    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
  private fun description(c: Context, channel: String): Notification.Builder {
    val launch = requireNotNull(c.packageManager.getLaunchIntentForPackage(c.packageName))
    val tap = PendingIntent.getActivity(c, ID, launch, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(c, channel) else Notification.Builder(c)
    return b.setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentIntent(tap)
      .setVisibility(Notification.VISIBILITY_PUBLIC).setCategory(Notification.CATEGORY_STOPWATCH)
  }

  @Synchronized fun schedule(c: Context, until: Long) {
    val nm = requireNotNull(c.getSystemService(NotificationManager::class.java))
    val am = requireNotNull(c.getSystemService(AlarmManager::class.java))
    callback?.let { handler.removeCallbacks(it) }
    callback = null
    prefs(c).edit().remove("until").apply()
    am.cancel(alarm(c, 0))
    nm.cancel(ID)
    val delay = until - System.currentTimeMillis()
    if (delay <= 0 || !nm.areNotificationsEnabled()) return
    if (Build.VERSION.SDK_INT >= 26) {
      nm.createNotificationChannel(NotificationChannel(TIMER, "Rest countdown", NotificationManager.IMPORTANCE_DEFAULT).apply {
        setSound(null, null)
        enableVibration(false)
      })
      nm.createNotificationChannel(NotificationChannel(DONE, "Rest complete", NotificationManager.IMPORTANCE_HIGH).apply { enableVibration(true) })
    }
    val b = description(c, TIMER).setContentTitle("Rest timer").setOngoing(true)
      .setShowWhen(true).setWhen(until).setUsesChronometer(true).setChronometerCountDown(true)
    if (Build.VERSION.SDK_INT >= 26) b.setTimeoutAfter(delay)
    else b.setPriority(Notification.PRIORITY_DEFAULT)
    prefs(c).edit().putLong("until", until).apply()
    nm.notify(ID, b.build())
    // The system renders seconds without keeping JS or the screen awake.
    // Inexact backup for process death. No exact-alarm permission required.
    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, until, alarm(c, until))
    callback = Runnable { finish(c, until) }.also { handler.postDelayed(it, delay) }
  }

  @Synchronized fun finish(c: Context, until: Long) {
    if (until <= 0 || prefs(c).getLong("until", 0) != until) return
    prefs(c).edit().remove("until").apply()
    c.getSystemService(AlarmManager::class.java)?.cancel(alarm(c,0))
    val nm = requireNotNull(c.getSystemService(NotificationManager::class.java))
    nm.cancel(ID)
    if (System.currentTimeMillis() - until > 60000 || !nm.areNotificationsEnabled()) return
    val b = description(c, DONE).setContentTitle("Rest complete").setAutoCancel(true)
    if (Build.VERSION.SDK_INT >= 26) b.setTimeoutAfter(60000)
    else b.setDefaults(Notification.DEFAULT_ALL)
    runCatching { nm.notify(ID, b.build()) }
  }
}
