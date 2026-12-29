package `in`.grkone.mfc.rider.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Call
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Navigation
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.grkone.mfc.rider.data.RiderDelivery
import `in`.grkone.mfc.rider.ui.components.DeliveryMapPreview
import `in`.grkone.mfc.rider.ui.components.formatDistanceKm
import `in`.grkone.mfc.rider.ui.components.mfcPressScale
import `in`.grkone.mfc.rider.ui.theme.MfcColors

/**
 * Full-screen Navigate to Customer view with interactive map, live pins,
 * destination summary sheet, and a clean "Navigate" CTA.
 */
@Composable
fun NavigateScreen(
    delivery: RiderDelivery,
    branchLatitude: Double?,
    branchLongitude: Double?,
    riderLatitude: Double?,
    riderLongitude: Double?,
    onBack: () -> Unit,
    onLaunchDirections: (String) -> Unit,
    onCallCustomer: (String) -> Unit,
) {
    val distanceLabel = formatDistanceKm(
        fromLat = riderLatitude ?: branchLatitude,
        fromLng = riderLongitude ?: branchLongitude,
        toLat = delivery.deliveryLatitude,
        toLng = delivery.deliveryLongitude,
    )

    Column(modifier = Modifier.fillMaxSize()) {
        // Top Bar
        Surface(color = MfcColors.Card, shadowElevation = 2.dp) {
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
                    text = "Navigate to Customer",
                    fontWeight = FontWeight.Bold,
                    fontSize = 18.sp,
                    color = MfcColors.Espresso,
                    modifier = Modifier.weight(1f),
                )
            }
        }

        // Full-Screen Map Area
        Box(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
                .background(MfcColors.Cream),
        ) {
            DeliveryMapPreview(
                branchLatitude = branchLatitude,
                branchLongitude = branchLongitude,
                branchLabel = delivery.displayBranch,
                destinationLatitude = delivery.deliveryLatitude,
                destinationLongitude = delivery.deliveryLongitude,
                riderLatitude = riderLatitude,
                riderLongitude = riderLongitude,
                height = null,
                cornerRadius = 0.dp,
            )
        }

        // Crisp Bottom Destination Sheet
        Surface(
            modifier = Modifier.fillMaxWidth(),
            color = MfcColors.Card,
            shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp),
            shadowElevation = 10.dp,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp, vertical = 20.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.Top,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(3.dp),
                    ) {
                        Text(
                            text = "Deliver to",
                            fontSize = 12.sp,
                            color = MfcColors.Muted,
                        )
                        Text(
                            text = delivery.customerName ?: "Customer Delivery",
                            fontWeight = FontWeight.Bold,
                            fontSize = 19.sp,
                            color = MfcColors.Espresso,
                        )
                        if (!delivery.deliveryAddress.isNullOrBlank()) {
                            Text(
                                text = delivery.deliveryAddress,
                                fontSize = 13.sp,
                                color = MfcColors.Muted,
                                lineHeight = 18.sp,
                            )
                        }
                        if (!distanceLabel.isNullOrBlank()) {
                            Spacer(Modifier.height(4.dp))
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.LocationOn,
                                    contentDescription = null,
                                    tint = MfcColors.Saffron,
                                    modifier = Modifier.size(15.dp),
                                )
                                Text(
                                    text = "$distanceLabel away",
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MfcColors.Ink,
                                )
                            }
                        }
                    }

                    if (!delivery.customerPhone.isNullOrBlank()) {
                        Surface(
                            shape = CircleShape,
                            color = MfcColors.SaffronTint,
                            modifier = Modifier
                                .size(44.dp)
                                .mfcPressScale(0.90f),
                        ) {
                            IconButton(onClick = { onCallCustomer(delivery.customerPhone) }) {
                                Icon(
                                    imageVector = Icons.Rounded.Call,
                                    contentDescription = "Call customer",
                                    tint = MfcColors.SaffronDeep,
                                    modifier = Modifier.size(20.dp),
                                )
                            }
                        }
                    }
                }

                if (delivery.navigationTarget != null) {
                    OutlinedButton(
                        onClick = { delivery.navigationTarget?.let(onLaunchDirections) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp)
                            .mfcPressScale(),
                        shape = RoundedCornerShape(14.dp),
                        border = BorderStroke(1.4.dp, MfcColors.Saffron),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Navigation,
                            contentDescription = null,
                            tint = MfcColors.SaffronDeep,
                            modifier = Modifier.size(18.dp),
                        )
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = "Navigate",
                            color = MfcColors.SaffronDeep,
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.sp,
                        )
                    }
                }
            }
        }
    }
}
