package `in`.grkone.mfc.rider.ui.screens

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Payments
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.grkone.mfc.rider.data.RiderDelivery
import `in`.grkone.mfc.rider.ui.components.mfcEntrance
import `in`.grkone.mfc.rider.ui.components.mfcPressScale
import `in`.grkone.mfc.rider.ui.theme.MfcColors

/**
 * Dedicated COD Collect Payment screen matching the Rider App mockup.
 */
@Composable
fun CollectPaymentScreen(
    delivery: RiderDelivery,
    isBusy: Boolean,
    isOnline: Boolean,
    onBack: () -> Unit,
    onConfirmCollection: () -> Unit,
) {
    var confirmed by rememberSaveable(delivery.id) { mutableStateOf(false) }

    Column(modifier = Modifier.fillMaxSize()) {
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
                Icon(
                    imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                    contentDescription = "Back",
                    tint = MfcColors.Espresso,
                )
            }
            Text(
                text = "Collect Payment",
                fontWeight = FontWeight.Bold,
                fontSize = 19.sp,
                color = MfcColors.Espresso,
            )
        }

        Column(
            modifier = Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .mfcEntrance(offsetYDp = 14f),
                color = MfcColors.Card,
                shape = RoundedCornerShape(22.dp),
                border = BorderStroke(1.dp, MfcColors.BorderWarm),
                shadowElevation = 2.dp,
            ) {
                Column(
                    modifier = Modifier.padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(18.dp),
                ) {
                    Text(
                        text = "Order #${delivery.orderId}",
                        fontWeight = FontWeight.Bold,
                        fontSize = 17.sp,
                        color = MfcColors.Espresso,
                    )

                    HorizontalDivider(color = MfcColors.DividerWarm)

                    // Payment Mode row
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(
                            text = "Payment Mode",
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Medium,
                            color = MfcColors.Ink,
                        )
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(999.dp))
                                .background(MfcColors.SaffronTint)
                                .padding(horizontal = 12.dp, vertical = 5.dp),
                        ) {
                            Text(
                                text = "Cash on Delivery",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = MfcColors.SaffronDeep,
                            )
                        }
                    }

                    // Highlighted Amount to Collect Box
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = "Amount to Collect",
                            fontSize = 13.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = MfcColors.Ink,
                        )
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(16.dp))
                                .background(MfcColors.CreamSoft)
                                .padding(horizontal = 18.dp, vertical = 20.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(14.dp),
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(46.dp)
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(MfcColors.SaffronTint),
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Payments,
                                    contentDescription = null,
                                    tint = MfcColors.Saffron,
                                    modifier = Modifier.size(26.dp),
                                )
                            }
                            Text(
                                text = delivery.displayAmount,
                                fontSize = 34.sp,
                                fontWeight = FontWeight.Bold,
                                color = MfcColors.Espresso,
                            )
                        }
                    }

                    // Confirmation Checkbox
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .clickable(enabled = !isBusy) { confirmed = !confirmed }
                            .padding(vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Checkbox(
                            checked = confirmed,
                            onCheckedChange = { confirmed = it },
                            enabled = !isBusy,
                            colors = CheckboxDefaults.colors(
                                checkedColor = MfcColors.Saffron,
                                checkmarkColor = Color.White,
                                uncheckedColor = MfcColors.Muted,
                            ),
                        )
                        Text(
                            text = "I have collected ${delivery.displayAmount} in cash from the customer.",
                            fontSize = 13.5.sp,
                            fontWeight = FontWeight.Medium,
                            color = MfcColors.Espresso,
                            lineHeight = 19.sp,
                            modifier = Modifier.weight(1f),
                        )
                    }
                }
            }
            Spacer(Modifier.height(8.dp))
        }

        // Bottom Full-Width Confirm Collection Button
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
                Button(
                    onClick = onConfirmCollection,
                    enabled = confirmed && !isBusy && isOnline,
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
                        targetState = isBusy,
                        transitionSpec = { fadeIn(tween(180)) togetherWith fadeOut(tween(140)) },
                        label = "collect_btn_state",
                    ) { busy ->
                        if (busy) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(20.dp),
                                color = Color.White,
                                strokeWidth = 2.dp,
                            )
                        } else {
                            Text(
                                text = "Confirm Collection",
                                fontSize = 15.5.sp,
                                fontWeight = FontWeight.Bold,
                            )
                        }
                    }
                }
            }
        }
    }
}
