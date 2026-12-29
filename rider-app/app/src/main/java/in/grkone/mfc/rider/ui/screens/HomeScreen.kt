package `in`.grkone.mfc.rider.ui.screens

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.ShoppingBag
import androidx.compose.material.icons.rounded.SupportAgent
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.grkone.mfc.rider.data.DeliveryStatus
import `in`.grkone.mfc.rider.data.RiderDelivery
import `in`.grkone.mfc.rider.data.firstName
import `in`.grkone.mfc.rider.data.initials
import `in`.grkone.mfc.rider.ui.OrderFilter
import `in`.grkone.mfc.rider.ui.RiderTab
import `in`.grkone.mfc.rider.ui.RiderUiState
import `in`.grkone.mfc.rider.ui.components.AnimatedPulseDot
import `in`.grkone.mfc.rider.ui.components.OfflineBanner
import `in`.grkone.mfc.rider.ui.components.RiderAvatarImage
import `in`.grkone.mfc.rider.ui.components.RiderScooterIllustration
import `in`.grkone.mfc.rider.ui.components.deliveryItemCount
import `in`.grkone.mfc.rider.ui.components.formatDistanceKm
import `in`.grkone.mfc.rider.ui.components.mfcEntrance
import `in`.grkone.mfc.rider.ui.components.mfcGentleFloat
import `in`.grkone.mfc.rider.ui.components.mfcPressScale
import `in`.grkone.mfc.rider.ui.components.mfcSpin
import `in`.grkone.mfc.rider.ui.theme.MfcColors

@Composable
fun HomeScreen(
    state: RiderUiState,
    onToggleAvailability: () -> Unit,
    onRefresh: () -> Unit,
    onOpenOrders: (OrderFilter) -> Unit,
    onOpenDelivery: (RiderDelivery) -> Unit,
    onAcceptDelivery: (String) -> Unit = {},
    onOpenTab: (RiderTab) -> Unit,
    onOpenNotifications: () -> Unit = {},
    onCallSupport: () -> Unit,
) {
    val rider = state.rider ?: return
    val newOrders = state.newDeliveries
    val ongoingOrders = state.ongoingDeliveries
    var selectedTab by rememberSaveable { mutableIntStateOf(0) }

    val statusBg by animateColorAsState(
        targetValue = if (rider.available) MfcColors.OnlineGreenBg else MfcColors.OfflineBg,
        animationSpec = tween(260),
        label = "online_pill_bg",
    )
    val statusFg by animateColorAsState(
        targetValue = if (rider.available) MfcColors.OnlineGreen else MfcColors.OfflineGray,
        animationSpec = tween(260),
        label = "online_pill_fg",
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        // Greeting Header matching mockup: Avatar + Hello, <Name> + Online pill + Refresh / Support
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .mfcEntrance(delayMs = 0, offsetYDp = 10f),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(48.dp)
                    .mfcPressScale(0.92f)
                    .clip(CircleShape)
                    .border(1.5.dp, MfcColors.Saffron.copy(alpha = 0.45f), CircleShape)
                    .clickable { onOpenTab(RiderTab.PROFILE) },
                contentAlignment = Alignment.Center,
            ) {
                RiderAvatarImage(
                    avatarUrl = rider.avatarUrl,
                    initials = rider.initials(),
                    initialsSize = 16.sp,
                    modifier = Modifier.fillMaxSize(),
                )
            }

            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Text(
                    text = "Hello, ${rider.firstName()} 👋",
                    fontFamily = FontFamily.Serif,
                    fontWeight = FontWeight.Bold,
                    fontSize = 20.sp,
                    color = MfcColors.Espresso,
                )
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                    modifier = Modifier
                        .mfcPressScale(0.94f)
                        .clip(RoundedCornerShape(999.dp))
                        .background(statusBg)
                        .clickable(enabled = !state.isActionBusy && state.isOnline) { onToggleAvailability() }
                        .padding(horizontal = 10.dp, vertical = 3.dp),
                ) {
                    AnimatedPulseDot(
                        color = statusFg,
                        size = 6.5.dp,
                        active = rider.available && state.isOnline,
                    )
                    Text(
                        text = if (rider.available) "Online" else "Offline",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = statusFg,
                    )
                    Icon(
                        imageVector = Icons.Rounded.KeyboardArrowDown,
                        contentDescription = "Toggle status",
                        tint = statusFg,
                        modifier = Modifier.size(15.dp),
                    )
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Surface(
                    modifier = Modifier.mfcPressScale(0.90f),
                    shape = CircleShape,
                    color = MfcColors.Card,
                    border = BorderStroke(1.dp, MfcColors.BorderWarm),
                ) {
                    IconButton(
                        onClick = onRefresh,
                        enabled = !state.isSyncing,
                        modifier = Modifier.size(40.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Refresh,
                            contentDescription = "Refresh orders",
                            tint = if (state.isSyncing) MfcColors.Saffron else MfcColors.Espresso,
                            modifier = Modifier
                                .size(20.dp)
                                .mfcSpin(spinning = state.isSyncing),
                        )
                    }
                }
                Surface(
                    modifier = Modifier.mfcPressScale(0.90f),
                    shape = CircleShape,
                    color = MfcColors.Card,
                    border = BorderStroke(1.dp, MfcColors.BorderWarm),
                ) {
                    Box {
                        IconButton(
                            onClick = onOpenNotifications,
                            modifier = Modifier.size(40.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Notifications,
                                contentDescription = "Notifications",
                                tint = MfcColors.Espresso,
                                modifier = Modifier.size(20.dp),
                            )
                        }
                        if (state.unreadNotificationCount > 0) {
                            Box(
                                modifier = Modifier
                                    .align(Alignment.TopEnd)
                                    .padding(top = 7.dp, end = 7.dp)
                                    .size(9.dp)
                                    .clip(CircleShape)
                                    .background(MfcColors.Saffron)
                            )
                        }
                    }
                }
                if (state.primarySupportPhone.isNotBlank()) {
                    Surface(
                        modifier = Modifier.mfcPressScale(0.90f),
                        shape = CircleShape,
                        color = MfcColors.Card,
                        border = BorderStroke(1.dp, MfcColors.BorderWarm),
                    ) {
                        IconButton(
                            onClick = onCallSupport,
                            modifier = Modifier.size(40.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.SupportAgent,
                                contentDescription = "Call branch support",
                                tint = MfcColors.Espresso,
                                modifier = Modifier.size(20.dp),
                            )
                        }
                    }
                }
            }
        }

        AnimatedVisibility(
            visible = !state.isOnline,
            enter = expandVertically() + fadeIn(),
            exit = shrinkVertically() + fadeOut(),
        ) {
            OfflineBanner()
        }

        // Tabbed underline bar: New Orders (N) | Ongoing (N)
        Column(modifier = Modifier.fillMaxWidth()) {
            Row(modifier = Modifier.fillMaxWidth()) {
                HomeUnderlineTab(
                    label = "New Orders (${newOrders.size})",
                    selected = selectedTab == 0,
                    onClick = { selectedTab = 0 },
                    modifier = Modifier.weight(1f),
                )
                HomeUnderlineTab(
                    label = "Ongoing (${ongoingOrders.size})",
                    selected = selectedTab == 1,
                    onClick = { selectedTab = 1 },
                    modifier = Modifier.weight(1f),
                )
            }
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(1.dp)
                    .background(MfcColors.BorderWarm)
            )
        }

        // Orders List or Empty State
        AnimatedContent(
            targetState = selectedTab,
            transitionSpec = { fadeIn(tween(220)) togetherWith fadeOut(tween(160)) },
            label = "home_tab_orders",
        ) { tabIdx ->
            val list = if (tabIdx == 0) newOrders else ongoingOrders
            if (list.isEmpty()) {
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .mfcEntrance(delayMs = 40, offsetYDp = 12f),
                    color = MfcColors.Card,
                    shape = RoundedCornerShape(20.dp),
                    border = BorderStroke(1.dp, MfcColors.BorderWarm),
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 20.dp, vertical = 28.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        AnimatedPulseDot(
                            color = if (rider.available) MfcColors.OnlineGreen else MfcColors.OfflineGray,
                            size = 9.dp,
                            active = rider.available && state.isOnline,
                        )
                        Text(
                            text = when {
                                !rider.available -> "You're Currently Offline"
                                tabIdx == 0 -> "No New Orders Right Now"
                                else -> "No Ongoing Deliveries"
                            },
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.5.sp,
                            color = MfcColors.Espresso,
                        )
                        Text(
                            text = when {
                                !rider.available -> "Tap Offline above to switch Online and receive orders."
                                tabIdx == 0 -> "New MFC delivery requests will show up here automatically."
                                else -> "Accepted and picked-up orders appear here."
                            },
                            fontSize = 12.5.sp,
                            color = MfcColors.Muted,
                        )
                        if (state.completedDeliveries.isNotEmpty()) {
                            Spacer(Modifier.height(4.dp))
                            Text(
                                text = "View ${state.completedDeliveries.size} completed",
                                fontSize = 12.5.sp,
                                fontWeight = FontWeight.Bold,
                                color = MfcColors.Saffron,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(999.dp))
                                    .clickable { onOpenOrders(OrderFilter.COMPLETED) }
                                    .padding(horizontal = 12.dp, vertical = 6.dp),
                            )
                        }
                    }
                }
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    list.forEachIndexed { idx, delivery ->
                        val branchInfo = state.branchContacts.firstOrNull {
                            it.id.equals(delivery.branchId, ignoreCase = true)
                        }
                        val distance = formatDistanceKm(
                            fromLat = state.riderLatitude ?: branchInfo?.latitude,
                            fromLng = state.riderLongitude ?: branchInfo?.longitude,
                            toLat = delivery.deliveryLatitude,
                            toLng = delivery.deliveryLongitude,
                        )
                        HomeOrderCard(
                            delivery = delivery,
                            distanceLabel = distance,
                            isNewOrder = delivery.status == DeliveryStatus.ASSIGNED || delivery.status == DeliveryStatus.UNASSIGNED,
                            isBusy = state.isActionBusy,
                            isOnline = state.isOnline,
                            modifier = Modifier.mfcEntrance(
                                delayMs = (idx * 45).coerceAtMost(180),
                                offsetYDp = 12f,
                            ),
                            onOpen = { onOpenDelivery(delivery) },
                            onAccept = { onAcceptDelivery(delivery.id) },
                        )
                    }
                }
            }
        }

        // Subtle scooter illustration accent matching the mockup bottom feel
        RiderScooterIllustration(
            subtle = true,
            modifier = Modifier
                .padding(top = 8.dp)
                .mfcGentleFloat(amplitudeDp = 2.5f, durationMs = 3000),
        )

        if (!state.lastSyncedLabel.isNullOrBlank()) {
            Text(
                text = "Synced at ${state.lastSyncedLabel}",
                fontSize = 11.5.sp,
                color = MfcColors.Muted,
                modifier = Modifier.align(Alignment.CenterHorizontally),
            )
        }
        Spacer(Modifier.height(6.dp))
    }
}

@Composable
private fun HomeUnderlineTab(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val textColor by animateColorAsState(
        targetValue = if (selected) MfcColors.Espresso else MfcColors.Muted,
        animationSpec = tween(200),
        label = "home_tab_txt",
    )
    val barColor by animateColorAsState(
        targetValue = if (selected) MfcColors.Saffron else Color.Transparent,
        animationSpec = tween(220),
        label = "home_tab_bar",
    )
    Column(
        modifier = modifier
            .clickable(onClick = onClick)
            .padding(top = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(
            text = label,
            fontSize = 14.sp,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
            color = textColor,
            maxLines = 1,
        )
        Spacer(Modifier.height(10.dp))
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(3.dp)
                .clip(RoundedCornerShape(topStart = 3.dp, topEnd = 3.dp))
                .background(barColor)
        )
    }
}

@Composable
private fun HomeOrderCard(
    delivery: RiderDelivery,
    distanceLabel: String?,
    isNewOrder: Boolean,
    isBusy: Boolean,
    isOnline: Boolean,
    modifier: Modifier = Modifier,
    onOpen: () -> Unit,
    onAccept: () -> Unit,
) {
    val items = deliveryItemCount(delivery)
    val itemsLabel = if (items == 1) "1 item" else "$items items"

    Surface(
        modifier = modifier
            .fillMaxWidth()
            .mfcPressScale(0.985f)
            .clickable(onClick = onOpen),
        color = MfcColors.Card,
        shape = RoundedCornerShape(18.dp),
        border = BorderStroke(1.dp, MfcColors.BorderWarm),
        shadowElevation = 2.dp,
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.Top,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(MfcColors.SaffronTint),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = Icons.Rounded.ShoppingBag,
                        contentDescription = null,
                        tint = MfcColors.Saffron,
                        modifier = Modifier.size(20.dp),
                    )
                }

                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    Text(
                        text = "Order #${delivery.orderId}",
                        fontWeight = FontWeight.Bold,
                        fontSize = 15.sp,
                        color = MfcColors.Espresso,
                    )
                    Text(
                        text = delivery.displayBranch,
                        fontSize = 12.5.sp,
                        color = MfcColors.Muted,
                    )
                }

                if (!distanceLabel.isNullOrBlank()) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(3.dp),
                        modifier = Modifier
                            .clip(RoundedCornerShape(999.dp))
                            .background(MfcColors.SaffronTint)
                            .padding(horizontal = 9.dp, vertical = 4.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.LocationOn,
                            contentDescription = null,
                            tint = MfcColors.SaffronDeep,
                            modifier = Modifier.size(13.dp),
                        )
                        Text(
                            text = distanceLabel,
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Bold,
                            color = MfcColors.SaffronDeep,
                        )
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    text = "$itemsLabel · ${delivery.displayAmount}",
                    fontSize = 13.5.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = MfcColors.Ink,
                )

                Button(
                    onClick = if (isNewOrder) onAccept else onOpen,
                    enabled = if (isNewOrder) (!isBusy && isOnline) else true,
                    shape = RoundedCornerShape(10.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MfcColors.Saffron,
                        contentColor = Color.White,
                    ),
                    modifier = Modifier
                        .height(36.dp)
                        .width(96.dp)
                        .mfcPressScale(0.94f),
                    contentPadding = androidx.compose.foundation.layout.PaddingValues(0.dp),
                ) {
                    Text(
                        text = if (isNewOrder) "Accept" else "View",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                    )
                }
            }
        }
    }
}
