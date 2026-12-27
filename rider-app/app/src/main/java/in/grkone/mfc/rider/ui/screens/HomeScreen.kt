package `in`.grkone.mfc.rider.ui.screens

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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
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
import `in`.grkone.mfc.rider.ui.components.MfcRiderWordmark
import `in`.grkone.mfc.rider.ui.components.OfflineBanner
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

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MfcColors.Cream)
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        // Top Brand Bar
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            MfcRiderWordmark(compact = true)
            IconButton(
                onClick = onRefresh,
                enabled = !state.isSyncing,
            ) {
                if (state.isSyncing) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(18.dp),
                        color = MfcColors.Saffron,
                        strokeWidth = 2.dp,
                    )
                } else {
                    Icon(
                        imageVector = Icons.Rounded.Refresh,
                        contentDescription = "Refresh deliveries",
                        tint = MfcColors.Espresso,
                    )
                }
            }
        }

        if (!state.isOnline) {
            OfflineBanner()
        }

        // Greeting + Online Switch
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = timeGreeting(),
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Medium,
                    color = MfcColors.Ink,
                )
                Text(
                    text = rider.firstName(),
                    fontFamily = FontFamily.Serif,
                    fontWeight = FontWeight.Bold,
                    fontSize = 26.sp,
                    color = MfcColors.Espresso,
                )
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier
                    .clip(RoundedCornerShape(999.dp))
                    .background(if (rider.available) MfcColors.OnlineGreenBg else Color(0xFFECEAE6))
                    .padding(start = 12.dp, end = 6.dp, top = 2.dp, bottom = 2.dp),
            ) {
                Text(
                    text = if (rider.available) "Online" else "Offline",
                    fontSize = 12.5.sp,
                    fontWeight = FontWeight.Bold,
                    color = if (rider.available) MfcColors.OnlineGreen else MfcColors.OfflineGray,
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

        // Real KPI Row (NO Earnings!)
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            KpiTile(
                modifier = Modifier.weight(1f),
                icon = Icons.Rounded.Inventory2,
                iconTint = MfcColors.Saffron,
                iconBg = MfcColors.SaffronTint,
                count = state.activeDeliveries.size.toString(),
                label = "Active Orders",
                onClick = { onOpenOrders(OrderFilter.ASSIGNED) },
            )
            KpiTile(
                modifier = Modifier.weight(1f),
                icon = Icons.Rounded.CheckCircle,
                iconTint = MfcColors.OnlineGreen,
                iconBg = MfcColors.OnlineGreenBg,
                count = state.completedDeliveries.size.toString(),
                label = "Delivered",
                onClick = { onOpenOrders(OrderFilter.COMPLETED) },
            )
        }

        // Featured Next Assignment Banner
        if (featuredOrder != null) {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { onOpenDelivery(featuredOrder) },
                color = Color(0xFFFFEEDF),
                shape = RoundedCornerShape(18.dp),
                border = BorderStroke(1.dp, Color(0xFFF3CFAF)),
            ) {
                Row(
                    modifier = Modifier.padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .size(46.dp)
                            .clip(CircleShape)
                            .background(MfcColors.Saffron),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.ShoppingBag,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(22.dp),
                        )
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = if (featuredOrder.status.name == "PICKED_UP") {
                                "Delivery In Progress"
                            } else {
                                "Active Order Assigned"
                            },
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.5.sp,
                            color = MfcColors.Espresso,
                        )
                        Text(
                            text = "Order #${featuredOrder.orderId}",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Medium,
                            color = MfcColors.Ink,
                        )
                        Text(
                            text = "${featuredOrder.displayBranch} · ${featuredOrder.displayAmount}",
                            fontSize = 12.sp,
                            color = MfcColors.Muted,
                        )
                    }
                    Icon(
                        imageVector = Icons.Rounded.ChevronRight,
                        contentDescription = null,
                        tint = MfcColors.SaffronDeep,
                    )
                }
            }
        } else {
            Surface(
                modifier = Modifier.fillMaxWidth(),
                color = MfcColors.Card,
                shape = RoundedCornerShape(18.dp),
                border = BorderStroke(1.dp, MfcColors.BorderWarm),
            ) {
                Column(
                    modifier = Modifier.padding(18.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text(
                        text = if (rider.available) "Ready for Orders" else "You're Currently Offline",
                        fontWeight = FontWeight.Bold,
                        fontSize = 15.sp,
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

        // 2x2 Quick Actions Grid (no Earnings!)
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                QuickActionTile(
                    modifier = Modifier.weight(1f),
                    icon = Icons.Rounded.ListAlt,
                    label = "My Orders",
                    onClick = { onOpenOrders(OrderFilter.ASSIGNED) },
                )
                QuickActionTile(
                    modifier = Modifier.weight(1f),
                    icon = Icons.Rounded.History,
                    label = "Order History",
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
                    onClick = { onOpenTab(RiderTab.PROFILE) },
                )
                QuickActionTile(
                    modifier = Modifier.weight(1f),
                    icon = Icons.Rounded.SupportAgent,
                    label = "Support",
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
    count: String,
    label: String,
    onClick: () -> Unit,
) {
    Surface(
        modifier = modifier.clickable(onClick = onClick),
        color = MfcColors.Card,
        shape = RoundedCornerShape(18.dp),
        border = BorderStroke(1.dp, MfcColors.BorderWarm),
    ) {
        Column(
            modifier = Modifier.padding(vertical = 16.dp, horizontal = 12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(38.dp)
                    .clip(CircleShape)
                    .background(iconBg),
                contentAlignment = Alignment.Center,
            ) {
                Icon(icon, contentDescription = null, tint = iconTint, modifier = Modifier.size(20.dp))
            }
            Text(
                text = count,
                fontSize = 26.sp,
                fontWeight = FontWeight.Bold,
                color = MfcColors.Espresso,
            )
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
    onClick: () -> Unit,
) {
    Surface(
        modifier = modifier.clickable(onClick = onClick),
        color = MfcColors.Card,
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.dp, MfcColors.BorderWarm),
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 18.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = MfcColors.Saffron,
                modifier = Modifier.size(24.dp),
            )
            Text(
                text = label,
                fontSize = 14.5.sp,
                fontWeight = FontWeight.SemiBold,
                color = MfcColors.Espresso,
            )
        }
    }
}
