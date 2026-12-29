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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.ChevronRight
import androidx.compose.material.icons.rounded.ShoppingBag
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.grkone.mfc.rider.data.DeliveryStatus
import `in`.grkone.mfc.rider.data.RiderDelivery
import `in`.grkone.mfc.rider.ui.OrderFilter
import `in`.grkone.mfc.rider.ui.RiderUiState
import `in`.grkone.mfc.rider.ui.components.DeliveryStatusBadge
import `in`.grkone.mfc.rider.ui.components.OfflineBanner
import `in`.grkone.mfc.rider.ui.components.formatOrderTime
import `in`.grkone.mfc.rider.ui.components.isOrderToday
import `in`.grkone.mfc.rider.ui.components.mfcEntrance
import `in`.grkone.mfc.rider.ui.components.mfcPressScale
import `in`.grkone.mfc.rider.ui.theme.MfcColors

@Composable
fun OrdersScreen(
    state: RiderUiState,
    onBack: () -> Unit,
    onSelectFilter: (OrderFilter) -> Unit,
    onOpenDelivery: (RiderDelivery) -> Unit,
) {
    // 0 = Today, 1 = All Orders (defaulting to All Orders when user jumped straight to history)
    var periodTab by rememberSaveable { mutableIntStateOf(1) }

    Column(modifier = Modifier.fillMaxSize()) {
        // Header
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(
                onClick = onBack,
                modifier = Modifier.mfcPressScale(0.88f),
            ) {
                Icon(
                    imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                    contentDescription = "Back",
                    tint = MfcColors.Espresso,
                )
            }
            Text(
                text = "My Orders",
                fontWeight = FontWeight.Bold,
                fontSize = 19.sp,
                color = MfcColors.Espresso,
            )
        }

        AnimatedVisibility(
            visible = !state.isOnline,
            enter = expandVertically() + fadeIn(),
            exit = shrinkVertically() + fadeOut(),
        ) {
            Box(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
                OfflineBanner()
            }
        }

        // Rounded Segmented Toggle: Today | All Orders
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 6.dp),
            shape = RoundedCornerShape(999.dp),
            color = MfcColors.Card,
            border = BorderStroke(1.dp, MfcColors.BorderWarm),
        ) {
            Row(modifier = Modifier.padding(4.dp)) {
                SegmentButton(
                    label = "Today",
                    selected = periodTab == 0,
                    onClick = { periodTab = 0 },
                    modifier = Modifier.weight(1f),
                )
                SegmentButton(
                    label = "All Orders",
                    selected = periodTab == 1,
                    onClick = { periodTab = 1 },
                    modifier = Modifier.weight(1f),
                )
            }
        }

        // Compact Status Filter Chips preserving OrderFilter contracts
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            StatusFilterChip(
                label = "Assigned (${state.assignedDeliveries.size})",
                selected = state.orderFilter == OrderFilter.ASSIGNED,
                onClick = { onSelectFilter(OrderFilter.ASSIGNED) },
                modifier = Modifier.weight(1f),
            )
            StatusFilterChip(
                label = "Picked Up (${state.pickedUpDeliveries.size})",
                selected = state.orderFilter == OrderFilter.PICKED_UP,
                onClick = { onSelectFilter(OrderFilter.PICKED_UP) },
                modifier = Modifier.weight(1f),
            )
            StatusFilterChip(
                label = "Completed (${state.completedDeliveries.size})",
                selected = state.orderFilter == OrderFilter.COMPLETED,
                onClick = { onSelectFilter(OrderFilter.COMPLETED) },
                modifier = Modifier.weight(1f),
            )
        }

        AnimatedContent(
            targetState = periodTab to state.orderFilter,
            transitionSpec = { fadeIn(tween(220)) togetherWith fadeOut(tween(160)) },
            label = "orders_list_content",
        ) { (period, filter) ->
            val baseList = when (filter) {
                OrderFilter.ASSIGNED -> state.assignedDeliveries
                OrderFilter.PICKED_UP -> state.pickedUpDeliveries
                OrderFilter.COMPLETED -> state.completedDeliveries
            }
            val displayed = if (period == 0) {
                baseList.filter { d ->
                    isOrderToday(d.deliveredAt ?: d.pickedUpAt ?: d.acceptedAt ?: d.createdAt)
                }
            } else {
                baseList
            }

            if (displayed.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(32.dp)
                        .mfcEntrance(offsetYDp = 12f),
                    contentAlignment = Alignment.Center,
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Box(
                            modifier = Modifier
                                .size(64.dp)
                                .clip(RoundedCornerShape(20.dp))
                                .background(MfcColors.SaffronTint),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.ShoppingBag,
                                contentDescription = null,
                                tint = MfcColors.Saffron,
                                modifier = Modifier.size(30.dp),
                            )
                        }
                        Spacer(Modifier.height(14.dp))
                        Text(
                            text = when {
                                period == 0 -> "No orders here today"
                                filter == OrderFilter.ASSIGNED -> "No assigned orders right now"
                                filter == OrderFilter.PICKED_UP -> "No orders currently picked up"
                                else -> "No completed deliveries yet"
                            },
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.5.sp,
                            color = MfcColors.Espresso,
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = "Orders sync automatically when you're online.",
                            fontSize = 12.5.sp,
                            color = MfcColors.Muted,
                        )
                    }
                }
            } else {
                LazyColumn(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(horizontal = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    item { Spacer(Modifier.height(2.dp)) }
                    itemsIndexed(displayed, key = { _, item -> item.id }) { idx, delivery ->
                        OrderListCard(
                            delivery = delivery,
                            modifier = Modifier
                                .animateItem()
                                .mfcEntrance(delayMs = (idx * 35).coerceAtMost(210), offsetYDp = 12f),
                            onClick = { onOpenDelivery(delivery) },
                        )
                    }
                    item { Spacer(Modifier.height(16.dp)) }
                }
            }
        }
    }
}

@Composable
private fun SegmentButton(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val bg by animateColorAsState(
        targetValue = if (selected) MfcColors.Saffron else Color.Transparent,
        animationSpec = tween(220),
        label = "seg_bg",
    )
    val fg by animateColorAsState(
        targetValue = if (selected) Color.White else MfcColors.Espresso,
        animationSpec = tween(220),
        label = "seg_fg",
    )
    Box(
        modifier = modifier
            .height(38.dp)
            .clip(RoundedCornerShape(999.dp))
            .background(bg)
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = label,
            fontSize = 13.5.sp,
            fontWeight = FontWeight.Bold,
            color = fg,
        )
    }
}

@Composable
private fun StatusFilterChip(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val bg by animateColorAsState(
        targetValue = if (selected) MfcColors.SaffronTint else MfcColors.Card,
        animationSpec = tween(200),
        label = "chip_bg",
    )
    val fg by animateColorAsState(
        targetValue = if (selected) MfcColors.SaffronDeep else MfcColors.Muted,
        animationSpec = tween(200),
        label = "chip_fg",
    )
    val borderColor = if (selected) MfcColors.Saffron.copy(alpha = 0.5f) else MfcColors.BorderWarm

    Surface(
        modifier = modifier
            .height(32.dp)
            .mfcPressScale(0.95f)
            .clickable(onClick = onClick),
        shape = RoundedCornerShape(999.dp),
        color = bg,
        border = BorderStroke(1.dp, borderColor),
    ) {
        Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(horizontal = 6.dp)) {
            Text(
                text = label,
                fontSize = 11.sp,
                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                color = fg,
                maxLines = 1,
            )
        }
    }
}

@Composable
private fun OrderListCard(
    delivery: RiderDelivery,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    val isDelivered = delivery.status == DeliveryStatus.DELIVERED
    val timeLabel = formatOrderTime(delivery.deliveredAt ?: delivery.pickedUpAt ?: delivery.acceptedAt ?: delivery.createdAt)
    val subtitle = if (!timeLabel.isNullOrBlank()) {
        "${delivery.displayBranch} · $timeLabel"
    } else {
        delivery.displayBranch
    }

    Surface(
        modifier = modifier
            .fillMaxWidth()
            .mfcPressScale(0.985f)
            .clickable(onClick = onClick),
        color = MfcColors.Card,
        shape = RoundedCornerShape(18.dp),
        border = BorderStroke(1.dp, MfcColors.BorderWarm),
        shadowElevation = 2.dp,
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(CircleShape)
                    .background(if (isDelivered) MfcColors.OnlineGreenBg else MfcColors.SaffronTint),
                contentAlignment = Alignment.Center,
            ) {
                if (isDelivered) {
                    Box(
                        modifier = Modifier
                            .size(26.dp)
                            .clip(CircleShape)
                            .background(MfcColors.OnlineGreen),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Check,
                            contentDescription = "Delivered",
                            tint = Color.White,
                            modifier = Modifier.size(16.dp),
                        )
                    }
                } else {
                    Icon(
                        imageVector = Icons.Rounded.ShoppingBag,
                        contentDescription = null,
                        tint = MfcColors.Saffron,
                        modifier = Modifier.size(20.dp),
                    )
                }
            }

            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "#${delivery.orderId}",
                    fontWeight = FontWeight.Bold,
                    fontSize = 15.sp,
                    color = MfcColors.Espresso,
                )
                Text(
                    text = subtitle,
                    fontSize = 12.5.sp,
                    color = MfcColors.Muted,
                )
            }

            if (!isDelivered) {
                DeliveryStatusBadge(delivery.status)
            }

            Icon(
                imageVector = Icons.Rounded.ChevronRight,
                contentDescription = null,
                tint = MfcColors.SaffronDeep,
                modifier = Modifier.size(19.dp),
            )
        }
    }
}
