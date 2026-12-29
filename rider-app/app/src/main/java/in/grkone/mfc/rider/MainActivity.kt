package `in`.grkone.mfc.rider

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.ReceiptLong
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.ReceiptLong
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import `in`.grkone.mfc.rider.push.MfcFirebaseMessagingService
import `in`.grkone.mfc.rider.ui.RiderTab
import `in`.grkone.mfc.rider.ui.RiderViewModel
import `in`.grkone.mfc.rider.ui.screens.ConfirmDeliveryScreen
import `in`.grkone.mfc.rider.ui.screens.HomeScreen
import `in`.grkone.mfc.rider.ui.screens.LoginScreen
import `in`.grkone.mfc.rider.ui.screens.OrderDetailScreen
import `in`.grkone.mfc.rider.ui.screens.OrdersScreen
import `in`.grkone.mfc.rider.ui.screens.ProfileScreen
import `in`.grkone.mfc.rider.ui.theme.MfcColors
import `in`.grkone.mfc.rider.ui.theme.MfcRiderTheme

class MainActivity : ComponentActivity() {
    private val viewModel: RiderViewModel by viewModels()

    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) viewModel.syncFcmToken()
    }

    private val locationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val granted = results[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            results[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        viewModel.onLocationPermissionResult(granted)
    }

    private fun requestLocationPermission() {
        locationPermissionLauncher.launch(
            arrayOf(
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION,
            )
        )
    }

    private val deliveryReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            viewModel.refreshDeliveries(silent = true)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        val splashScreen = installSplashScreen()
        super.onCreate(savedInstanceState)
        splashScreen.setKeepOnScreenCondition { viewModel.uiState.value.checkingSession }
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
            MfcRiderTheme {
                MfcRiderAppRoot(
                    viewModel = viewModel,
                    onRequestNotificationSettings = { openNotificationSettings() },
                    onRequestLocationPermission = { requestLocationPermission() },
                    onOpenDialer = { phone -> openDialer(phone) },
                    onOpenMaps = { target -> openMaps(target) },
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

    private fun openDialer(phone: String) {
        val clean = phone.replace(Regex("[^+0-9]"), "")
        if (clean.isBlank()) return
        runCatching {
            startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$clean")))
        }
    }

    private fun openMaps(address: String) {
        val uri = Uri.parse(
            "https://www.google.com/maps/search/?api=1&query=${Uri.encode(address)}"
        )
        runCatching {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        }
    }
}

@Composable
private fun MfcRiderAppRoot(
    viewModel: RiderViewModel,
    onRequestNotificationSettings: () -> Unit,
    onRequestLocationPermission: () -> Unit,
    onOpenDialer: (String) -> Unit,
    onOpenMaps: (String) -> Unit,
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val snackbarHostState = remember { SnackbarHostState() }
    val lifecycleOwner = LocalLifecycleOwner.current
    val context = LocalContext.current
    var notificationsEnabled by remember { mutableStateOf(hasNotificationPermission(context)) }

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_RESUME -> {
                    notificationsEnabled = hasNotificationPermission(context)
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

    if (state.checkingSession) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(MfcColors.Cream),
        )
        return
    }

    if (state.rider == null) {
        LoginScreen(
            isOnline = state.isOnline,
            isBusy = state.isActionBusy,
            errorMessage = state.loginError,
            onLogin = viewModel::login,
            onClearError = viewModel::clearLoginError,
        )
        return
    }

    val showBottomBar = state.selectedDeliveryId == null && state.confirmingOtpDeliveryId == null

    Scaffold(
        containerColor = MfcColors.Cream,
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
                        NavigationBarItem(
                            selected = selected,
                            onClick = { viewModel.selectTab(tab) },
                            icon = {
                                Icon(
                                    imageVector = if (selected) icons.first else icons.second,
                                    contentDescription = label,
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
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
        ) {
            val confirming = state.confirmingDelivery
            val selected = state.selectedDelivery
            when {
                confirming != null -> ConfirmDeliveryScreen(
                    delivery = confirming,
                    isBusy = state.isActionBusy,
                    isOnline = state.isOnline,
                    otpError = state.otpError,
                    onBack = { viewModel.navigateBack() },
                    onSubmitOtp = { otp -> viewModel.submitDeliveryOtp(confirming.id, otp) },
                    onClearError = viewModel::clearOtpError,
                )
                selected != null -> OrderDetailScreen(
                    delivery = selected,
                    isBusy = state.isActionBusy,
                    isOnline = state.isOnline,
                    locationSharingActive = state.locationSharingActive,
                    locationPermissionGranted = state.locationPermissionGranted,
                    onRequestLocationPermission = onRequestLocationPermission,
                    onBack = { viewModel.navigateBack() },
                    onAccept = { viewModel.acceptDelivery(selected.id) },
                    onPickup = { viewModel.pickupDelivery(selected.id) },
                    onOpenOtp = { viewModel.openOtpConfirmation(selected.id) },
                    onCollectCod = { viewModel.collectCod(selected) },
                    onNavigate = {
                        selected.navigationTarget?.let(onOpenMaps)
                    },
                    onCallCustomer = onOpenDialer,
                )
                state.tab == RiderTab.HOME -> HomeScreen(
                    state = state,
                    onToggleAvailability = viewModel::toggleAvailability,
                    onRefresh = { viewModel.refreshDeliveries(silent = false) },
                    onOpenOrders = viewModel::openOrdersWithFilter,
                    onOpenDelivery = { d -> viewModel.openDelivery(d.id) },
                    onOpenTab = viewModel::selectTab,
                    onCallSupport = {
                        if (state.primarySupportPhone.isNotBlank()) {
                            onOpenDialer(state.primarySupportPhone)
                        }
                    },
                )
                state.tab == RiderTab.ORDERS -> OrdersScreen(
                    state = state,
                    onBack = { viewModel.selectTab(RiderTab.HOME) },
                    onSelectFilter = viewModel::selectOrderFilter,
                    onOpenDelivery = { d -> viewModel.openDelivery(d.id) },
                )
                else -> ProfileScreen(
                    state = state,
                    notificationsEnabled = notificationsEnabled,
                    onBack = { viewModel.selectTab(RiderTab.HOME) },
                    onToggleAvailability = viewModel::toggleAvailability,
                    onOpenOrders = viewModel::openOrdersWithFilter,
                    onOpenNotificationSettings = onRequestNotificationSettings,
                    onCallSupport = {
                        if (state.primarySupportPhone.isNotBlank()) {
                            onOpenDialer(state.primarySupportPhone)
                        }
                    },
                    onLogout = viewModel::logout,
                )
            }
        }
    }
}

private fun hasNotificationPermission(context: Context): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
    return ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.POST_NOTIFICATIONS
    ) == PackageManager.PERMISSION_GRANTED
}
