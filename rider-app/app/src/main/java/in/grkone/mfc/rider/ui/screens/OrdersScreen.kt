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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ArrowBack
import androidx.compose.material.icons.rounded.ChevronRight
import androidx.compose.material.icons.rounded.ShoppingBag
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.grkone.mfc.rider.data.RiderDelivery
import `in`.grkone.mfc.rider.ui.OrderFilter
import `in`.grkone.mfc.rider.ui.RiderUiState
import `in`.grkone.mfc.rider.ui.components.DeliveryStatusBadge
import `in`.grkone.mfc.rider.ui.components.OfflineBanner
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
                Icon(Icons.Rounded.ArrowBack, contentDescription = "Back", tint = MfcColors.Espresso)
            }
            Text(
                text = "My Orders",
                fontWeight = FontWeight.Bold,
                fontSize = 20.sp,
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

        // Animated Filter Pills
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            FilterPill(
                label = "Assigned (${state.assignedDeliveries.size})",
                selected = state.orderFilter == OrderFilter.ASSIGNED,
                onClick = { onSelectFilter(OrderFilter.ASSIGNED) },
                modifier = Modifier.weight(1f),
            )
            FilterPill(
                label = "Picked Up (${state.pickedUpDeliveries.size})",
                selected = state.orderFilter == OrderFilter.PICKED_UP,
                onClick = { onSelectFilter(OrderFilter.PICKED_UP) },
                modifier = Modifier.weight(1f),
            )
            FilterPill(
                label = "Completed",
                selected = state.orderFilter == OrderFilter.COMPLETED,
                onClick = { onSelectFilter(OrderFilter.COMPLETED) },
                modifier = Modifier.weight(0.95f),
            )
        }

        AnimatedContent(
            targetState = state.orderFilter,
            transitionSpec = { fadeIn(tween(220)) togetherWith fadeOut(tween(160)) },
            label = "orders_filter_content",
        ) { filter ->
            val displayed = when (filter) {
                OrderFilter.ASSIGNED -> state.assignedDeliveries
                OrderFilter.PICKED_UP -> state.pickedUpDeliveries
                OrderFilter.COMPLETED -> state.completedDeliveries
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
                                .size(68.dp)
                                .clip(RoundedCornerShape(20.dp))
                                .background(MfcColors.SaffronTint),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.ShoppingBag,
                                contentDescription = null,
                                tint = MfcColors.Saffron,
                                modifier = Modifier.size(32.dp),
                            )
                        }
                        Spacer(Modifier.height(14.dp))
                        Text(
                            text = when (filter) {
                                OrderFilter.ASSIGNED -> "No assigned orders right now"
                                OrderFilter.PICKED_UP -> "No orders currently picked up"
                                OrderFilter.COMPLETED -> "No completed deliveries yet"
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
private fun FilterPill(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val bg by animateColorAsState(
        targetValue = if (selected) MfcColors.Saffron else MfcColors.Card,
        animationSpec = tween(220),
        label = "pill_bg",
    )
    val fg by animateColorAsState(
        targetValue = if (selected) Color.White else MfcColors.Ink,
        animationSpec = tween(220),
        label = "pill_fg",
    )
    Surface(
        modifier = modifier
            .height(38.dp)
            .mfcPressScale(0.95f)
            .clickable(onClick = onClick),
        shape = RoundedCornerShape(999.dp),
        color = bg,
        border = if (selected) null else BorderStroke(1.dp, MfcColors.BorderWarm),
        shadowElevation = if (selected) 3.dp else 0.dp,
    ) {
        Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(horizontal = 8.dp)) {
            Text(
                text = label,
                fontSize = 11.5.sp,
                fontWeight = FontWeight.Bold,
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
    Surface(
        modifier = modifier
            .fillMaxWidth()
            .mfcPressScale()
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
                    .size(44.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(MfcColors.SaffronTint),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = Icons.Rounded.ShoppingBag,
                    contentDescription = null,
                    tint = MfcColors.Saffron,
                    modifier = Modifier.size(22.dp),
                )
            }

            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "#${delivery.orderId}",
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

            Column(
                horizontalAlignment = Alignment.End,
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Text(
                    text = delivery.displayAmount,
                    fontWeight = FontWeight.Bold,
                    fontSize = 14.5.sp,
                    color = MfcColors.Espresso,
                )
                DeliveryStatusBadge(delivery.status)
            }

            Icon(
                imageVector = Icons.Rounded.ChevronRight,
                contentDescription = null,
                tint = MfcColors.SaffronDeep,
                modifier = Modifier.size(18.dp),
            )
        }
    }
}
