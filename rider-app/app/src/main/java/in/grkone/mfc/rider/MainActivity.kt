package `in`.grkone.mfc.rider

import android.Manifest
import android.animation.ObjectAnimator
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.View
import android.view.animation.AnticipateInterpolator
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.ReceiptLong
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.ReceiptLong
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.animation.doOnEnd
import androidx.core.content.ContextCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import `in`.grkone.mfc.rider.push.MfcFirebaseMessagingService
import `in`.grkone.mfc.rider.ui.RiderTab
import `in`.grkone.mfc.rider.ui.RiderViewModel
import `in`.grkone.mfc.rider.ui.SecondaryScreen
import `in`.grkone.mfc.rider.ui.screens.CashHandoverScreen
import `in`.grkone.mfc.rider.ui.screens.CollectPaymentScreen
import `in`.grkone.mfc.rider.ui.screens.ConfirmDeliveryScreen
import `in`.grkone.mfc.rider.ui.screens.DeliveryCompletedScreen
import `in`.grkone.mfc.rider.ui.screens.HelpSupportScreen
import `in`.grkone.mfc.rider.ui.screens.HomeScreen
import `in`.grkone.mfc.rider.ui.screens.LaunchSplashScreen
import `in`.grkone.mfc.rider.ui.screens.LoginScreen
import `in`.grkone.mfc.rider.ui.screens.NavigateScreen
import `in`.grkone.mfc.rider.ui.screens.NotificationsScreen
import `in`.grkone.mfc.rider.ui.screens.OrderDetailScreen
import `in`.grkone.mfc.rider.ui.screens.OrdersScreen
import `in`.grkone.mfc.rider.ui.screens.PaymentCollectionScreen
import `in`.grkone.mfc.rider.ui.screens.ProfileScreen
import `in`.grkone.mfc.rider.ui.screens.ReportIssueScreen
import `in`.grkone.mfc.rider.ui.screens.SettingsScreen
import `in`.grkone.mfc.rider.ui.components.mfcPressScale
import `in`.grkone.mfc.rider.ui.theme.MfcAppBackground
import `in`.grkone.mfc.rider.ui.theme.MfcColors
import `in`.grkone.mfc.rider.ui.theme.MfcRiderTheme

class MainActivity : ComponentActivity() {
    private val viewModel: RiderViewModel by viewModels()

    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) viewModel.syncFcmToken()
    }

    private var askedLocationThisSession = false
    private var lastLocationRequestTimeMs = 0L

    private val locationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val granted = results[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            results[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        viewModel.onLocationPermissionResult(granted)
        // If Android immediately returned denied without showing a dialog, user chose "Don't ask again"
        if (
            !granted &&
            !shouldShowRequestPermissionRationale(Manifest.permission.ACCESS_FINE_LOCATION) &&
            !shouldShowRequestPermissionRationale(Manifest.permission.ACCESS_COARSE_LOCATION) &&
            System.currentTimeMillis() - lastLocationRequestTimeMs < 500L
        ) {
            openAppSettings()
        }
    }

    private fun hasLocationPermission(): Boolean {
        return ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED ||
            ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.ACCESS_COARSE_LOCATION
            ) == PackageManager.PERMISSION_GRANTED
    }

    private fun requestLocationPermission(autoPrompt: Boolean = false) {
        if (hasLocationPermission()) {
            viewModel.onLocationPermissionResult(true)
            return
        }
        if (autoPrompt) {
            if (askedLocationThisSession) return
            askedLocationThisSession = true
        }
        lastLocationRequestTimeMs = System.currentTimeMillis()
        locationPermissionLauncher.launch(
            arrayOf(
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION,
            )
        )
    }

    private fun openAppSettings() {
        val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.fromParts("package", packageName, null)
        }
        runCatching { startActivity(intent) }
    }

    private val deliveryReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            viewModel.refreshDeliveries(silent = true)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        val splashScreen = installSplashScreen()
        super.onCreate(savedInstanceState)

        // Smooth native splash exit into the animated Compose launch screen
        splashScreen.setOnExitAnimationListener { splashViewProvider ->
            val splashView = splashViewProvider.view
            val fadeOut = ObjectAnimator.ofFloat(splashView, View.ALPHA, 1f, 0f).apply {
                duration = 280L
                doOnEnd { splashViewProvider.remove() }
            }
            val iconScaleX = ObjectAnimator.ofFloat(splashViewProvider.iconView, View.SCALE_X, 1f, 0.85f)
            val iconScaleY = ObjectAnimator.ofFloat(splashViewProvider.iconView, View.SCALE_Y, 1f, 0.85f)
            listOf(iconScaleX, iconScaleY).forEach {
                it.duration = 280L
                it.interpolator = AnticipateInterpolator()
                it.start()
            }
            fadeOut.start()
        }

        enableEdgeToEdge()
        MfcFirebaseMessagingService.ensureChannel(applicationContext)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (!viewModel.navigateBack()) {
                    moveTaskToBack(true)
                }
            }
        })

        setContent {
            val state by viewModel.uiState.collectAsStateWithLifecycle()
            MfcRiderTheme(themeMode = state.themeMode) {
                MfcRiderAppRoot(
                    viewModel = viewModel,
                    onRequestNotificationSettings = { openNotificationSettings() },
                    onRequestLocationPermission = { requestLocationPermission(autoPrompt = false) },
                    onAutoPromptLocation = { requestLocationPermission(autoPrompt = true) },
                    onSyncLocationPermission = {
                        viewModel.onLocationPermissionResult(hasLocationPermission())
                    },
                    onOpenDialer = { phone -> openDialer(phone) },
                    onOpenMaps = { target -> openMaps(target) },
                    onOpenExternalUrl = { url -> openExternalUrl(url) },
                )
            }
        }
    }

    override fun onStart() {
        super.onStart()
        val filter = IntentFilter(MfcFirebaseMessagingService.ACTION_DELIVERY_UPDATED)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(deliveryReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("DEPRECATION")
            registerReceiver(deliveryReceiver, filter)
        }
    }

    override fun onStop() {
        runCatching { unregisterReceiver(deliveryReceiver) }
        super.onStop()
    }

    private fun openNotificationSettings() {
        val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
            putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
        }
        runCatching { startActivity(intent) }
    }

    private fun openExternalUrl(url: String) {
        if (!url.startsWith("https://", ignoreCase = true)) return
        runCatching {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        }
    }

    private fun openDialer(phone: String) {
        val clean = phone.replace(Regex("[^+0-9]"), "")
        if (clean.isBlank()) return
        runCatching {
            startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$clean")))
        }
    }

    private fun openMaps(target: String) {
        val navIntent = Intent(
            Intent.ACTION_VIEW,
            Uri.parse("google.navigation:q=${Uri.encode(target)}&mode=l")
        ).apply {
            setPackage("com.google.android.apps.maps")
        }
        val started = runCatching {
            startActivity(navIntent)
            true
        }.getOrDefault(false)
        if (!started) {
            val fallbackUri = Uri.parse(
                "https://www.google.com/maps/dir/?api=1&destination=${Uri.encode(target)}&travelmode=two-wheeler"
            )
            runCatching {
                startActivity(Intent(Intent.ACTION_VIEW, fallbackUri))
            }
        }
    }
}

private sealed interface AppScreenKey {
    data object Splash : AppScreenKey
    data object Login : AppScreenKey
    data class Tab(val tab: RiderTab) : AppScreenKey
    data class Detail(val deliveryId: String) : AppScreenKey
    data class Navigate(val deliveryId: String) : AppScreenKey
    data class Otp(val deliveryId: String) : AppScreenKey
    data class CollectPayment(val deliveryId: String) : AppScreenKey
    data class Completed(val orderId: String) : AppScreenKey
    data class Secondary(val screen: SecondaryScreen) : AppScreenKey
}

@Composable
private fun MfcRiderAppRoot(
    viewModel: RiderViewModel,
    onRequestNotificationSettings: () -> Unit,
    onRequestLocationPermission: () -> Unit,
    onAutoPromptLocation: () -> Unit,
    onSyncLocationPermission: () -> Unit,
    onOpenDialer: (String) -> Unit,
    onOpenMaps: (String) -> Unit,
    onOpenExternalUrl: (String) -> Unit,
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val snackbarHostState = remember { SnackbarHostState() }
    val lifecycleOwner = LocalLifecycleOwner.current
    val context = LocalContext.current
    var notificationsEnabled by remember { mutableStateOf(hasNotificationPermission(context)) }

    // Automatically request location access once per session after sign-in
    LaunchedEffect(state.rider?.id, state.checkingSession) {
        if (!state.checkingSession && state.rider != null) {
            onSyncLocationPermission()
            onAutoPromptLocation()
        }
    }

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_RESUME -> {
                    notificationsEnabled = hasNotificationPermission(context)
                    onSyncLocationPermission()
                    viewModel.startForegroundPolling()
                }
                Lifecycle.Event.ON_PAUSE -> viewModel.stopForegroundPolling()
                else -> {}
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            viewModel.stopForegroundPolling()
        }
    }

    LaunchedEffect(state.notice) {
        val msg = state.notice ?: return@LaunchedEffect
        snackbarHostState.showSnackbar(msg)
        viewModel.clearNotice()
    }

    val topLevelKey = when {
        state.checkingSession -> AppScreenKey.Splash
        state.rider == null -> AppScreenKey.Login
        else -> AppScreenKey.Tab(RiderTab.HOME) // authenticated shell
    }

    AnimatedContent(
        targetState = topLevelKey,
        transitionSpec = {
            (fadeIn(tween(340)) + scaleIn(initialScale = 0.96f, animationSpec = tween(340))) togetherWith
                fadeOut(tween(240))
        },
        label = "root_transition",
    ) { rootKey ->
        when (rootKey) {
            AppScreenKey.Splash -> LaunchSplashScreen()
            AppScreenKey.Login -> LoginScreen(
                isOnline = state.isOnline,
                isBusy = state.isActionBusy,
                errorMessage = state.loginError,
                onLogin = viewModel::login,
                onClearError = viewModel::clearLoginError,
            )
            else -> {
                val showBottomBar =
                    state.selectedDeliveryId == null &&
                        state.navigatingDeliveryId == null &&
                        state.confirmingOtpDeliveryId == null &&
                        state.collectingPaymentDeliveryId == null &&
                        state.secondaryScreen == null &&
                        state.completedOrderId == null
                val innerKey: AppScreenKey = when {
                    state.completedOrderId != null -> AppScreenKey.Completed(state.completedOrderId!!)
                    state.secondaryScreen != null -> AppScreenKey.Secondary(state.secondaryScreen!!)
                    state.collectingPaymentDelivery != null -> AppScreenKey.CollectPayment(state.collectingPaymentDelivery!!.id)
                    state.confirmingDelivery != null -> AppScreenKey.Otp(state.confirmingDelivery!!.id)
                    state.navigatingDelivery != null -> AppScreenKey.Navigate(state.navigatingDelivery!!.id)
                    state.selectedDelivery != null -> AppScreenKey.Detail(state.selectedDelivery!!.id)
                    else -> AppScreenKey.Tab(state.tab)
                }

                Scaffold(
                    containerColor = Color.Transparent,
                    snackbarHost = { SnackbarHost(snackbarHostState) },
                    bottomBar = {
                        if (showBottomBar) {
                            NavigationBar(
                                containerColor = MfcColors.Card,
                                tonalElevation = 4.dp,
                            ) {
                                val items = listOf(
                                    Triple(RiderTab.HOME, "Home", Icons.Rounded.Home to Icons.Outlined.Home),
                                    Triple(RiderTab.ORDERS, "Orders", Icons.Rounded.ReceiptLong to Icons.Outlined.ReceiptLong),
                                    Triple(RiderTab.PROFILE, "Profile", Icons.Rounded.Person to Icons.Outlined.Person),
                                )
                                items.forEach { (tab, label, icons) ->
                                    val selected = state.tab == tab
                                    val iconScale by animateFloatAsState(
                                        targetValue = if (selected) 1.15f else 1f,
                                        animationSpec = spring(
                                            dampingRatio = Spring.DampingRatioMediumBouncy,
                                            stiffness = Spring.StiffnessMedium,
                                        ),
                                        label = "nav_icon_$label",
                                    )
                                    NavigationBarItem(
                                        selected = selected,
                                        onClick = { viewModel.selectTab(tab) },
                                        modifier = Modifier.mfcPressScale(0.94f),
                                        icon = {
                                            Icon(
                                                imageVector = if (selected) icons.first else icons.second,
                                                contentDescription = label,
                                                modifier = Modifier.scale(iconScale),
                                            )
                                        },
                                        label = {
                                            Text(
                                                text = label,
                                                fontSize = 11.5.sp,
                                                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                            )
                                        },
                                        colors = NavigationBarItemDefaults.colors(
                                            selectedIconColor = MfcColors.Saffron,
                                            selectedTextColor = MfcColors.Saffron,
                                            indicatorColor = MfcColors.SaffronTint,
                                            unselectedIconColor = MfcColors.Muted,
                                            unselectedTextColor = MfcColors.Muted,
                                        ),
                                    )
                                }
                            }
                        }
                    },
                ) { innerPadding ->
                    MfcAppBackground(
                        modifier = Modifier
                            .padding(innerPadding)
                            .consumeWindowInsets(innerPadding)
                    ) {
                        Box(modifier = Modifier.fillMaxSize()) {
                            AnimatedContent(
                                targetState = innerKey,
                                transitionSpec = {
                                    val isDrillIn =
                                        (targetState is AppScreenKey.Detail && initialState is AppScreenKey.Tab) ||
                                            (targetState is AppScreenKey.Navigate && initialState is AppScreenKey.Detail) ||
                                            (targetState is AppScreenKey.Otp && initialState is AppScreenKey.Detail) ||
                                            (targetState is AppScreenKey.CollectPayment && (initialState is AppScreenKey.Otp || initialState is AppScreenKey.Detail))
                                    val isDrillOut =
                                        (initialState is AppScreenKey.Detail && targetState is AppScreenKey.Tab) ||
                                            (initialState is AppScreenKey.Navigate && targetState is AppScreenKey.Detail) ||
                                            (initialState is AppScreenKey.Otp && targetState is AppScreenKey.Detail) ||
                                            (initialState is AppScreenKey.CollectPayment && (targetState is AppScreenKey.Otp || targetState is AppScreenKey.Detail))

                                    when {
                                        targetState is AppScreenKey.Completed -> (scaleIn(initialScale = 0.94f, animationSpec = tween(280)) + fadeIn(tween(260))) togetherWith fadeOut(tween(180))
                                        isDrillIn -> (slideInHorizontally(tween(260)) { it / 3 } + fadeIn(tween(220))) togetherWith
                                            (slideOutHorizontally(tween(220)) { -it / 6 } + fadeOut(tween(180)))
                                        isDrillOut -> (slideInHorizontally(tween(260)) { -it / 6 } + fadeIn(tween(220))) togetherWith
                                            (slideOutHorizontally(tween(220)) { it / 3 } + fadeOut(tween(180)))
                                        else -> fadeIn(tween(220)) togetherWith fadeOut(tween(180))
                                    }
                                },
                                label = "inner_screen_transition",
                            ) { key ->
                                when (key) {
                                    is AppScreenKey.Completed -> {
                                        DeliveryCompletedScreen(
                                            orderId = key.orderId,
                                            paymentCollectedAmount = state.completedPaymentAmount,
                                            onBackToHome = { viewModel.dismissCompletedToHome() },
                                        )
                                    }
                                    is AppScreenKey.Secondary -> when (key.screen) {
                                        SecondaryScreen.CASH_HANDOVER -> CashHandoverScreen(
                                            pending = state.paymentSummary.pendingHandover,
                                            isBusy = state.isActionBusy,
                                            isOnline = state.isOnline,
                                            onBack = { viewModel.navigateBack() },
                                            onConfirmHandover = { branchId, note ->
                                                viewModel.submitCashHandover(branchId = branchId, note = note)
                                            },
                                        )
                                        SecondaryScreen.PAYMENT_COLLECTION -> PaymentCollectionScreen(
                                            summary = state.paymentSummary,
                                            onBack = { viewModel.navigateBack() },
                                            onOpenCashHandover = { viewModel.openSecondary(SecondaryScreen.CASH_HANDOVER) },
                                        )
                                        SecondaryScreen.NOTIFICATIONS -> NotificationsScreen(
                                            notifications = state.notifications,
                                            unreadCount = state.unreadNotificationCount,
                                            onBack = { viewModel.navigateBack() },
                                            onMarkRead = viewModel::markNotificationRead,
                                            onMarkAllRead = viewModel::markAllNotificationsRead,
                                        )
                                        SecondaryScreen.HELP_SUPPORT -> HelpSupportScreen(
                                            supportPhone = state.primarySupportPhone,
                                            issues = state.issues,
                                            onBack = { viewModel.navigateBack() },
                                            onCallSupport = {
                                                if (state.primarySupportPhone.isNotBlank()) {
                                                    onOpenDialer(state.primarySupportPhone)
                                                }
                                            },
                                            onOpenReportIssue = { viewModel.openSecondary(SecondaryScreen.REPORT_ISSUE) },
                                        )
                                        SecondaryScreen.REPORT_ISSUE -> ReportIssueScreen(
                                            activeBranches = state.activeBranches,
                                            isBusy = state.isActionBusy,
                                            isOnline = state.isOnline,
                                            onBack = { viewModel.navigateBack() },
                                            onSubmit = { category, description, branchId, orderId ->
                                                viewModel.submitIssueReport(
                                                    category = category,
                                                    description = description,
                                                    branchId = branchId,
                                                    orderId = orderId,
                                                )
                                            },
                                        )
                                        SecondaryScreen.SETTINGS -> SettingsScreen(
                                            notificationsEnabled = notificationsEnabled,
                                            locationEnabled = state.locationPermissionGranted,
                                            isCheckingUpdate = state.isCheckingUpdate,
                                            themeMode = state.themeMode,
                                            onBack = { viewModel.navigateBack() },
                                            onOpenNotificationSettings = onRequestNotificationSettings,
                                            onRequestLocationPermission = onRequestLocationPermission,
                                            onSelectTheme = viewModel::setThemeMode,
                                            onOpenHelp = { viewModel.openSecondary(SecondaryScreen.HELP_SUPPORT) },
                                            onOpenReportIssue = { viewModel.openSecondary(SecondaryScreen.REPORT_ISSUE) },
                                            onCheckForUpdate = { viewModel.checkForAppUpdate(manual = true) },
                                            onLogout = viewModel::logout,
                                        )
                                    }
                                    is AppScreenKey.CollectPayment -> {
                                        val collecting = state.collectingPaymentDelivery ?: return@AnimatedContent
                                        CollectPaymentScreen(
                                            delivery = collecting,
                                            isBusy = state.isActionBusy,
                                            isOnline = state.isOnline,
                                            onBack = { viewModel.navigateBack() },
                                            onConfirmCollection = {
                                                viewModel.collectCod(collecting, closeSheetOnSuccess = true)
                                            },
                                        )
                                    }
                                    is AppScreenKey.Otp -> {
                                        val confirming = state.confirmingDelivery ?: return@AnimatedContent
                                        ConfirmDeliveryScreen(
                                            delivery = confirming,
                                            isBusy = state.isActionBusy,
                                            isResendingOtp = state.isResendingOtp,
                                            isOnline = state.isOnline,
                                            otpError = state.otpError,
                                            onBack = { viewModel.navigateBack() },
                                            onOpenCollectPayment = { viewModel.openCollectPayment(confirming.id) },
                                            onResendOtp = { viewModel.resendOtp(confirming.id) },
                                            onSubmitOtp = { otp -> viewModel.submitDeliveryOtp(confirming.id, otp) },
                                            onClearError = viewModel::clearOtpError,
                                        )
                                    }
                                    is AppScreenKey.Navigate -> {
                                        val navDelivery = state.navigatingDelivery ?: return@AnimatedContent
                                        val branchInfo = state.branchContacts.firstOrNull {
                                            it.id.equals(navDelivery.branchId, ignoreCase = true)
                                        }
                                        val fallbackBranchCoords = when (navDelivery.branchId.lowercase()) {
                                            "thagarapuvalasa" -> 17.9265 to 83.4285
                                            "sangivalasa" -> 17.9216 to 83.4263
                                            else -> null
                                        }
                                        NavigateScreen(
                                            delivery = navDelivery,
                                            branchLatitude = branchInfo?.latitude ?: fallbackBranchCoords?.first,
                                            branchLongitude = branchInfo?.longitude ?: fallbackBranchCoords?.second,
                                            riderLatitude = state.riderLatitude,
                                            riderLongitude = state.riderLongitude,
                                            onBack = { viewModel.navigateBack() },
                                            onLaunchDirections = onOpenMaps,
                                            onCallCustomer = onOpenDialer,
                                        )
                                    }
                                    is AppScreenKey.Detail -> {
                                        val selected = state.selectedDelivery ?: return@AnimatedContent
                                        val branchInfo = state.branchContacts.firstOrNull {
                                            it.id.equals(selected.branchId, ignoreCase = true)
                                        }
                                        val fallbackBranchCoords = when (selected.branchId.lowercase()) {
                                            "thagarapuvalasa" -> 17.9265 to 83.4285
                                            "sangivalasa" -> 17.9216 to 83.4263
                                            else -> null
                                        }
                                        OrderDetailScreen(
                                            delivery = selected,
                                            isBusy = state.isActionBusy,
                                            isOnline = state.isOnline,
                                            locationSharingActive = state.locationSharingActive,
                                            locationPermissionGranted = state.locationPermissionGranted,
                                            branchLatitude = branchInfo?.latitude ?: fallbackBranchCoords?.first,
                                            branchLongitude = branchInfo?.longitude ?: fallbackBranchCoords?.second,
                                            riderLatitude = state.riderLatitude,
                                            riderLongitude = state.riderLongitude,
                                            onRequestLocationPermission = onRequestLocationPermission,
                                            onBack = { viewModel.navigateBack() },
                                            onAccept = { viewModel.acceptDelivery(selected.id) },
                                            onPickup = { viewModel.pickupDelivery(selected.id) },
                                            onOpenOtp = { viewModel.openOtpConfirmation(selected.id) },
                                            onCollectCod = { viewModel.openCollectPayment(selected.id) },
                                            onOpenNavigate = { viewModel.openNavigation(selected.id) },
                                            onNavigate = {
                                                selected.navigationTarget?.let(onOpenMaps)
                                            },
                                            onCallCustomer = onOpenDialer,
                                        )
                                    }
                                    is AppScreenKey.Tab -> when (key.tab) {
                                        RiderTab.HOME -> HomeScreen(
                                            state = state,
                                            onToggleAvailability = viewModel::toggleAvailability,
                                            onRefresh = { viewModel.refreshDeliveries(silent = false) },
                                            onOpenOrders = viewModel::openOrdersWithFilter,
                                            onOpenDelivery = { d -> viewModel.openDelivery(d.id) },
                                            onAcceptDelivery = { id -> viewModel.acceptDelivery(id) },
                                            onOpenTab = viewModel::selectTab,
                                            onOpenNotifications = { viewModel.openSecondary(SecondaryScreen.NOTIFICATIONS) },
                                            onCallSupport = {
                                                if (state.primarySupportPhone.isNotBlank()) {
                                                    onOpenDialer(state.primarySupportPhone)
                                                }
                                            },
                                        )
                                        RiderTab.ORDERS -> OrdersScreen(
                                            state = state,
                                            onBack = { viewModel.selectTab(RiderTab.HOME) },
                                            onSelectFilter = viewModel::selectOrderFilter,
                                            onOpenDelivery = { d -> viewModel.openDelivery(d.id) },
                                        )
                                        RiderTab.PROFILE -> ProfileScreen(
                                            state = state,
                                            notificationsEnabled = notificationsEnabled,
                                            locationEnabled = state.locationPermissionGranted,
                                            onBack = { viewModel.selectTab(RiderTab.HOME) },
                                            onToggleAvailability = viewModel::toggleAvailability,
                                            onSelectTheme = viewModel::setThemeMode,
                                            onOpenOrders = viewModel::openOrdersWithFilter,
                                            onOpenSecondary = viewModel::openSecondary,
                                            onOpenNotificationSettings = onRequestNotificationSettings,
                                            onRequestLocationPermission = onRequestLocationPermission,
                                            onCallSupport = {
                                                if (state.primarySupportPhone.isNotBlank()) {
                                                    onOpenDialer(state.primarySupportPhone)
                                                }
                                            },
                                            onLogout = viewModel::logout,
                                        )
                                    }
                                    else -> {}
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    val update = state.availableUpdate
    if (update != null && update.isUpdateAvailable(BuildConfig.VERSION_CODE, BuildConfig.VERSION_NAME)) {
        val force = update.isForceUpdate(BuildConfig.VERSION_CODE)
        AlertDialog(
            onDismissRequest = { if (!force) viewModel.dismissAvailableUpdate() },
            containerColor = MfcColors.Card,
            title = {
                Text(
                    text = if (force) "Update Required" else "Update Available",
                    fontWeight = FontWeight.Bold,
                    color = MfcColors.Espresso,
                )
            },
            text = {
                Text(
                    text = "MFC Rider ${update.latestVersionName} is available (you have ${BuildConfig.VERSION_NAME}).\n\n${update.releaseNotes}",
                    fontSize = 13.5.sp,
                    color = MfcColors.Ink,
                )
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        update.downloadUrl?.let(onOpenExternalUrl)
                        if (!force) viewModel.dismissAvailableUpdate()
                    },
                    enabled = !update.downloadUrl.isNullOrBlank(),
                ) {
                    Text(
                        text = if (update.downloadUrl.isNullOrBlank()) "Contact Branch" else "Update Now",
                        color = MfcColors.Saffron,
                        fontWeight = FontWeight.Bold,
                    )
                }
            },
            dismissButton = if (!force) {
                {
                    TextButton(onClick = { viewModel.dismissAvailableUpdate() }) {
                        Text("Later", color = MfcColors.Muted, fontWeight = FontWeight.SemiBold)
                    }
                }
            } else null,
        )
    }
}

private fun hasNotificationPermission(context: Context): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
    return ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.POST_NOTIFICATIONS
    ) == PackageManager.PERMISSION_GRANTED
}
