package `in`.grkone.mfc.rider.ui.screens

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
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
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.Call
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.Storefront
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.MyLocation
import androidx.compose.material.icons.rounded.Navigation
import androidx.compose.material.icons.rounded.Payments
import androidx.compose.material.icons.rounded.ShoppingCart
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.grkone.mfc.rider.data.DeliveryStatus
import `in`.grkone.mfc.rider.data.RiderDelivery
import `in`.grkone.mfc.rider.ui.components.AnimatedPulseDot
import `in`.grkone.mfc.rider.ui.components.DeliveryMapPreview
import `in`.grkone.mfc.rider.ui.components.DeliveryStatusBadge
import `in`.grkone.mfc.rider.ui.components.branchDisplayAddress
import `in`.grkone.mfc.rider.ui.components.deliveryItemCount
import `in`.grkone.mfc.rider.ui.components.mfcIconNudge
import `in`.grkone.mfc.rider.ui.components.mfcPressScale
import `in`.grkone.mfc.rider.ui.theme.MfcColors

@Composable
fun OrderDetailScreen(
    delivery: RiderDelivery,
    isBusy: Boolean,
    isOnline: Boolean,
    locationSharingActive: Boolean = false,
    locationPermissionGranted: Boolean = false,
    branchLatitude: Double? = null,
    branchLongitude: Double? = null,
    riderLatitude: Double? = null,
    riderLongitude: Double? = null,
    onRequestLocationPermission: () -> Unit = {},
    onBack: () -> Unit,
    onAccept: () -> Unit,
    onCollectStop: (String) -> Unit = {},
    onPickup: () -> Unit,
    onOpenOtp: () -> Unit,
    onCollectCod: () -> Unit,
    onOpenNavigate: () -> Unit = {},
    onNavigate: (String) -> Unit,
    onCallCustomer: (String) -> Unit,
) {
    var itemsExpanded by remember { mutableStateOf(false) }
    val chevronRotation by animateFloatAsState(
        targetValue = if (itemsExpanded) 180f else 0f,
        animationSpec = tween(200),
        label = "items_chevron",
    )
    val itemsCount = deliveryItemCount(delivery)
    val itemsLabel = if (itemsCount == 1) "1 item" else "$itemsCount items"
    val hasAnyCoords =
        (branchLatitude != null && branchLongitude != null) ||
            (delivery.deliveryLatitude != null && delivery.deliveryLongitude != null) ||
            (riderLatitude != null && riderLongitude != null)

    Column(modifier = Modifier.fillMaxSize()) {
        // Top Header: Back, Order Details, Call button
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
                text = "Order Details",
                fontWeight = FontWeight.Bold,
                fontSize = 19.sp,
                color = MfcColors.Espresso,
                modifier = Modifier.weight(1f),
            )
            if (!delivery.customerPhone.isNullOrBlank()) {
                Surface(
                    shape = CircleShape,
                    color = MfcColors.SaffronTint,
                    modifier = Modifier
                        .padding(end = 8.dp)
                        .size(38.dp)
                        .mfcPressScale(0.90f),
                ) {
                    IconButton(onClick = { onCallCustomer(delivery.customerPhone) }) {
                        Icon(
                            imageVector = Icons.Rounded.Call,
                            contentDescription = "Call customer",
                            tint = MfcColors.SaffronDeep,
                            modifier = Modifier
                                .size(19.dp)
                                .mfcIconNudge(active = delivery.needsLiveLocation, maxScale = 1.12f, durationMs = 1500),
                        )
                    }
                }
            }
        }

        Column(
            modifier = Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 6.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            // Order Header + Route Timeline Card
            Surface(
                modifier = Modifier.fillMaxWidth(),
                color = MfcColors.Card,
                shape = RoundedCornerShape(20.dp),
                border = BorderStroke(1.dp, MfcColors.BorderWarm),
                shadowElevation = 2.dp,
            ) {
                Column(
                    modifier = Modifier.padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(
                            text = "Order #${delivery.orderId}",
                            fontWeight = FontWeight.Bold,
                            fontSize = 17.sp,
                            color = MfcColors.Espresso,
                        )
                        DeliveryStatusBadge(delivery.status)
                    }

                    HorizontalDivider(color = MfcColors.DividerWarm)

                    // Vertical dotted Pickup -> Deliver to route timeline
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(IntrinsicSize.Min),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        val connectorColor = MfcColors.Saffron.copy(alpha = 0.55f)
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            modifier = Modifier.fillMaxHeight(),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.LocationOn,
                                contentDescription = null,
                                tint = MfcColors.Saffron,
                                modifier = Modifier.size(22.dp),
                            )
                            Canvas(
                                modifier = Modifier
                                    .width(2.dp)
                                    .weight(1f)
                                    .padding(vertical = 4.dp)
                            ) {
                                drawLine(
                                    color = connectorColor,
                                    start = Offset(size.width / 2f, 0f),
                                    end = Offset(size.width / 2f, size.height),
                                    strokeWidth = 3f,
                                    pathEffect = PathEffect.dashPathEffect(floatArrayOf(8f, 8f), 0f),
                                )
                            }
                            Box(
                                modifier = Modifier
                                    .size(16.dp)
                                    .clip(CircleShape)
                                    .background(MfcColors.SaffronTint)
                                    .border(2.5.dp, MfcColors.Saffron, CircleShape)
                            )
                            Spacer(Modifier.height(10.dp))
                        }

                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(18.dp),
                        ) {
                            // Pickup branch
                            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    text = "${delivery.displayBranch} Branch",
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 14.5.sp,
                                    color = MfcColors.Espresso,
                                )
                                Text(
                                    text = branchDisplayAddress(delivery.branchId),
                                    fontSize = 12.5.sp,
                                    color = MfcColors.Muted,
                                    lineHeight = 17.sp,
                                )
                            }

                            // Drop-off customer
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.Top,
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Column(
                                    modifier = Modifier.weight(1f),
                                    verticalArrangement = Arrangement.spacedBy(2.dp),
                                ) {
                                    Text(
                                        text = "Deliver to",
                                        fontSize = 11.5.sp,
                                        color = MfcColors.Muted,
                                    )
                                    Text(
                                        text = delivery.customerName ?: "Customer Delivery",
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 14.5.sp,
                                        color = MfcColors.Espresso,
                                    )
                                    if (!delivery.customerPhone.isNullOrBlank()) {
                                        Text(
                                            text = delivery.customerPhone,
                                            fontSize = 12.5.sp,
                                            fontWeight = FontWeight.Medium,
                                            color = MfcColors.Ink,
                                        )
                                    }
                                    if (!delivery.deliveryAddress.isNullOrBlank()) {
                                        Text(
                                            text = delivery.deliveryAddress,
                                            fontSize = 12.5.sp,
                                            color = MfcColors.Muted,
                                            lineHeight = 17.sp,
                                        )
                                    }
                                }
                                if (!delivery.customerPhone.isNullOrBlank()) {
                                    Surface(
                                        shape = CircleShape,
                                        color = MfcColors.SaffronTint,
                                        modifier = Modifier
                                            .padding(start = 8.dp, top = 8.dp)
                                            .size(36.dp)
                                            .mfcPressScale(0.90f),
                                    ) {
                                        IconButton(onClick = { onCallCustomer(delivery.customerPhone) }) {
                                            Icon(
                                                imageVector = Icons.Rounded.Call,
                                                contentDescription = "Call customer",
                                                tint = MfcColors.SaffronDeep,
                                                modifier = Modifier.size(18.dp),
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Collapsible Items & Total Row
                    Surface(
                        color = MfcColors.Cream,
                        shape = RoundedCornerShape(14.dp),
                        border = BorderStroke(1.dp, MfcColors.BorderWarm),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(14.dp))
                            .clickable { itemsExpanded = !itemsExpanded },
                    ) {
                        Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.ShoppingCart,
                                    contentDescription = null,
                                    tint = MfcColors.Saffron,
                                    modifier = Modifier.size(19.dp),
                                )
                                Text(
                                    text = itemsLabel,
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = MfcColors.Espresso,
                                    modifier = Modifier.weight(1f),
                                )
                                Text(
                                    text = delivery.displayAmount,
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MfcColors.Espresso,
                                )
                                Icon(
                                    imageVector = Icons.Rounded.KeyboardArrowDown,
                                    contentDescription = if (itemsExpanded) "Collapse items" else "Expand items",
                                    tint = MfcColors.Muted,
                                    modifier = Modifier
                                        .size(20.dp)
                                        .rotate(chevronRotation),
                                )
                            }

                            AnimatedVisibility(
                                visible = itemsExpanded,
                                enter = expandVertically() + fadeIn(),
                                exit = shrinkVertically() + fadeOut(),
                            ) {
                                Column(
                                    modifier = Modifier.padding(top = 10.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    HorizontalDivider(color = MfcColors.DividerWarm)
                                    Text(
                                        text = "Payment: ${if (delivery.paymentMethod == "pay_at_counter") "Pay at Counter" else "Cash on Delivery"} (${delivery.paymentStatus.replaceFirstChar { it.uppercase() }})",
                                        fontSize = 12.sp,
                                        color = MfcColors.Muted,
                                    )
                                    delivery.lines.forEach { line ->
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                        ) {
                                            Text(
                                                text = "• ${line.name} × ${line.quantity}",
                                                fontSize = 13.sp,
                                                color = MfcColors.Ink,
                                                modifier = Modifier.weight(1f),
                                            )
                                        }
                                    }
                                    if (!delivery.instructions.isNullOrBlank()) {
                                        Text(
                                            text = "Note: ${delivery.instructions}",
                                            fontSize = 12.5.sp,
                                            color = MfcColors.SaffronDeep,
                                            fontWeight = FontWeight.Medium,
                                        )
                                    }
                                }
                            }
                        }
                    }
                    // Payment Mode Row matching mockup
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 2.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Payments,
                                contentDescription = null,
                                tint = MfcColors.Saffron,
                                modifier = Modifier.size(18.dp),
                            )
                            Text(
                                text = "Payment Mode",
                                fontSize = 13.5.sp,
                                fontWeight = FontWeight.Medium,
                                color = MfcColors.Ink,
                            )
                        }
                        val isPaid = delivery.paymentStatus == "paid"
                        val paymentBadgeText = when {
                            isPaid -> "Paid"
                            delivery.paymentMethod == "pay_at_counter" -> "Pay at Counter"
                            else -> "Cash on Delivery"
                        }
                        val badgeBg = if (isPaid) MfcColors.OnlineGreenBg else MfcColors.SaffronTint
                        val badgeFg = if (isPaid) MfcColors.OnlineGreen else MfcColors.SaffronDeep
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(999.dp))
                                .background(badgeBg)
                                .padding(horizontal = 12.dp, vertical = 5.dp),
                        ) {
                            Text(
                                text = paymentBadgeText,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = badgeFg,
                            )
                        }
                    }
                }
            }

            // Compact clickable Map Preview Thumbnail (tapping opens full-screen NavigateScreen)
            if (hasAnyCoords) {
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    color = MfcColors.Card,
                    shape = RoundedCornerShape(18.dp),
                    border = BorderStroke(1.dp, MfcColors.BorderWarm),
                ) {
                    Column(
                        modifier = Modifier.padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Box(modifier = Modifier.fillMaxWidth()) {
                            DeliveryMapPreview(
                                branchLatitude = branchLatitude,
                                branchLongitude = branchLongitude,
                                branchLabel = delivery.displayBranch,
                                destinationLatitude = delivery.deliveryLatitude,
                                destinationLongitude = delivery.deliveryLongitude,
                                riderLatitude = riderLatitude,
                                riderLongitude = riderLongitude,
                                height = 148.dp,
                                cornerRadius = 14.dp,
                                onTapPreview = onOpenNavigate,
                            )
                            Surface(
                                color = MfcColors.Card.copy(alpha = 0.94f),
                                shape = RoundedCornerShape(999.dp),
                                border = BorderStroke(1.dp, MfcColors.BorderWarm),
                                modifier = Modifier
                                    .align(Alignment.BottomEnd)
                                    .padding(10.dp),
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.Navigation,
                                        contentDescription = null,
                                        tint = MfcColors.SaffronDeep,
                                        modifier = Modifier.size(13.dp),
                                    )
                                    Text(
                                        text = "Expand Map",
                                        fontSize = 11.5.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = MfcColors.Espresso,
                                    )
                                }
                            }
                        }

                        if (delivery.navigationTarget != null) {
                            OutlinedButton(
                                onClick = { delivery.navigationTarget?.let(onNavigate) },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(42.dp)
                                    .mfcPressScale(),
                                shape = RoundedCornerShape(12.dp),
                                border = BorderStroke(1.2.dp, MfcColors.Saffron),
                            ) {
                                Icon(
                                    Icons.Rounded.Navigation,
                                    contentDescription = null,
                                    tint = MfcColors.SaffronDeep,
                                    modifier = Modifier
                                        .size(16.dp)
                                        .mfcIconNudge(active = delivery.needsLiveLocation, maxScale = 1.14f),
                                )
                                Spacer(Modifier.width(8.dp))
                                Text(
                                    "Navigate",
                                    color = MfcColors.SaffronDeep,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 13.5.sp,
                                )
                            }
                        }
                    }
                }
            }

            // Live location indicator / permission prompt
            if (delivery.needsLiveLocation) {
                if (locationSharingActive) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.padding(horizontal = 4.dp),
                    ) {
                        AnimatedPulseDot(
                            color = MfcColors.OnlineGreen,
                            size = 7.dp,
                            active = true,
                        )
                        Text(
                            "Live location sharing active for customer",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = MfcColors.OnlineGreen,
                        )
                    }
                } else if (!locationPermissionGranted) {
                    OutlinedButton(
                        onClick = onRequestLocationPermission,
                        modifier = Modifier
                            .fillMaxWidth()
                            .mfcPressScale(),
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.2.dp, MfcColors.BorderWarm),
                    ) {
                        Icon(
                            Icons.Rounded.MyLocation,
                            contentDescription = null,
                            tint = MfcColors.Espresso,
                            modifier = Modifier
                                .size(16.dp)
                                .mfcIconNudge(active = true, maxScale = 1.15f),
                        )
                        Spacer(Modifier.width(8.dp))
                        Text(
                            "Share Live Location",
                            color = MfcColors.Espresso,
                            fontWeight = FontWeight.Bold,
                            fontSize = 13.sp,
                        )
                    }
                }
            }

            // Multi-branch pickup stop checklist (required before confirming PICKED_UP)
            if (delivery.isMultiBranch) {
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    color = MfcColors.Card,
                    shape = RoundedCornerShape(18.dp),
                    border = BorderStroke(1.dp, MfcColors.BorderWarm),
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Storefront,
                                    contentDescription = null,
                                    tint = MfcColors.Saffron,
                                    modifier = Modifier.size(18.dp),
                                )
                                Text(
                                    text = "Branch Pickup Stops",
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 14.5.sp,
                                    color = MfcColors.Espresso,
                                )
                            }
                            Text(
                                text = "${delivery.collectedStopCount}/${delivery.activeStops.size} collected",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (delivery.allStopsCollected) MfcColors.OnlineGreen else MfcColors.SaffronDeep,
                            )
                        }

                        delivery.activeStops.forEach { stop ->
                            HorizontalDivider(color = MfcColors.DividerWarm)
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(26.dp)
                                        .clip(CircleShape)
                                        .background(if (stop.isCollected) MfcColors.OnlineGreenBg else MfcColors.SaffronTint),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    if (stop.isCollected) {
                                        Icon(
                                            imageVector = Icons.Rounded.CheckCircle,
                                            contentDescription = "Collected",
                                            tint = MfcColors.OnlineGreen,
                                            modifier = Modifier.size(16.dp),
                                        )
                                    } else {
                                        Text(
                                            text = "${stop.stopSequence}",
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = MfcColors.SaffronDeep,
                                        )
                                    }
                                }
                                Column(
                                    modifier = Modifier.weight(1f),
                                    verticalArrangement = Arrangement.spacedBy(2.dp),
                                ) {
                                    Text(
                                        text = stop.displayBranchName,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 13.5.sp,
                                        color = MfcColors.Espresso,
                                    )
                                    if (!stop.branchAddress.isNullOrBlank()) {
                                        Text(
                                            text = stop.branchAddress,
                                            fontSize = 11.5.sp,
                                            color = MfcColors.Muted,
                                            lineHeight = 15.sp,
                                        )
                                    }
                                    if (stop.items.isNotEmpty()) {
                                        Text(
                                            text = stop.items.joinToString(", ") { "${it.quantity}× ${it.name}" },
                                            fontSize = 11.5.sp,
                                            color = MfcColors.Ink,
                                        )
                                    }
                                }
                                if (stop.isCollected) {
                                    Text(
                                        text = "Collected",
                                        fontSize = 11.5.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = MfcColors.OnlineGreen,
                                    )
                                } else if (delivery.status == DeliveryStatus.ACCEPTED) {
                                    Button(
                                        onClick = { onCollectStop(stop.id) },
                                        enabled = !isBusy && isOnline,
                                        shape = RoundedCornerShape(10.dp),
                                        colors = ButtonDefaults.buttonColors(
                                            containerColor = MfcColors.Saffron,
                                            contentColor = Color.White,
                                        ),
                                        contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                        modifier = Modifier.height(34.dp),
                                    ) {
                                        Text("Mark Collected", fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Record COD Collected button (when eligible on PICKED_UP or legacy DELIVERED)
            if (delivery.isCodPending && (delivery.status == DeliveryStatus.PICKED_UP || delivery.status == DeliveryStatus.DELIVERED)) {
                Button(
                    onClick = onCollectCod,
                    enabled = !isBusy && isOnline,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                        .mfcPressScale(),
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MfcColors.OnlineGreen,
                        contentColor = Color.White,
                    ),
                ) {
                    AnimatedContent(
                        targetState = isBusy,
                        transitionSpec = { fadeIn(tween(180)) togetherWith fadeOut(tween(140)) },
                        label = "cod_btn_state",
                    ) { busy ->
                        if (busy) {
                            CircularProgressIndicator(modifier = Modifier.size(18.dp), color = Color.White, strokeWidth = 2.dp)
                        } else {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Rounded.Payments, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(8.dp))
                                Text("Collect COD (${delivery.displayAmount})", fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }

            Spacer(Modifier.height(6.dp))
        }

        // Bottom Primary Full-Width Saffron CTA
        if (
            delivery.status == DeliveryStatus.ASSIGNED ||
            delivery.status == DeliveryStatus.ACCEPTED ||
            delivery.status == DeliveryStatus.PICKED_UP
        ) {
            Surface(
                modifier = Modifier.fillMaxWidth(),
                color = MfcColors.Card,
                shadowElevation = 8.dp,
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 14.dp)
                ) {
                    when (delivery.status) {
                        DeliveryStatus.ASSIGNED -> PrimaryActionButton(
                            label = "Accept Order",
                            isBusy = isBusy,
                            enabled = isOnline,
                            onClick = onAccept,
                        )
                        DeliveryStatus.ACCEPTED -> PrimaryActionButton(
                            label = if (delivery.allStopsCollected) {
                                "Start Pickup"
                            } else {
                                "Collect Stops (${delivery.collectedStopCount}/${delivery.activeStops.size})"
                            },
                            isBusy = isBusy,
                            enabled = isOnline && delivery.allStopsCollected,
                            onClick = onPickup,
                        )
                        DeliveryStatus.PICKED_UP -> PrimaryActionButton(
                            label = "Confirm Delivery",
                            isBusy = false,
                            enabled = isOnline,
                            onClick = onOpenOtp,
                        )
                        else -> {}
                    }
                }
            }
        }
    }
}

@Composable
private fun PrimaryActionButton(
    label: String,
    isBusy: Boolean,
    enabled: Boolean,
    onClick: () -> Unit,
) {
    Button(
        onClick = onClick,
        enabled = enabled && !isBusy,
        modifier = Modifier
            .fillMaxWidth()
            .height(52.dp)
            .mfcPressScale(),
        shape = RoundedCornerShape(14.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = MfcColors.Saffron,
            contentColor = Color.White,
        ),
    ) {
        AnimatedContent(
            targetState = isBusy to label,
            transitionSpec = { fadeIn(tween(180)) togetherWith fadeOut(tween(140)) },
            label = "primary_action_btn",
        ) { (busy, text) ->
            if (busy) {
                CircularProgressIndicator(modifier = Modifier.size(20.dp), color = Color.White, strokeWidth = 2.dp)
            } else {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Rounded.ArrowForward,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp),
                    )
                    Text(text, fontSize = 15.5.sp, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}
