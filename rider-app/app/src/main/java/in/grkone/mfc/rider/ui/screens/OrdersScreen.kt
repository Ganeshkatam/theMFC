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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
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
import `in`.grkone.mfc.rider.ui.theme.MfcColors

@Composable
fun OrdersScreen(
    state: RiderUiState,
    onBack: () -> Unit,
    onSelectFilter: (OrderFilter) -> Unit,
    onOpenDelivery: (RiderDelivery) -> Unit,
) {
    val displayed = when (state.orderFilter) {
        OrderFilter.ASSIGNED -> state.assignedDeliveries
        OrderFilter.PICKED_UP -> state.pickedUpDeliveries
        OrderFilter.COMPLETED -> state.completedDeliveries
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MfcColors.Cream),
    ) {
        // Header
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = onBack) {
                Icon(Icons.Rounded.ArrowBack, contentDescription = "Back", tint = MfcColors.Espresso)
            }
            Text(
                text = "My Orders",
                fontWeight = FontWeight.Bold,
                fontSize = 20.sp,
                color = MfcColors.Espresso,
            )
        }

        if (!state.isOnline) {
            Box(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
                OfflineBanner()
            }
        }

        // Filter Pills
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

        if (displayed.isEmpty()) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(32.dp),
                contentAlignment = Alignment.Center,
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Icon(
                        imageVector = Icons.Rounded.ShoppingBag,
                        contentDescription = null,
                        tint = MfcColors.Saffron.copy(alpha = 0.5f),
                        modifier = Modifier.size(44.dp),
                    )
                    Spacer(Modifier.height(10.dp))
                    Text(
                        text = when (state.orderFilter) {
                            OrderFilter.ASSIGNED -> "No assigned orders right now"
                            OrderFilter.PICKED_UP -> "No orders currently picked up"
                            OrderFilter.COMPLETED -> "No completed deliveries yet"
                        },
                        fontWeight = FontWeight.Bold,
                        fontSize = 15.sp,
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
                items(displayed, key = { it.id }) { delivery ->
                    OrderListCard(
                        delivery = delivery,
                        onClick = { onOpenDelivery(delivery) },
                    )
                }
                item { Spacer(Modifier.height(16.dp)) }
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
    Surface(
        modifier = modifier
            .height(38.dp)
            .clickable(onClick = onClick),
        shape = RoundedCornerShape(999.dp),
        color = if (selected) MfcColors.Saffron else MfcColors.Card,
        border = if (selected) null else BorderStroke(1.dp, MfcColors.BorderWarm),
    ) {
        Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(horizontal = 8.dp)) {
            Text(
                text = label,
                fontSize = 11.5.sp,
                fontWeight = FontWeight.Bold,
                color = if (selected) Color.White else MfcColors.Ink,
                maxLines = 1,
            )
        }
    }
}

@Composable
private fun OrderListCard(
    delivery: RiderDelivery,
    onClick: () -> Unit,
) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick),
        color = MfcColors.Card,
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.dp, MfcColors.BorderWarm),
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
                    .background(MfcColors.CreamSoft),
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
