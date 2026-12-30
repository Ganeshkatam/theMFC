package `in`.grkone.mfc.rider.push

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.RingtoneManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import `in`.grkone.mfc.rider.MainActivity
import `in`.grkone.mfc.rider.R
import `in`.grkone.mfc.rider.data.RiderApiClient
import `in`.grkone.mfc.rider.data.SessionStore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/**
 * Native Firebase Cloud Messaging service that wakes up even when the MFC Rider app is closed,
 * displays high-priority assignment alerts, and syncs refreshed FCM tokens to the backend.
 */
class MfcFirebaseMessagingService : FirebaseMessagingService() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        val store = SessionStore(applicationContext)
        store.savePushToken(token)
        if (!store.getToken().isNullOrBlank()) {
            val api = RiderApiClient(store)
            serviceScope.launch {
                runCatching { api.registerPushToken(token) }
            }
        }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        ensureChannel(applicationContext)

        val title = message.notification?.title
            ?: message.data["title"]
            ?: "New MFC Delivery Assignment"
        val body = message.notification?.body
            ?: message.data["body"]
            ?: "Open MFC Rider to review and accept the order."

        showAssignmentNotification(applicationContext, title, body)

        // Notify active foreground UI to refresh and present an in-app alert banner/chime
        sendBroadcast(
            Intent(ACTION_DELIVERY_UPDATED)
                .setPackage(packageName)
                .putExtra(EXTRA_TITLE, title)
                .putExtra(EXTRA_BODY, body)
        )
    }

    companion object {
        const val CHANNEL_ID = "mfc_rider_assignments"
        const val ACTION_DELIVERY_UPDATED = "in.grkone.mfc.rider.DELIVERY_UPDATED"
        const val EXTRA_TITLE = "title"
        const val EXTRA_BODY = "body"

        fun ensureChannel(context: Context) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val existing = manager.getNotificationChannel(CHANNEL_ID)
            if (existing != null) return

            val channel = NotificationChannel(
                CHANNEL_ID,
                "Delivery Assignments",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "High-priority alerts for new and updated MFC delivery orders."
                enableVibration(true)
                setSound(
                    RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
                    null
                )
            }
            manager.createNotificationChannel(channel)
        }

        private fun showAssignmentNotification(context: Context, title: String, body: String) {
            val intent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val pendingIntent = PendingIntent.getActivity(
                context,
                0,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val notification = NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setColor(ContextCompat.getColor(context, R.color.mfc_saffron))
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)
                .build()

            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            manager.notify((System.currentTimeMillis() and 0x7FFFFFFF).toInt(), notification)
        }
    }
}
