package `in`.grkone.mfc.rider.location

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import `in`.grkone.mfc.rider.MainActivity
import `in`.grkone.mfc.rider.R
import `in`.grkone.mfc.rider.data.RiderApiClient
import `in`.grkone.mfc.rider.data.SessionStore
import `in`.grkone.mfc.rider.data.isAccountRevocationError
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

/**
 * Android-compliant foreground location & heartbeat service used ONLY while the rider
 * has an active delivery in ACCEPTED/PICKED_UP status. Shows a persistent notification
 * and stops automatically when deliveries finish, permission is lost, or access is revoked.
 */
class ActiveDeliveryTrackingService : Service() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private lateinit var sessionStore: SessionStore
    private lateinit var api: RiderApiClient
    private lateinit var tracker: RiderLocationTracker
    private var activeDeliveryIds: List<String> = emptyList()
    private var heartbeatJob: Job? = null
    private var foregroundStarted = false

    override fun onCreate() {
        super.onCreate()
        sessionStore = SessionStore(applicationContext)
        api = RiderApiClient(sessionStore)
        tracker = RiderLocationTracker(applicationContext) { fix ->
            onLocationFix(fix)
        }
        ensureChannel(applicationContext)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopTrackingAndSelf()
                return START_NOT_STICKY
            }
            ACTION_START, null -> {
                val ids = intent?.getStringArrayListExtra(EXTRA_DELIVERY_IDS)
                    ?.filter { it.isNotBlank() }
                    .orEmpty()
                if (ids.isEmpty() || sessionStore.getToken().isNullOrBlank() || !tracker.hasLocationPermission()) {
                    stopTrackingAndSelf()
                    return START_NOT_STICKY
                }
                activeDeliveryIds = ids
                val notification = buildNotification(ids.size)
                if (!foregroundStarted) {
                    val fgsType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
                    } else {
                        0
                    }
                    runCatching {
                        ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, fgsType)
                        foregroundStarted = true
                    }.onFailure {
                        stopTrackingAndSelf()
                        return START_NOT_STICKY
                    }
                } else {
                    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                    manager.notify(NOTIFICATION_ID, notification)
                }

                tracker.start()
                startHeartbeatLoopIfNeeded()
                return START_STICKY
            }
            else -> return START_NOT_STICKY
        }
    }

    private fun startHeartbeatLoopIfNeeded() {
        if (heartbeatJob?.isActive == true) return
        heartbeatJob = serviceScope.launch {
            while (isActive) {
                if (activeDeliveryIds.isEmpty() || sessionStore.getToken().isNullOrBlank()) {
                    stopTrackingAndSelf()
                    break
                }
                try {
                    api.sendHeartbeat(appState = "background")
                } catch (err: Exception) {
                    if (isAccountRevocationError(err)) {
                        handleRevocationBroadcast()
                        stopTrackingAndSelf()
                        break
                    }
                }
                delay(HEARTBEAT_INTERVAL_MS)
            }
        }
    }

    private fun onLocationFix(fix: RiderLocationFix) {
        val ids = activeDeliveryIds
        if (ids.isEmpty() || sessionStore.getToken().isNullOrBlank()) {
            stopTrackingAndSelf()
            return
        }
        serviceScope.launch {
            for (deliveryId in ids) {
                try {
                    api.updateDeliveryLocation(
                        deliveryId = deliveryId,
                        latitude = fix.latitude,
                        longitude = fix.longitude,
                        heading = fix.heading,
                        accuracyM = fix.accuracyM,
                    )
                } catch (err: Exception) {
                    if (isAccountRevocationError(err)) {
                        handleRevocationBroadcast()
                        stopTrackingAndSelf()
                        return@launch
                    }
                }
            }
        }
    }

    private fun handleRevocationBroadcast() {
        sessionStore.saveToken(null)
        sendBroadcast(Intent(ACTION_SESSION_REVOKED).setPackage(packageName))
    }

    private fun stopTrackingAndSelf() {
        heartbeatJob?.cancel()
        heartbeatJob = null
        activeDeliveryIds = emptyList()
        if (::tracker.isInitialized) tracker.stop()
        if (foregroundStarted) {
            foregroundStarted = false
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        }
        stopSelf()
    }

    override fun onDestroy() {
        heartbeatJob?.cancel()
        if (::tracker.isInitialized) tracker.stop()
        serviceScope.cancel()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun buildNotification(activeCount: Int): Notification {
        val openAppIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val contentIntent = PendingIntent.getActivity(
            this,
            101,
            openAppIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val subtitle = if (activeCount == 1) {
            "Sharing live location for 1 active delivery"
        } else {
            "Sharing live location for $activeCount active deliveries"
        }
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setColor(ContextCompat.getColor(this, R.color.mfc_saffron))
            .setContentTitle("MFC Rider · On Delivery")
            .setContentText(subtitle)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setContentIntent(contentIntent)
            .build()
    }

    companion object {
        const val CHANNEL_ID = "mfc_rider_active_tracking"
        const val NOTIFICATION_ID = 4201
        const val ACTION_START = "in.grkone.mfc.rider.tracking.START"
        const val ACTION_STOP = "in.grkone.mfc.rider.tracking.STOP"
        const val ACTION_SESSION_REVOKED = "in.grkone.mfc.rider.tracking.SESSION_REVOKED"
        const val EXTRA_DELIVERY_IDS = "delivery_ids"
        private const val HEARTBEAT_INTERVAL_MS = 30_000L

        fun ensureChannel(context: Context) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            if (manager.getNotificationChannel(CHANNEL_ID) != null) return
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Active Delivery Tracking",
                NotificationManager.IMPORTANCE_LOW,
            ).apply {
                description = "Shown only while sharing live GPS during an active MFC delivery."
                setShowBadge(false)
                enableVibration(false)
                setSound(null, null)
            }
            manager.createNotificationChannel(channel)
        }

        fun start(context: Context, deliveryIds: List<String>): Boolean {
            if (deliveryIds.isEmpty()) return false
            val intent = Intent(context, ActiveDeliveryTrackingService::class.java).apply {
                action = ACTION_START
                putStringArrayListExtra(EXTRA_DELIVERY_IDS, ArrayList(deliveryIds))
            }
            return runCatching {
                ContextCompat.startForegroundService(context, intent)
                true
            }.getOrDefault(false)
        }

        fun stop(context: Context) {
            runCatching {
                context.stopService(Intent(context, ActiveDeliveryTrackingService::class.java))
            }
        }
    }
}
