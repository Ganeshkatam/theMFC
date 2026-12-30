package `in`.grkone.mfc.rider.ui

import android.app.Application
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.Uri
import android.util.Base64
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import com.google.firebase.messaging.FirebaseMessaging
import `in`.grkone.mfc.rider.BuildConfig
import `in`.grkone.mfc.rider.data.ApiException
import `in`.grkone.mfc.rider.data.BranchContact
import `in`.grkone.mfc.rider.data.DeliveryStatus
import `in`.grkone.mfc.rider.data.PendingCodRequest
import `in`.grkone.mfc.rider.data.RiderApiClient
import `in`.grkone.mfc.rider.data.RiderAppUpdateInfo
import `in`.grkone.mfc.rider.data.RiderDelivery
import `in`.grkone.mfc.rider.data.RiderIssueReport
import `in`.grkone.mfc.rider.data.RiderNotification
import `in`.grkone.mfc.rider.data.RiderPaymentSummary
import `in`.grkone.mfc.rider.data.RiderProfile
import `in`.grkone.mfc.rider.data.SessionStore
import `in`.grkone.mfc.rider.data.isAccountRevocationError
import `in`.grkone.mfc.rider.location.ActiveDeliveryTrackingService
import `in`.grkone.mfc.rider.location.RiderLocationFix
import `in`.grkone.mfc.rider.location.RiderLocationTracker
import `in`.grkone.mfc.rider.ui.theme.MfcRiderThemeMode
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.time.LocalTime
import java.time.format.DateTimeFormatter
import java.util.UUID
import kotlin.math.roundToLong

enum class RiderTab { HOME, ORDERS, PROFILE }
enum class OrderFilter { ASSIGNED, PICKED_UP, COMPLETED }
enum class SecondaryScreen {
    CASH_HANDOVER,
    PAYMENT_COLLECTION,
    NOTIFICATIONS,
    HELP_SUPPORT,
    REPORT_ISSUE,
    PREFERENCES,
    SETTINGS,
}

data class RiderUiState(
    val checkingSession: Boolean = true,
    val rider: RiderProfile? = null,
    val activeBranches: List<String> = emptyList(),
    val branchContacts: List<BranchContact> = emptyList(),
    val deliveries: List<RiderDelivery> = emptyList(),
    val paymentSummary: RiderPaymentSummary = RiderPaymentSummary(),
    val notifications: List<RiderNotification> = emptyList(),
    val unreadNotificationCount: Int = 0,
    val issues: List<RiderIssueReport> = emptyList(),
    val tab: RiderTab = RiderTab.HOME,
    val orderFilter: OrderFilter = OrderFilter.ASSIGNED,
    val selectedDeliveryId: String? = null,
    val navigatingDeliveryId: String? = null,
    val confirmingOtpDeliveryId: String? = null,
    val collectingPaymentDeliveryId: String? = null,
    val selectedHandoverBranchId: String? = null,
    val secondaryScreen: SecondaryScreen? = null,
    val completedOrderId: String? = null,
    val completedPaymentAmount: String? = null,
    val isOnline: Boolean = true,
    val isSyncing: Boolean = false,
    val isActionBusy: Boolean = false,
    val isResendingOtp: Boolean = false,
    val isUploadingAvatar: Boolean = false,
    val isCheckingUpdate: Boolean = false,
    val availableUpdate: RiderAppUpdateInfo? = null,
    val locationPermissionGranted: Boolean = false,
    val locationSharingActive: Boolean = false,
    val riderLatitude: Double? = null,
    val riderLongitude: Double? = null,
    val themeMode: MfcRiderThemeMode = MfcRiderThemeMode.LIGHT,
    val lastSyncedLabel: String? = null,
    val loginError: String? = null,
    val notice: String? = null,
    val otpError: String? = null,
) {
    val newDeliveries: List<RiderDelivery>
        get() = deliveries.filter {
            it.status == DeliveryStatus.ASSIGNED || it.status == DeliveryStatus.UNASSIGNED
        }

    val ongoingDeliveries: List<RiderDelivery>
        get() = deliveries.filter {
            it.status == DeliveryStatus.ACCEPTED || it.status == DeliveryStatus.PICKED_UP
        }

    val assignedDeliveries: List<RiderDelivery>
        get() = deliveries.filter {
            it.status == DeliveryStatus.ASSIGNED ||
                it.status == DeliveryStatus.ACCEPTED ||
                it.status == DeliveryStatus.UNASSIGNED
        }

    val pickedUpDeliveries: List<RiderDelivery>
        get() = deliveries.filter { it.status == DeliveryStatus.PICKED_UP }

    val completedDeliveries: List<RiderDelivery>
        get() = deliveries.filter { it.status == DeliveryStatus.DELIVERED }

    val activeDeliveries: List<RiderDelivery>
        get() = deliveries.filter { it.isActive }

    val liveLocationDeliveries: List<RiderDelivery>
        get() = deliveries.filter { it.needsLiveLocation }

    val selectedDelivery: RiderDelivery?
        get() = deliveries.firstOrNull { it.id == selectedDeliveryId }

    val navigatingDelivery: RiderDelivery?
        get() = deliveries.firstOrNull { it.id == navigatingDeliveryId }

    val confirmingDelivery: RiderDelivery?
        get() = deliveries.firstOrNull { it.id == confirmingOtpDeliveryId }

    val collectingPaymentDelivery: RiderDelivery?
        get() = deliveries.firstOrNull { it.id == collectingPaymentDeliveryId }

    val primarySupportPhone: String
        get() = branchContacts.firstOrNull()?.phone?.takeIf { it.isNotBlank() } ?: ""
}

class RiderViewModel(application: Application) : AndroidViewModel(application) {
    private val sessionStore = SessionStore(application.applicationContext)
    private val api = RiderApiClient(sessionStore)
    private val locationTracker = RiderLocationTracker(application.applicationContext) { fix ->
        publishLocationFix(fix)
    }
    private var foregroundActive = false
    private var trackingServiceActive = false

    private val _uiState = MutableStateFlow(RiderUiState())
    val uiState: StateFlow<RiderUiState> = _uiState.asStateFlow()

    private var pollingJob: Job? = null
    private var heartbeatJob: Job? = null
    private var lastUpdateCheckMs = 0L
    private val timeFormatter = DateTimeFormatter.ofPattern("hh:mm a")
    private val connectivityManager =
        application.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager

    private val networkCallback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
            _uiState.update { it.copy(isOnline = true) }
            if (_uiState.value.rider != null) {
                sendHeartbeatNow()
                refreshDeliveries(silent = true)
            }
        }

        override fun onLost(network: Network) {
            _uiState.update { it.copy(isOnline = false) }
        }
    }

    init {
        _uiState.update {
            it.copy(
                isOnline = checkConnected(),
                locationPermissionGranted = locationTracker.hasLocationPermission(),
                themeMode = MfcRiderThemeMode.fromId(sessionStore.getThemeMode()),
            )
        }
        runCatching {
            val req = NetworkRequest.Builder()
                .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                .build()
            connectivityManager.registerNetworkCallback(req, networkCallback)
        }
        bootstrapSession()
        loadBranchContacts()
        checkForAppUpdate(manual = false)
    }

    override fun onCleared() {
        foregroundActive = false
        locationTracker.stop()
        pollingJob?.cancel()
        heartbeatJob?.cancel()
        runCatching { connectivityManager.unregisterNetworkCallback(networkCallback) }
        super.onCleared()
    }

    fun setThemeMode(mode: MfcRiderThemeMode) {
        sessionStore.saveThemeMode(mode.id)
        _uiState.update { it.copy(themeMode = mode) }
    }

    fun updateRiderName(name: String) {
        val clean = name.trim()
        if (clean.length < 2 || clean.length > 80) {
            _uiState.update { it.copy(notice = "Name must be between 2 and 80 characters.") }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true) }
            try {
                val updated = api.updateProfile(clean)
                _uiState.update {
                    it.copy(
                        isActionBusy = false,
                        rider = updated,
                        notice = "Name updated.",
                    )
                }
            } catch (err: Exception) {
                if (handleSessionExpiryIfNeeded(err)) return@launch
                _uiState.update {
                    it.copy(
                        isActionBusy = false,
                        notice = err.message ?: "Could not update name.",
                    )
                }
            }
        }
    }

    fun changeRiderPassword(currentPassword: String, newPassword: String, onDone: (Boolean) -> Unit = {}) {
        if (currentPassword.isEmpty() || newPassword.length < 8 || newPassword.length > 128) {
            _uiState.update { it.copy(notice = "New password must be between 8 and 128 characters.") }
            onDone(false)
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true) }
            try {
                val msg = api.changePassword(currentPassword, newPassword)
                _uiState.update { it.copy(isActionBusy = false, notice = msg) }
                onDone(true)
            } catch (err: Exception) {
                if (handleSessionExpiryIfNeeded(err)) {
                    onDone(false)
                    return@launch
                }
                _uiState.update {
                    it.copy(
                        isActionBusy = false,
                        notice = err.message ?: "Could not update password.",
                    )
                }
                onDone(false)
            }
        }
    }

    fun uploadRiderAvatar(uri: Uri) {
        if (_uiState.value.rider == null) return
        viewModelScope.launch {
            _uiState.update { it.copy(isUploadingAvatar = true) }
            try {
                val base64 = withContext(Dispatchers.IO) {
                    val resolver = getApplication<Application>().contentResolver
                    val rawBytes = resolver.openInputStream(uri)?.use { it.readBytes() }
                        ?: throw IllegalStateException("Could not read selected image.")
                    if (rawBytes.isEmpty()) throw IllegalStateException("Selected image is empty.")
                    val decoded = BitmapFactory.decodeByteArray(rawBytes, 0, rawBytes.size)
                        ?: throw IllegalStateException("Unsupported image format.")
                    val maxDim = 512f
                    val scale = minOf(maxDim / decoded.width, maxDim / decoded.height, 1f)
                    val targetW = (decoded.width * scale).toInt().coerceAtLeast(1)
                    val targetH = (decoded.height * scale).toInt().coerceAtLeast(1)
                    val resized = if (scale < 1f) {
                        Bitmap.createScaledBitmap(decoded, targetW, targetH, true)
                    } else {
                        decoded
                    }
                    val out = ByteArrayOutputStream()
                    resized.compress(Bitmap.CompressFormat.JPEG, 86, out)
                    if (resized !== decoded) resized.recycle()
                    decoded.recycle()
                    Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
                }
                val updated = api.uploadAvatar(base64 = base64, contentType = "image/jpeg")
                _uiState.update {
                    it.copy(
                        isUploadingAvatar = false,
                        rider = updated,
                        notice = "Profile photo updated.",
                    )
                }
            } catch (err: Exception) {
                if (handleSessionExpiryIfNeeded(err)) return@launch
                _uiState.update {
                    it.copy(
                        isUploadingAvatar = false,
                        notice = err.message ?: "Could not upload profile photo.",
                    )
                }
            }
        }
    }

    fun removeRiderAvatar() {
        if (_uiState.value.rider == null) return
        viewModelScope.launch {
            _uiState.update { it.copy(isUploadingAvatar = true) }
            try {
                val updated = api.deleteAvatar()
                _uiState.update {
                    it.copy(
                        isUploadingAvatar = false,
                        rider = updated,
                        notice = "Profile photo removed.",
                    )
                }
            } catch (err: Exception) {
                if (handleSessionExpiryIfNeeded(err)) return@launch
                _uiState.update {
                    it.copy(
                        isUploadingAvatar = false,
                        notice = err.message ?: "Could not remove profile photo.",
                    )
                }
            }
        }
    }

    fun onLocationPermissionResult(granted: Boolean) {
        val hasPerm = granted || locationTracker.hasLocationPermission()
        _uiState.update { it.copy(locationPermissionGranted = hasPerm) }
        syncLocationTracking()
    }

    private fun syncLocationTracking() {
        val state = _uiState.value
        val hasPermission = locationTracker.hasLocationPermission()
        val liveIds = state.liveLocationDeliveries.map { it.id }
        val shouldShare = state.rider != null && liveIds.isNotEmpty() && hasPermission
        val app = getApplication<Application>()

        if (shouldShare) {
            // Use the compliant foreground service so active-delivery GPS & heartbeats
            // keep running when the rider switches to turn-by-turn navigation.
            val startedSvc = ActiveDeliveryTrackingService.start(app, liveIds)
            trackingServiceActive = startedSvc
            val localRunning = if (!startedSvc && foregroundActive) {
                locationTracker.start()
            } else {
                locationTracker.stop()
                false
            }
            val sharing = startedSvc || localRunning
            _uiState.update {
                if (it.locationPermissionGranted == hasPermission && it.locationSharingActive == sharing) {
                    it
                } else {
                    it.copy(
                        locationPermissionGranted = hasPermission,
                        locationSharingActive = sharing,
                    )
                }
            }
        } else {
            if (trackingServiceActive) {
                ActiveDeliveryTrackingService.stop(app)
                trackingServiceActive = false
            }
            locationTracker.stop()
            _uiState.update {
                if (it.locationPermissionGranted == hasPermission && !it.locationSharingActive) {
                    it
                } else {
                    it.copy(
                        locationPermissionGranted = hasPermission,
                        locationSharingActive = false,
                    )
                }
            }
        }
    }

    private fun publishLocationFix(fix: RiderLocationFix) {
        _uiState.update {
            it.copy(riderLatitude = fix.latitude, riderLongitude = fix.longitude)
        }
        val state = _uiState.value
        if (state.rider == null || !state.isOnline) return
        val targets = state.liveLocationDeliveries
        if (targets.isEmpty()) {
            syncLocationTracking()
            return
        }
        viewModelScope.launch {
            for (delivery in targets) {
                try {
                    api.updateDeliveryLocation(
                        deliveryId = delivery.id,
                        latitude = fix.latitude,
                        longitude = fix.longitude,
                        heading = fix.heading,
                        accuracyM = fix.accuracyM,
                    )
                } catch (err: Exception) {
                    if (handleSessionExpiryIfNeeded(err)) return@launch
                }
            }
        }
    }

    private fun checkConnected(): Boolean {
        val network = connectivityManager.activeNetwork ?: return false
        val caps = connectivityManager.getNetworkCapabilities(network) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    private fun loadBranchContacts() {
        viewModelScope.launch {
            runCatching { api.fetchBranchContacts() }
                .onSuccess { list -> _uiState.update { it.copy(branchContacts = list) } }
        }
    }

    fun checkForAppUpdate(manual: Boolean = false) {
        val now = System.currentTimeMillis()
        if (!manual && lastUpdateCheckMs > 0L && now - lastUpdateCheckMs < UPDATE_CHECK_INTERVAL_MS) {
            return
        }
        viewModelScope.launch {
            if (manual) _uiState.update { it.copy(isCheckingUpdate = true) }
            try {
                val info = api.fetchAppVersion()
                lastUpdateCheckMs = System.currentTimeMillis()
                val currentCode = BuildConfig.VERSION_CODE
                if (info.isUpdateAvailable(currentCode, BuildConfig.VERSION_NAME)) {
                    _uiState.update {
                        it.copy(
                            isCheckingUpdate = false,
                            availableUpdate = info,
                        )
                    }
                } else {
                    _uiState.update {
                        it.copy(
                            isCheckingUpdate = false,
                            availableUpdate = null,
                            notice = if (manual) "You're on the latest version (${BuildConfig.VERSION_NAME})." else it.notice,
                        )
                    }
                }
            } catch (_: Exception) {
                if (manual) {
                    _uiState.update {
                        it.copy(
                            isCheckingUpdate = false,
                            notice = "Could not check for updates right now.",
                        )
                    }
                }
            }
        }
    }

    fun dismissAvailableUpdate() {
        val current = _uiState.value.availableUpdate ?: return
        if (current.isForceUpdate(BuildConfig.VERSION_CODE)) return
        _uiState.update { it.copy(availableUpdate = null) }
    }

    private fun bootstrapSession() {
        viewModelScope.launch {
            _uiState.update { it.copy(checkingSession = true) }
            val startedAt = System.currentTimeMillis()
            if (sessionStore.getToken().isNullOrBlank()) {
                val remaining = (1050L - (System.currentTimeMillis() - startedAt)).coerceAtLeast(0L)
                if (remaining > 0L) delay(remaining)
                _uiState.update { it.copy(checkingSession = false, rider = null) }
                return@launch
            }
            try {
                val me = api.fetchMe()
                val deliveries = api.fetchDeliveries()
                val remaining = (950L - (System.currentTimeMillis() - startedAt)).coerceAtLeast(0L)
                if (remaining > 0L) delay(remaining)
                _uiState.update {
                    it.copy(
                        checkingSession = false,
                        rider = me.rider,
                        activeBranches = me.activeBranches,
                        deliveries = deliveries,
                        lastSyncedLabel = LocalTime.now().format(timeFormatter),
                    )
                }
                syncFcmToken()
            } catch (err: ApiException) {
                if (isAccountRevocationError(err)) {
                    sessionStore.saveToken(null)
                }
                val remaining = (950L - (System.currentTimeMillis() - startedAt)).coerceAtLeast(0L)
                if (remaining > 0L) delay(remaining)
                _uiState.update { it.copy(checkingSession = false, rider = null) }
            } catch (_: Exception) {
                val remaining = (950L - (System.currentTimeMillis() - startedAt)).coerceAtLeast(0L)
                if (remaining > 0L) delay(remaining)
                _uiState.update { it.copy(checkingSession = false, rider = null) }
            }
        }
    }

    private fun sendHeartbeatNow(appState: String = if (foregroundActive) "foreground" else "background") {
        val state = _uiState.value
        if (state.rider == null || !state.isOnline) return
        viewModelScope.launch {
            try {
                api.sendHeartbeat(appState = appState)
            } catch (err: Exception) {
                handleSessionExpiryIfNeeded(err)
            }
        }
    }

    fun startForegroundPolling() {
        foregroundActive = true
        syncLocationTracking()
        checkForAppUpdate(manual = false)
        if (heartbeatJob?.isActive != true) {
            if (!trackingServiceActive) sendHeartbeatNow("foreground")
            heartbeatJob = viewModelScope.launch {
                while (isActive) {
                    delay(30_000L)
                    if (_uiState.value.rider != null && _uiState.value.isOnline && !trackingServiceActive) {
                        sendHeartbeatNow("foreground")
                    }
                }
            }
        }
        if (pollingJob?.isActive == true) return
        if (_uiState.value.rider != null) refreshDeliveries(silent = true)
        pollingJob = viewModelScope.launch {
            while (isActive) {
                delay(15_000L)
                if (_uiState.value.rider != null && _uiState.value.isOnline) {
                    refreshDeliveries(silent = true)
                }
            }
        }
    }

    fun stopForegroundPolling() {
        foregroundActive = false
        // Only stop in-Activity tracking when no foreground service is maintaining active delivery GPS.
        if (!trackingServiceActive) {
            locationTracker.stop()
            _uiState.update { it.copy(locationSharingActive = false) }
        }
        pollingJob?.cancel()
        pollingJob = null
        heartbeatJob?.cancel()
        heartbeatJob = null
    }

    fun login(email: String, password: String) {
        val cleanEmail = email.trim()
        if (cleanEmail.isBlank() || password.isBlank()) {
            _uiState.update { it.copy(loginError = "Enter your email and password.") }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, loginError = null) }
            try {
                val result = api.login(cleanEmail, password)
                val me = runCatching { api.fetchMe() }.getOrNull()
                val deliveries = runCatching { api.fetchDeliveries() }.getOrDefault(emptyList())
                _uiState.update {
                    it.copy(
                        isActionBusy = false,
                        rider = me?.rider ?: result.rider,
                        activeBranches = me?.activeBranches.orEmpty(),
                        deliveries = deliveries,
                        tab = RiderTab.HOME,
                        lastSyncedLabel = LocalTime.now().format(timeFormatter),
                    )
                }
                syncFcmToken()
                startForegroundPolling()
            } catch (err: Exception) {
                _uiState.update {
                    it.copy(
                        isActionBusy = false,
                        loginError = err.message ?: "Unable to sign in right now.",
                    )
                }
            }
        }
    }

    fun logout() {
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true) }
            runCatching { api.unregisterPushToken() }
            runCatching { api.logout() }
            ActiveDeliveryTrackingService.stop(getApplication<Application>())
            trackingServiceActive = false
            locationTracker.stop()
            stopForegroundPolling()
            _uiState.update {
                RiderUiState(
                    checkingSession = false,
                    isOnline = it.isOnline,
                    branchContacts = it.branchContacts,
                    themeMode = it.themeMode,
                )
            }
        }
    }

    fun onForegroundPushReceived(title: String?, body: String?) {
        val alertText = listOfNotNull(
            title?.trim()?.takeIf { it.isNotEmpty() },
            body?.trim()?.takeIf { it.isNotEmpty() },
        ).joinToString(" — ").ifBlank { "New delivery update received." }
        _uiState.update { it.copy(notice = alertText) }
        refreshDeliveries(silent = true)
    }

    fun refreshDeliveries(silent: Boolean = false) {
        if (_uiState.value.rider == null) return
        viewModelScope.launch {
            if (!silent) _uiState.update { it.copy(isSyncing = true) }
            try {
                val deliveries = api.fetchDeliveries()
                val notifPair = runCatching { api.fetchNotifications("all") }.getOrNull()
                _uiState.update {
                    it.copy(
                        isSyncing = false,
                        deliveries = deliveries,
                        notifications = notifPair?.first ?: it.notifications,
                        unreadNotificationCount = notifPair?.second ?: it.unreadNotificationCount,
                        lastSyncedLabel = LocalTime.now().format(timeFormatter),
                    )
                }
                syncLocationTracking()
            } catch (err: Exception) {
                if (handleSessionExpiryIfNeeded(err)) return@launch
                _uiState.update {
                    it.copy(
                        isSyncing = false,
                        notice = if (silent) it.notice else (err.message ?: "Could not sync deliveries."),
                    )
                }
            }
        }
    }

    fun handleExternalSessionRevocation() {
        forceSignOut("Your session expired or access was revoked. Please sign in again.")
    }

    private fun forceSignOut(message: String) {
        sessionStore.saveToken(null)
        ActiveDeliveryTrackingService.stop(getApplication<Application>())
        trackingServiceActive = false
        locationTracker.stop()
        stopForegroundPolling()
        _uiState.update {
            RiderUiState(
                checkingSession = false,
                isOnline = it.isOnline,
                branchContacts = it.branchContacts,
                themeMode = it.themeMode,
                loginError = message,
            )
        }
    }

    private fun handleSessionExpiryIfNeeded(err: Throwable): Boolean {
        if (isAccountRevocationError(err)) {
            val isRevoked = err is ApiException && err.statusCode == 403
            forceSignOut(
                if (isRevoked) {
                    "Your rider account access was revoked. Contact your branch manager."
                } else {
                    "Your session expired. Please sign in again."
                }
            )
            return true
        }
        return false
    }

    fun loadPaymentSummary() {
        if (_uiState.value.rider == null) return
        viewModelScope.launch {
            try {
                val summary = api.fetchPaymentSummary()
                _uiState.update { it.copy(paymentSummary = summary) }
            } catch (err: Exception) {
                if (handleSessionExpiryIfNeeded(err)) return@launch
                _uiState.update { it.copy(notice = err.message ?: "Could not load payment summary.") }
            }
        }
    }

    fun submitCashHandover(branchId: String? = null, note: String? = null) {
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true) }
            try {
                val handover = api.submitCashHandover(branchId = branchId, note = note)
                val summary = runCatching { api.fetchPaymentSummary() }.getOrNull()
                val notifPair = runCatching { api.fetchNotifications("all") }.getOrNull()
                _uiState.update {
                    it.copy(
                        isActionBusy = false,
                        paymentSummary = summary ?: it.paymentSummary,
                        notifications = notifPair?.first ?: it.notifications,
                        unreadNotificationCount = notifPair?.second ?: it.unreadNotificationCount,
                        secondaryScreen = SecondaryScreen.PAYMENT_COLLECTION,
                        notice = "Cash handover submitted to ${handover.branchName}. Awaiting branch acceptance.",
                    )
                }
            } catch (err: Exception) {
                if (handleSessionExpiryIfNeeded(err)) return@launch
                _uiState.update {
                    it.copy(
                        isActionBusy = false,
                        notice = err.message ?: "Could not submit cash handover.",
                    )
                }
            }
        }
    }

    fun loadNotifications() {
        if (_uiState.value.rider == null) return
        viewModelScope.launch {
            try {
                val (list, unread) = api.fetchNotifications("all")
                _uiState.update { it.copy(notifications = list, unreadNotificationCount = unread) }
            } catch (err: Exception) {
                handleSessionExpiryIfNeeded(err)
            }
        }
    }

    fun markNotificationRead(notificationId: String) {
        viewModelScope.launch {
            try {
                api.markNotificationRead(notificationId)
                loadNotifications()
            } catch (err: Exception) {
                handleSessionExpiryIfNeeded(err)
            }
        }
    }

    fun markAllNotificationsRead() {
        viewModelScope.launch {
            try {
                api.markAllNotificationsRead()
                loadNotifications()
            } catch (err: Exception) {
                handleSessionExpiryIfNeeded(err)
            }
        }
    }

    fun loadIssues() {
        if (_uiState.value.rider == null) return
        viewModelScope.launch {
            try {
                val issues = api.fetchIssues()
                _uiState.update { it.copy(issues = issues) }
            } catch (err: Exception) {
                handleSessionExpiryIfNeeded(err)
            }
        }
    }

    fun submitIssueReport(
        category: String,
        description: String,
        branchId: String? = null,
        orderId: String? = null,
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true) }
            try {
                api.submitIssue(
                    category = category,
                    description = description,
                    branchId = branchId,
                    orderId = orderId,
                )
                val issues = runCatching { api.fetchIssues() }.getOrDefault(_uiState.value.issues)
                _uiState.update {
                    it.copy(
                        isActionBusy = false,
                        issues = issues,
                        secondaryScreen = SecondaryScreen.HELP_SUPPORT,
                        notice = "Issue reported. Branch support will review it shortly.",
                    )
                }
            } catch (err: Exception) {
                if (handleSessionExpiryIfNeeded(err)) return@launch
                _uiState.update {
                    it.copy(
                        isActionBusy = false,
                        notice = err.message ?: "Could not submit issue report.",
                    )
                }
            }
        }
    }

    fun resendOtp(deliveryId: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isResendingOtp = true, otpError = null) }
            try {
                val msg = api.resendDeliveryOtp(deliveryId)
                _uiState.update { it.copy(isResendingOtp = false, notice = msg) }
            } catch (err: Exception) {
                if (handleSessionExpiryIfNeeded(err)) return@launch
                _uiState.update {
                    it.copy(
                        isResendingOtp = false,
                        otpError = err.message ?: "Could not resend OTP right now.",
                    )
                }
            }
        }
    }

    fun toggleAvailability() {
        val current = _uiState.value.rider ?: return
        val next = !current.available
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true) }
            try {
                val updated = api.setAvailability(next)
                _uiState.update {
                    it.copy(
                        isActionBusy = false,
                        rider = updated,
                        notice = if (updated.available) "You are now Online." else "You are now Offline.",
                    )
                }
            } catch (err: Exception) {
                if (handleSessionExpiryIfNeeded(err)) return@launch
                _uiState.update {
                    it.copy(
                        isActionBusy = false,
                        notice = err.message ?: "Could not update availability.",
                    )
                }
            }
        }
    }

    fun acceptDelivery(deliveryId: String) = performDeliveryAction(
        deliveryId = deliveryId,
        successMessage = "Order accepted. Head to the branch for pickup.",
    ) { api.acceptDelivery(deliveryId) }

    fun collectStop(deliveryId: String, stopId: String) = performDeliveryAction(
        deliveryId = deliveryId,
        successMessage = "Branch package marked collected.",
    ) { api.collectDeliveryStop(deliveryId, stopId) }

    fun pickupDelivery(deliveryId: String) = performDeliveryAction(
        deliveryId = deliveryId,
        successMessage = "Order picked up. Deliver safely!",
    ) { api.pickupDelivery(deliveryId) }

    fun collectCod(delivery: RiderDelivery, closeSheetOnSuccess: Boolean = false) {
        val amount = delivery.collectibleAmountInr ?: return
        val existingPending = sessionStore.getPendingCodRequest(delivery.id)
        val pendingRequest = if (
            existingPending != null &&
            existingPending.amountInr.roundToLong() == amount.roundToLong()
        ) {
            existingPending
        } else {
            PendingCodRequest(
                deliveryId = delivery.id,
                amountInr = amount,
                idempotencyKey = "cod-${UUID.randomUUID()}",
                note = SessionStore.DEFAULT_COD_NOTE,
            ).also { sessionStore.savePendingCodRequest(it) }
        }

        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true) }
            try {
                api.collectCodPayment(
                    deliveryId = pendingRequest.deliveryId,
                    amountInr = pendingRequest.amountInr,
                    idempotencyKey = pendingRequest.idempotencyKey,
                    note = pendingRequest.note,
                )
                sessionStore.clearPendingCodRequest(delivery.id)
                val deliveries = api.fetchDeliveries()
                _uiState.update {
                    it.copy(
                        isActionBusy = false,
                        deliveries = deliveries,
                        collectingPaymentDeliveryId = if (closeSheetOnSuccess) null else it.collectingPaymentDeliveryId,
                        notice = "COD payment recorded.",
                        lastSyncedLabel = LocalTime.now().format(timeFormatter),
                    )
                }
                syncLocationTracking()
            } catch (err: Exception) {
                if (handleSessionExpiryIfNeeded(err)) return@launch
                if (err is ApiException && shouldClearPendingCodOnError(err)) {
                    sessionStore.clearPendingCodRequest(delivery.id)
                }
                _uiState.update {
                    it.copy(
                        isActionBusy = false,
                        notice = err.message ?: "Action failed. Please try again.",
                    )
                }
            }
        }
    }

    private fun shouldClearPendingCodOnError(err: ApiException): Boolean {
        if (err.statusCode in listOf(400, 403, 404)) return true
        if (err.statusCode == 409) {
            return err.code in setOf(
                "PAYMENT_ALREADY_COLLECTED",
                "IDEMPOTENCY_KEY_REUSED",
                "ORDER_CANCELLED",
                "INVALID_PAYMENT_STATE",
            )
        }
        return false
    }

    fun submitDeliveryOtp(deliveryId: String, otp: String) {
        val clean = otp.filter { it.isDigit() }
        if (clean.length != 6) {
            _uiState.update { it.copy(otpError = "Enter the 6-digit delivery OTP from the customer.") }
            return
        }
        val matching = _uiState.value.deliveries.firstOrNull { it.id == deliveryId }
        if (matching?.isCodPending == true) {
            _uiState.update {
                it.copy(otpError = "Collect the COD payment (${matching.displayAmount}) before verifying the OTP.")
            }
            return
        }
        val orderRef = matching?.orderId ?: deliveryId
        val paidLabel = matching?.let {
            if (it.paymentStatus == "paid" || it.paymentCollectedAmountInr != null) it.displayAmount else null
        }
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, otpError = null) }
            try {
                api.deliverOrder(deliveryId, clean)
                val deliveries = api.fetchDeliveries()
                val updated = deliveries.firstOrNull { it.id == deliveryId }
                val finalPaidLabel = updated?.let {
                    if (it.paymentStatus == "paid" || it.paymentCollectedAmountInr != null) it.displayAmount else null
                } ?: paidLabel
                _uiState.update {
                    it.copy(
                        isActionBusy = false,
                        deliveries = deliveries,
                        confirmingOtpDeliveryId = null,
                        collectingPaymentDeliveryId = null,
                        navigatingDeliveryId = null,
                        selectedDeliveryId = null,
                        completedOrderId = orderRef,
                        completedPaymentAmount = finalPaidLabel,
                        orderFilter = OrderFilter.COMPLETED,
                        tab = RiderTab.HOME,
                        notice = null,
                        lastSyncedLabel = LocalTime.now().format(timeFormatter),
                    )
                }
                syncLocationTracking()
            } catch (err: Exception) {
                if (handleSessionExpiryIfNeeded(err)) return@launch
                _uiState.update {
                    it.copy(
                        isActionBusy = false,
                        otpError = err.message ?: "Invalid OTP. Please check with the customer.",
                    )
                }
            }
        }
    }

    private fun performDeliveryAction(
        deliveryId: String,
        successMessage: String,
        block: suspend () -> Unit,
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true) }
            try {
                block()
                val deliveries = api.fetchDeliveries()
                _uiState.update {
                    it.copy(
                        isActionBusy = false,
                        deliveries = deliveries,
                        notice = successMessage,
                        lastSyncedLabel = LocalTime.now().format(timeFormatter),
                    )
                }
                syncLocationTracking()
            } catch (err: Exception) {
                if (handleSessionExpiryIfNeeded(err)) return@launch
                _uiState.update {
                    it.copy(
                        isActionBusy = false,
                        notice = err.message ?: "Action failed. Please try again.",
                    )
                }
            }
        }
    }

    fun syncFcmToken() {
        runCatching {
            FirebaseMessaging.getInstance().token.addOnSuccessListener { token ->
                if (token.isNullOrBlank()) return@addOnSuccessListener
                viewModelScope.launch {
                    runCatching { api.registerPushToken(token) }
                }
            }
        }
    }

    fun openCashHandover(branchId: String? = null) {
        _uiState.update {
            it.copy(
                selectedHandoverBranchId = branchId,
                secondaryScreen = SecondaryScreen.CASH_HANDOVER,
            )
        }
        loadPaymentSummary()
    }

    fun openSecondary(screen: SecondaryScreen) {
        _uiState.update {
            it.copy(
                secondaryScreen = screen,
                selectedHandoverBranchId = if (screen == SecondaryScreen.CASH_HANDOVER) it.selectedHandoverBranchId else null,
            )
        }
        when (screen) {
            SecondaryScreen.CASH_HANDOVER, SecondaryScreen.PAYMENT_COLLECTION -> loadPaymentSummary()
            SecondaryScreen.NOTIFICATIONS -> loadNotifications()
            SecondaryScreen.HELP_SUPPORT, SecondaryScreen.REPORT_ISSUE -> loadIssues()
            SecondaryScreen.PREFERENCES, SecondaryScreen.SETTINGS -> Unit
        }
    }

    fun selectTab(tab: RiderTab) = _uiState.update {
        it.copy(
            tab = tab,
            selectedDeliveryId = null,
            navigatingDeliveryId = null,
            confirmingOtpDeliveryId = null,
            collectingPaymentDeliveryId = null,
            secondaryScreen = null,
            completedOrderId = null,
            completedPaymentAmount = null,
        )
    }

    fun selectOrderFilter(filter: OrderFilter) = _uiState.update {
        it.copy(orderFilter = filter)
    }

    fun openOrdersWithFilter(filter: OrderFilter) = _uiState.update {
        it.copy(
            tab = RiderTab.ORDERS,
            orderFilter = filter,
            selectedDeliveryId = null,
            navigatingDeliveryId = null,
            confirmingOtpDeliveryId = null,
            collectingPaymentDeliveryId = null,
            secondaryScreen = null,
            completedOrderId = null,
            completedPaymentAmount = null,
        )
    }

    fun openDelivery(deliveryId: String) = _uiState.update {
        it.copy(
            selectedDeliveryId = deliveryId,
            navigatingDeliveryId = null,
            confirmingOtpDeliveryId = null,
            collectingPaymentDeliveryId = null,
            secondaryScreen = null,
            completedOrderId = null,
            completedPaymentAmount = null,
            otpError = null,
        )
    }

    fun openNavigation(deliveryId: String) = _uiState.update {
        it.copy(navigatingDeliveryId = deliveryId)
    }

    fun openOtpConfirmation(deliveryId: String) = _uiState.update {
        it.copy(
            confirmingOtpDeliveryId = deliveryId,
            collectingPaymentDeliveryId = null,
            navigatingDeliveryId = null,
            otpError = null,
        )
    }

    fun openCollectPayment(deliveryId: String) = _uiState.update {
        it.copy(collectingPaymentDeliveryId = deliveryId)
    }

    fun dismissCompletedToHome() = _uiState.update {
        it.copy(
            completedOrderId = null,
            completedPaymentAmount = null,
            selectedDeliveryId = null,
            navigatingDeliveryId = null,
            confirmingOtpDeliveryId = null,
            collectingPaymentDeliveryId = null,
            secondaryScreen = null,
            tab = RiderTab.HOME,
        )
    }

    fun navigateBack(): Boolean {
        val s = _uiState.value
        return when {
            s.completedOrderId != null -> {
                dismissCompletedToHome()
                true
            }
            s.secondaryScreen == SecondaryScreen.REPORT_ISSUE -> {
                _uiState.update { it.copy(secondaryScreen = SecondaryScreen.HELP_SUPPORT) }
                true
            }
            s.secondaryScreen != null -> {
                _uiState.update { it.copy(secondaryScreen = null) }
                true
            }
            s.collectingPaymentDeliveryId != null -> {
                _uiState.update { it.copy(collectingPaymentDeliveryId = null) }
                true
            }
            s.confirmingOtpDeliveryId != null -> {
                _uiState.update { it.copy(confirmingOtpDeliveryId = null, otpError = null) }
                true
            }
            s.navigatingDeliveryId != null -> {
                _uiState.update { it.copy(navigatingDeliveryId = null) }
                true
            }
            s.selectedDeliveryId != null -> {
                _uiState.update { it.copy(selectedDeliveryId = null) }
                true
            }
            s.tab != RiderTab.HOME -> {
                _uiState.update { it.copy(tab = RiderTab.HOME) }
                true
            }
            else -> false
        }
    }

    fun clearNotice() = _uiState.update { it.copy(notice = null) }
    fun clearLoginError() = _uiState.update { it.copy(loginError = null) }
    fun clearOtpError() = _uiState.update { it.copy(otpError = null) }

    companion object {
        private const val UPDATE_CHECK_INTERVAL_MS = 15 * 60 * 1000L
    }
}
