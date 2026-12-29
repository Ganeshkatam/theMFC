package `in`.grkone.mfc.rider.ui.screens

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Call
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.MyLocation
import androidx.compose.material.icons.rounded.Navigation
import androidx.compose.material.icons.rounded.Payments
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.grkone.mfc.rider.data.DeliveryStatus
import `in`.grkone.mfc.rider.data.RiderDelivery
import `in`.grkone.mfc.rider.ui.components.AnimatedPulseDot
import `in`.grkone.mfc.rider.ui.components.DeliveryMapPreview
import `in`.grkone.mfc.rider.ui.components.DeliveryStatusBadge
import `in`.grkone.mfc.rider.ui.components.DeliveryStatusStepper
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
    onPickup: () -> Unit,
    onOpenOtp: () -> Unit,
    onCollectCod: () -> Unit,
    onNavigate: (String) -> Unit,
    onCallCustomer: (String) -> Unit,
) {
    Column(
        modifier = Modifier.fillMaxSize(),
    ) {
        // Top Header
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
                text = "Order #${delivery.orderId}",
                fontWeight = FontWeight.Bold,
                fontSize = 18.sp,
                color = MfcColors.Espresso,
                modifier = Modifier.weight(1f),
            )
            DeliveryStatusBadge(delivery.status)
            Spacer(Modifier.width(8.dp))
        }

        Column(
            modifier = Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            // Real 4-stage stepper
            Surface(
                modifier = Modifier.fillMaxWidth(),
                color = MfcColors.Card,
                shape = RoundedCornerShape(18.dp),
                border = BorderStroke(1.dp, MfcColors.BorderWarm),
            ) {
                Column(modifier = Modifier.padding(vertical = 18.dp, horizontal = 10.dp)) {
                    DeliveryStatusStepper(delivery.status)
                }
            }

            // Order Details Card
            Surface(
                modifier = Modifier.fillMaxWidth(),
                color = MfcColors.Card,
                shape = RoundedCornerShape(18.dp),
                border = BorderStroke(1.dp, MfcColors.BorderWarm),
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = "Order Details",
                            fontWeight = FontWeight.Bold,
                            fontSize = 16.sp,
                            color = MfcColors.Espresso,
                        )
                        Text(
                            text = delivery.displayAmount,
                            fontWeight = FontWeight.Bold,
                            fontSize = 17.sp,
                            color = MfcColors.SaffronDeep,
                        )
                    }
                    Text(
                        text = "Branch: ${delivery.displayBranch} · Payment: ${if (delivery.paymentMethod == "pay_at_counter") "Pay at Counter" else "Cash on Delivery"} (${delivery.paymentStatus.replaceFirstChar { it.uppercase() }})",
                        fontSize = 12.sp,
                        color = MfcColors.Muted,
                    )

                    if (delivery.lines.isNotEmpty()) {
                        HorizontalDivider(color = MfcColors.DividerWarm)
                        delivery.lines.forEach { line ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Text(
                                    text = "• ${line.name} × ${line.quantity}",
                                    fontSize = 13.5.sp,
                                    color = MfcColors.Ink,
                                    modifier = Modifier.weight(1f),
                                )
                            }
                        }
                    }

                    if (!delivery.instructions.isNullOrBlank()) {
                        HorizontalDivider(color = MfcColors.DividerWarm)
                        Text(
                            text = "Note: ${delivery.instructions}",
                            fontSize = 12.5.sp,
                            color = MfcColors.SaffronDeep,
                            fontWeight = FontWeight.Medium,
                        )
                    }
                }
            }

            // Delivery Address Card
            if (!delivery.deliveryAddress.isNullOrBlank() || !delivery.customerName.isNullOrBlank()) {
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    color = MfcColors.Card,
                    shape = RoundedCornerShape(18.dp),
                    border = BorderStroke(1.dp, MfcColors.BorderWarm),
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        if (
                            (branchLatitude != null && branchLongitude != null) ||
                            (delivery.deliveryLatitude != null && delivery.deliveryLongitude != null) ||
                            (riderLatitude != null && riderLongitude != null)
                        ) {
                            DeliveryMapPreview(
                                branchLatitude = branchLatitude,
                                branchLongitude = branchLongitude,
                                branchLabel = delivery.displayBranch,
                                destinationLatitude = delivery.deliveryLatitude,
                                destinationLongitude = delivery.deliveryLongitude,
                                riderLatitude = riderLatitude,
                                riderLongitude = riderLongitude,
                            )
                        }

                        Row(
                            verticalAlignment = Alignment.Top,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.LocationOn,
                                contentDescription = null,
                                tint = MfcColors.Saffron,
                                modifier = Modifier.padding(top = 2.dp),
                            )
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = delivery.customerName ?: "Customer Delivery",
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 14.5.sp,
                                    color = MfcColors.Espresso,
                                )
                                if (!delivery.deliveryAddress.isNullOrBlank()) {
                                    Text(
                                        text = delivery.deliveryAddress,
                                        fontSize = 13.sp,
                                        color = MfcColors.Muted,
                                    )
                                }
                            }
                        }

                        if (delivery.navigationTarget != null) {
                            OutlinedButton(
                                onClick = { delivery.navigationTarget?.let(onNavigate) },
                                modifier = Modifier
                                    .fillMaxWidth()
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
                                    fontSize = 13.sp,
                                )
                            }
                        }

                        if (delivery.needsLiveLocation) {
                            if (locationSharingActive) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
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
                    }
                }
            }

            // Record COD Collected button (when eligible)
            if (delivery.isCodPending && delivery.status == DeliveryStatus.DELIVERED) {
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
                                Text("Record COD Collected (${delivery.displayAmount})", fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }

            Spacer(Modifier.height(6.dp))
        }

        // Bottom Primary Actions
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(MfcColors.Card)
                .padding(horizontal = 16.dp, vertical = 14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            when (delivery.status) {
                DeliveryStatus.ASSIGNED -> PrimaryActionButton(
                    label = "Accept Order",
                    isBusy = isBusy,
                    enabled = isOnline,
                    onClick = onAccept,
                )
                DeliveryStatus.ACCEPTED -> PrimaryActionButton(
                    label = "Pick Up Order",
                    isBusy = isBusy,
                    enabled = isOnline,
                    onClick = onPickup,
                )
                DeliveryStatus.PICKED_UP -> PrimaryActionButton(
                    label = "Confirm Delivery (OTP)",
                    isBusy = false,
                    enabled = isOnline,
                    onClick = onOpenOtp,
                )
                else -> {}
            }

            if (!delivery.customerPhone.isNullOrBlank()) {
                OutlinedButton(
                    onClick = { onCallCustomer(delivery.customerPhone) },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                        .mfcPressScale(),
                    shape = RoundedCornerShape(14.dp),
                    border = BorderStroke(1.3.dp, MfcColors.Saffron),
                ) {
                    Icon(
                        Icons.Rounded.Call,
                        contentDescription = null,
                        tint = MfcColors.SaffronDeep,
                        modifier = Modifier
                            .size(18.dp)
                            .mfcIconNudge(active = delivery.needsLiveLocation, maxScale = 1.12f, durationMs = 1500),
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(
                        "Call Customer",
                        color = MfcColors.SaffronDeep,
                        fontWeight = FontWeight.Bold,
                        fontSize = 14.5.sp,
                    )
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
            .height(50.dp)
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
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Rounded.Check, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(text, fontSize = 15.sp, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}
