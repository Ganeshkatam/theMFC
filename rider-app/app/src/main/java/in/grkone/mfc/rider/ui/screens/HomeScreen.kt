package `in`.grkone.mfc.rider.ui.screens

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.ChevronRight
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Inventory2
import androidx.compose.material.icons.rounded.ListAlt
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.ShoppingBag
import androidx.compose.material.icons.rounded.SupportAgent
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.grkone.mfc.rider.data.RiderDelivery
import `in`.grkone.mfc.rider.data.firstName
import `in`.grkone.mfc.rider.ui.OrderFilter
import `in`.grkone.mfc.rider.ui.RiderTab
import `in`.grkone.mfc.rider.ui.RiderUiState
import `in`.grkone.mfc.rider.ui.components.AnimatedPulseDot
import `in`.grkone.mfc.rider.ui.components.MfcRiderWordmark
import `in`.grkone.mfc.rider.ui.components.OfflineBanner
import `in`.grkone.mfc.rider.ui.components.mfcEntrance
import `in`.grkone.mfc.rider.ui.components.mfcPressScale
import `in`.grkone.mfc.rider.ui.theme.MfcColors
import java.time.LocalTime

private fun timeGreeting(): String = when (LocalTime.now().hour) {
    in 4..11 -> "Good Morning,"
    in 12..16 -> "Good Afternoon,"
    else -> "Good Evening,"
}

@Composable
fun HomeScreen(
    state: RiderUiState,
    onToggleAvailability: () -> Unit,
    onRefresh: () -> Unit,
    onOpenOrders: (OrderFilter) -> Unit,
    onOpenDelivery: (RiderDelivery) -> Unit,
    onOpenTab: (RiderTab) -> Unit,
    onCallSupport: () -> Unit,
) {
    val rider = state.rider ?: return
    val featuredOrder = state.activeDeliveries.firstOrNull()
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
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        // Top Brand Bar
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .mfcEntrance(delayMs = 0, offsetYDp = 10f),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            MfcRiderWordmark(compact = true)
            Surface(
                shape = CircleShape,
                color = MfcColors.Card,
                border = BorderStroke(1.dp, MfcColors.BorderWarm),
                shadowElevation = 2.dp,
            ) {
                IconButton(
                    onClick = onRefresh,
                    enabled = !state.isSyncing,
                    modifier = Modifier.size(40.dp),
                ) {
                    if (state.isSyncing) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(17.dp),
                            color = MfcColors.Saffron,
                            strokeWidth = 2.dp,
                        )
                    } else {
                        Icon(
                            imageVector = Icons.Rounded.Refresh,
                            contentDescription = "Refresh deliveries",
                            tint = MfcColors.Espresso,
                            modifier = Modifier.size(20.dp),
                        )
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

        // Greeting + Animated Online Switch Pill
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .mfcEntrance(delayMs = 50, offsetYDp = 12f),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = timeGreeting(),
                    fontSize = 13.5.sp,
                    fontWeight = FontWeight.Medium,
                    color = MfcColors.Muted,
                )
                Text(
                    text = rider.firstName(),
                    fontFamily = FontFamily.Serif,
                    fontWeight = FontWeight.Bold,
                    fontSize = 27.sp,
                    color = MfcColors.Espresso,
                )
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                modifier = Modifier
                    .clip(RoundedCornerShape(999.dp))
                    .background(statusBg)
                    .padding(start = 10.dp, end = 6.dp, top = 2.dp, bottom = 2.dp),
            ) {
                AnimatedPulseDot(
                    color = statusFg,
                    size = 7.dp,
                    active = rider.available && state.isOnline,
                )
                Text(
                    text = if (rider.available) "Online" else "Offline",
                    fontSize = 12.5.sp,
                    fontWeight = FontWeight.Bold,
                    color = statusFg,
                )
                Switch(
                    checked = rider.available,
                    onCheckedChange = { onToggleAvailability() },
                    enabled = !state.isActionBusy && state.isOnline,
                    colors = SwitchDefaults.colors(
                        checkedThumbColor = Color.White,
                        checkedTrackColor = MfcColors.OnlineGreen,
                        uncheckedThumbColor = Color.White,
                        uncheckedTrackColor = MfcColors.OfflineGray,
                    ),
                )
            }
        }

        // Real KPI Row (animated number roll)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .mfcEntrance(delayMs = 100, offsetYDp = 14f),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            KpiTile(
                modifier = Modifier.weight(1f),
                icon = Icons.Rounded.Inventory2,
                iconTint = MfcColors.Saffron,
                iconBg = MfcColors.SaffronTint,
                count = state.activeDeliveries.size,
                label = "Active Orders",
                onClick = { onOpenOrders(OrderFilter.ASSIGNED) },
            )
            KpiTile(
                modifier = Modifier.weight(1f),
                icon = Icons.Rounded.CheckCircle,
                iconTint = MfcColors.OnlineGreen,
                iconBg = MfcColors.OnlineGreenBg,
                count = state.completedDeliveries.size,
                label = "Delivered",
                onClick = { onOpenOrders(OrderFilter.COMPLETED) },
            )
        }

        // Featured Next Assignment Banner
        Box(modifier = Modifier.mfcEntrance(delayMs = 150, offsetYDp = 16f)) {
            if (featuredOrder != null) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .mfcPressScale()
                        .clip(RoundedCornerShape(20.dp))
                        .background(
                            Brush.linearGradient(
                                colors = listOf(MfcColors.Saffron, MfcColors.SaffronDeep)
                            )
                        )
                        .clickable { onOpenDelivery(featuredOrder) }
                        .padding(18.dp),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(14.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(48.dp)
                                .clip(CircleShape)
                                .background(Color.White.copy(alpha = 0.2f)),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.ShoppingBag,
                                contentDescription = null,
                                tint = Color.White,
                                modifier = Modifier.size(23.dp),
                            )
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                AnimatedPulseDot(
                                    color = Color.White,
                                    size = 6.dp,
                                    active = true,
                                )
                                Text(
                                    text = if (featuredOrder.status.name == "PICKED_UP") {
                                        "DELIVERY IN PROGRESS"
                                    } else {
                                        "ACTIVE ORDER ASSIGNED"
                                    },
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 11.sp,
                                    letterSpacing = 0.8.sp,
                                    color = Color.White.copy(alpha = 0.9f),
                                )
                            }
                            Spacer(Modifier.height(2.dp))
                            Text(
                                text = "Order #${featuredOrder.orderId}",
                                fontSize = 17.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color.White,
                            )
                            Text(
                                text = "${featuredOrder.displayBranch} · ${featuredOrder.displayAmount}",
                                fontSize = 12.5.sp,
                                color = Color.White.copy(alpha = 0.86f),
                            )
                        }
                        Icon(
                            imageVector = Icons.Rounded.ChevronRight,
                            contentDescription = null,
                            tint = Color.White,
                        )
                    }
                }
            } else {
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    color = MfcColors.Card,
                    shape = RoundedCornerShape(20.dp),
                    border = BorderStroke(1.dp, MfcColors.BorderWarm),
                    shadowElevation = 2.dp,
                ) {
                    Column(
                        modifier = Modifier.padding(20.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        AnimatedPulseDot(
                            color = if (rider.available) MfcColors.OnlineGreen else MfcColors.OfflineGray,
                            size = 9.dp,
                            active = rider.available && state.isOnline,
                        )
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = if (rider.available) "Ready for Orders" else "You're Currently Offline",
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.5.sp,
                            color = MfcColors.Espresso,
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = if (rider.available) {
                                "New MFC delivery assignments will alert you right away."
                            } else {
                                "Switch Online above to start receiving delivery assignments."
                            },
                            fontSize = 12.5.sp,
                            color = MfcColors.Muted,
                        )
                    }
                }
            }
        }

        // 2x2 Quick Actions Grid with elevated white tiles & spring press
        Column(
            modifier = Modifier.mfcEntrance(delayMs = 200, offsetYDp = 16f),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                QuickActionTile(
                    modifier = Modifier.weight(1f),
                    icon = Icons.Rounded.ListAlt,
                    label = "My Orders",
                    subtitle = "Assigned & active",
                    onClick = { onOpenOrders(OrderFilter.ASSIGNED) },
                )
                QuickActionTile(
                    modifier = Modifier.weight(1f),
                    icon = Icons.Rounded.History,
                    label = "Order History",
                    subtitle = "Completed drops",
                    onClick = { onOpenOrders(OrderFilter.COMPLETED) },
                )
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                QuickActionTile(
                    modifier = Modifier.weight(1f),
                    icon = Icons.Rounded.Person,
                    label = "Profile",
                    subtitle = "Theme & settings",
                    onClick = { onOpenTab(RiderTab.PROFILE) },
                )
                QuickActionTile(
                    modifier = Modifier.weight(1f),
                    icon = Icons.Rounded.SupportAgent,
                    label = "Support",
                    subtitle = "Call branch desk",
                    onClick = onCallSupport,
                )
            }
        }

        if (!state.lastSyncedLabel.isNullOrBlank()) {
            Text(
                text = "Last synced at ${state.lastSyncedLabel}",
                fontSize = 11.5.sp,
                color = MfcColors.Muted,
                modifier = Modifier.align(Alignment.CenterHorizontally),
            )
        }
        Spacer(Modifier.height(8.dp))
    }
}

@Composable
private fun KpiTile(
    modifier: Modifier = Modifier,
    icon: ImageVector,
    iconTint: Color,
    iconBg: Color,
    count: Int,
    label: String,
    onClick: () -> Unit,
) {
    Surface(
        modifier = modifier
            .mfcPressScale()
            .clickable(onClick = onClick),
        color = MfcColors.Card,
        shape = RoundedCornerShape(20.dp),
        border = BorderStroke(1.dp, MfcColors.BorderWarm),
        shadowElevation = 2.dp,
    ) {
        Column(
            modifier = Modifier.padding(vertical = 18.dp, horizontal = 12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(CircleShape)
                    .background(iconBg),
                contentAlignment = Alignment.Center,
            ) {
                Icon(icon, contentDescription = null, tint = iconTint, modifier = Modifier.size(21.dp))
            }
            AnimatedContent(
                targetState = count,
                transitionSpec = {
                    (slideInVertically { -it / 2 } + fadeIn(tween(220))) togetherWith
                        (slideOutVertically { it / 2 } + fadeOut(tween(180)))
                },
                label = "kpi_count_$label",
            ) { value ->
                Text(
                    text = value.toString(),
                    fontSize = 27.sp,
                    fontWeight = FontWeight.Bold,
                    color = MfcColors.Espresso,
                )
            }
            Text(
                text = label,
                fontSize = 12.5.sp,
                fontWeight = FontWeight.Medium,
                color = MfcColors.Muted,
            )
        }
    }
}

@Composable
private fun QuickActionTile(
    modifier: Modifier = Modifier,
    icon: ImageVector,
    label: String,
    subtitle: String,
    onClick: () -> Unit,
) {
    Surface(
        modifier = modifier
            .mfcPressScale()
            .clickable(onClick = onClick),
        color = MfcColors.Card,
        shape = RoundedCornerShape(18.dp),
        border = BorderStroke(1.dp, MfcColors.BorderWarm),
        shadowElevation = 2.dp,
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(38.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(MfcColors.SaffronTint),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = MfcColors.Saffron,
                    modifier = Modifier.size(20.dp),
                )
            }
            Column {
                Text(
                    text = label,
                    fontSize = 14.5.sp,
                    fontWeight = FontWeight.Bold,
                    color = MfcColors.Espresso,
                )
                Text(
                    text = subtitle,
                    fontSize = 11.5.sp,
                    color = MfcColors.Muted,
                )
            }
        }
    }
}
