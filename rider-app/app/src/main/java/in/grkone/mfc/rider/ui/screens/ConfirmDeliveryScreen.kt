package `in`.grkone.mfc.rider.ui.screens

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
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
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.ChevronRight
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Payments
import androidx.compose.material.icons.rounded.Refresh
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.focus.onFocusEvent
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.grkone.mfc.rider.data.RiderDelivery
import `in`.grkone.mfc.rider.ui.components.CashHandIllustration
import `in`.grkone.mfc.rider.ui.components.ParcelCheckIllustration
import `in`.grkone.mfc.rider.ui.components.mfcEntrance
import `in`.grkone.mfc.rider.ui.components.mfcPressScale
import `in`.grkone.mfc.rider.ui.theme.MfcColors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun ConfirmDeliveryScreen(
    delivery: RiderDelivery,
    isBusy: Boolean,
    isResendingOtp: Boolean = false,
    isOnline: Boolean,
    otpError: String?,
    onBack: () -> Unit,
    onOpenCollectPayment: () -> Unit = {},
    onResendOtp: () -> Unit = {},
    onSubmitOtp: (String) -> Unit,
    onClearError: () -> Unit,
) {
    var otp by rememberSaveable { mutableStateOf("") }
    val shakeOffset = remember { Animatable(0f) }
    val scrollState = rememberScrollState()
    val scope = rememberCoroutineScope()
    val otpBringIntoView = remember { BringIntoViewRequester() }
    val density = LocalDensity.current
    val isKeyboardOpen = WindowInsets.ime.getBottom(density) > 0

    LaunchedEffect(isKeyboardOpen) {
        if (isKeyboardOpen) {
            delay(120L)
            otpBringIntoView.bringIntoView()
        }
    }

    LaunchedEffect(otpError) {
        if (!otpError.isNullOrBlank()) {
            shakeOffset.snapTo(0f)
            listOf(-18f, 18f, -12f, 12f, -6f, 6f, 0f).forEach { target ->
                shakeOffset.animateTo(target, tween(45))
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .imePadding(),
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
                Icon(
                    imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                    contentDescription = "Back",
                    tint = MfcColors.Espresso,
                )
            }
            Text(
                text = "Confirm Delivery",
                fontWeight = FontWeight.Bold,
                fontSize = 19.sp,
                color = MfcColors.Espresso,
            )
        }

        Column(
            modifier = Modifier
                .weight(1f)
                .verticalScroll(scrollState)
                .padding(horizontal = 16.dp, vertical = 8.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(20.dp),
        ) {
            // Crisp white confirmation card matching the updated mockup
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .mfcEntrance(offsetYDp = 14f)
                    .bringIntoViewRequester(otpBringIntoView),
                color = MfcColors.Card,
                shape = RoundedCornerShape(22.dp),
                border = BorderStroke(1.dp, MfcColors.BorderWarm),
                shadowElevation = 2.dp,
            ) {
                Column(
                    modifier = Modifier.padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    Text(
                        text = "Order #${delivery.orderId}",
                        fontWeight = FontWeight.Bold,
                        fontSize = 16.sp,
                        color = MfcColors.Espresso,
                    )

                    HorizontalDivider(color = MfcColors.DividerWarm)

                    // Title
                    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text(
                            text = "Delivery Confirmation",
                            fontWeight = FontWeight.Bold,
                            fontSize = 16.5.sp,
                            color = MfcColors.Espresso,
                        )
                        Text(
                            text = if (delivery.isCodPending) {
                                "Collect cash payment and verify the customer OTP."
                            } else {
                                "Complete the delivery with the customer's 6-digit OTP."
                            },
                            fontSize = 12.5.sp,
                            color = MfcColors.Muted,
                        )
                    }

                    // Collect Payment Row (for COD orders)
                    if (delivery.paymentMethod != "pay_at_counter") {
                        if (delivery.isCodPending) {
                            Surface(
                                color = MfcColors.CreamSoft,
                                shape = RoundedCornerShape(14.dp),
                                border = BorderStroke(1.dp, MfcColors.Saffron.copy(alpha = 0.35f)),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .mfcPressScale(0.98f)
                                    .clip(RoundedCornerShape(14.dp))
                                    .clickable(onClick = onOpenCollectPayment),
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 14.dp),
                                    verticalAlignment = Alignment.CenterVertically,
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
                                            imageVector = Icons.Rounded.Payments,
                                            contentDescription = null,
                                            tint = MfcColors.Saffron,
                                            modifier = Modifier.size(21.dp),
                                        )
                                    }
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = "Collect Payment",
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 14.5.sp,
                                            color = MfcColors.Espresso,
                                        )
                                        Text(
                                            text = "Cash to be collected: ${delivery.displayAmount}",
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = MfcColors.SaffronDeep,
                                        )
                                    }
                                    Icon(
                                        imageVector = Icons.Rounded.ChevronRight,
                                        contentDescription = null,
                                        tint = MfcColors.SaffronDeep,
                                    )
                                }
                            }
                        } else if (delivery.paymentStatus == "paid") {
                            Surface(
                                color = MfcColors.OnlineGreenBg,
                                shape = RoundedCornerShape(14.dp),
                                border = BorderStroke(1.dp, MfcColors.OnlineGreen.copy(alpha = 0.25f)),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.CheckCircle,
                                        contentDescription = null,
                                        tint = MfcColors.OnlineGreen,
                                        modifier = Modifier.size(22.dp),
                                    )
                                    Text(
                                        text = "Payment Collected · ${delivery.displayAmount}",
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 13.5.sp,
                                        color = MfcColors.OnlineGreen,
                                    )
                                }
                            }
                        }
                    }

                    // Rounded OTP header row
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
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
                                imageVector = Icons.Rounded.Lock,
                                contentDescription = null,
                                tint = MfcColors.Saffron,
                                modifier = Modifier.size(20.dp),
                            )
                        }
                        Column {
                            Text(
                                text = "Enter OTP",
                                fontWeight = FontWeight.Bold,
                                fontSize = 14.5.sp,
                                color = MfcColors.Espresso,
                            )
                            Text(
                                text = "From customer (6 digits)",
                                fontSize = 12.sp,
                                color = MfcColors.Muted,
                            )
                        }
                    }

                    BasicTextField(
                        value = otp,
                        onValueChange = { raw ->
                            val digits = raw.filter { it.isDigit() }.take(6)
                            otp = digits
                            if (otpError != null) onClearError()
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .onFocusEvent { f ->
                                if (f.isFocused) {
                                    scope.launch {
                                        delay(180L)
                                        otpBringIntoView.bringIntoView()
                                    }
                                }
                            },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                        decorationBox = {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .graphicsLayer { translationX = shakeOffset.value },
                                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
                            ) {
                                repeat(6) { idx ->
                                    val char = otp.getOrNull(idx)?.toString() ?: ""
                                    val active = otp.length == idx
                                    val filled = char.isNotEmpty()
                                    val borderColor by animateColorAsState(
                                        targetValue = when {
                                            !otpError.isNullOrBlank() -> MfcColors.Danger
                                            active || filled -> MfcColors.Saffron
                                            else -> MfcColors.BorderWarm
                                        },
                                        animationSpec = tween(180),
                                        label = "otp_border_$idx",
                                    )
                                    val borderWidth by animateDpAsState(
                                        targetValue = if (active) 2.2.dp else 1.2.dp,
                                        animationSpec = tween(160),
                                        label = "otp_width_$idx",
                                    )
                                    val boxScale by animateFloatAsState(
                                        targetValue = if (filled) 1.04f else 1f,
                                        animationSpec = spring(
                                            dampingRatio = Spring.DampingRatioMediumBouncy,
                                            stiffness = Spring.StiffnessMedium,
                                        ),
                                        label = "otp_scale_$idx",
                                    )
                                    Box(
                                        modifier = Modifier
                                            .weight(1f)
                                            .height(56.dp)
                                            .scale(boxScale)
                                            .clip(RoundedCornerShape(14.dp))
                                            .background(MfcColors.InputBg)
                                            .border(
                                                width = borderWidth,
                                                color = borderColor,
                                                shape = RoundedCornerShape(14.dp),
                                            ),
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        Text(
                                            text = char,
                                            fontSize = 22.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = MfcColors.Espresso,
                                        )
                                    }
                                }
                            }
                        },
                    )

                    AnimatedVisibility(
                        visible = !otpError.isNullOrBlank(),
                        enter = expandVertically() + fadeIn(),
                        exit = shrinkVertically() + fadeOut(),
                    ) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(MfcColors.DangerBg, RoundedCornerShape(12.dp))
                                .padding(horizontal = 14.dp, vertical = 10.dp),
                        ) {
                            Text(
                                text = otpError.orEmpty(),
                                color = MfcColors.Danger,
                                fontSize = 12.5.sp,
                                fontWeight = FontWeight.Medium,
                                textAlign = TextAlign.Center,
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }

                    AnimatedVisibility(
                        visible = delivery.isCodPending,
                        enter = expandVertically() + fadeIn(),
                        exit = shrinkVertically() + fadeOut(),
                    ) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(MfcColors.SaffronTint, RoundedCornerShape(12.dp))
                                .border(1.dp, MfcColors.Saffron.copy(alpha = 0.35f), RoundedCornerShape(12.dp))
                                .padding(horizontal = 14.dp, vertical = 10.dp),
                        ) {
                            Text(
                                text = "Collect ${delivery.displayAmount} COD payment above before completing delivery.",
                                color = MfcColors.SaffronDeep,
                                fontSize = 12.5.sp,
                                fontWeight = FontWeight.SemiBold,
                                textAlign = TextAlign.Center,
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }

                    Button(
                        onClick = { onSubmitOtp(otp) },
                        enabled = otp.length == 6 && !delivery.isCodPending && !isBusy && isOnline,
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
                            label = "otp_submit_btn",
                        ) { busy ->
                            if (busy) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(20.dp),
                                    color = Color.White,
                                    strokeWidth = 2.dp,
                                )
                            } else {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(Icons.Rounded.Check, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Spacer(Modifier.width(8.dp))
                                    Text("Verify & Complete", fontSize = 15.5.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }

                    OutlinedButton(
                        onClick = onResendOtp,
                        enabled = !isResendingOtp && !isBusy && isOnline,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(46.dp)
                            .mfcPressScale(),
                        shape = RoundedCornerShape(14.dp),
                        border = BorderStroke(1.2.dp, MfcColors.Saffron.copy(alpha = 0.55f)),
                    ) {
                        if (isResendingOtp) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(18.dp),
                                color = MfcColors.Saffron,
                                strokeWidth = 2.dp,
                            )
                        } else {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Rounded.Refresh, contentDescription = null, tint = MfcColors.SaffronDeep, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(8.dp))
                                Text("Resend OTP", color = MfcColors.SaffronDeep, fontWeight = FontWeight.Bold, fontSize = 14.5.sp)
                            }
                        }
                    }

                    // Safety tip banner matching screen 09
                    Surface(
                        color = MfcColors.CreamSoft,
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, MfcColors.BorderWarm),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Info,
                                contentDescription = null,
                                tint = MfcColors.SaffronDeep,
                                modifier = Modifier.size(18.dp),
                            )
                            Text(
                                text = "Ask the customer for the OTP only after handing over the order.",
                                fontSize = 12.sp,
                                color = MfcColors.Ink,
                            )
                        }
                    }
                }
            }

            if (!isKeyboardOpen) {
                Spacer(Modifier.height(6.dp))
                if (delivery.isCodPending) {
                    CashHandIllustration(
                        modifier = Modifier.mfcEntrance(delayMs = 140, offsetYDp = 14f),
                    )
                } else {
                    ParcelCheckIllustration(
                        modifier = Modifier.mfcEntrance(delayMs = 140, offsetYDp = 14f),
                    )
                }
            } else {
                Spacer(Modifier.height(16.dp))
            }
        }
    }
}
