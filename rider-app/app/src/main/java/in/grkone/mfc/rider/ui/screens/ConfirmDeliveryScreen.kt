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
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.VerifiedUser
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.grkone.mfc.rider.data.RiderDelivery
import `in`.grkone.mfc.rider.ui.components.AnimatedPulseDot
import `in`.grkone.mfc.rider.ui.components.mfcEntrance
import `in`.grkone.mfc.rider.ui.components.mfcPressScale
import `in`.grkone.mfc.rider.ui.theme.MfcColors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun ConfirmDeliveryScreen(
    delivery: RiderDelivery,
    isBusy: Boolean,
    isOnline: Boolean,
    otpError: String?,
    onBack: () -> Unit,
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

    val topSpacer by animateDpAsState(
        targetValue = if (isKeyboardOpen) 6.dp else 24.dp,
        animationSpec = tween(200),
        label = "otp_top_spacer",
    )
    val badgeSize by animateDpAsState(
        targetValue = if (isKeyboardOpen) 50.dp else 74.dp,
        animationSpec = tween(200),
        label = "otp_badge_size",
    )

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
                text = "Confirm Delivery",
                fontWeight = FontWeight.Bold,
                fontSize = 20.sp,
                color = MfcColors.Espresso,
            )
        }

        Column(
            modifier = Modifier
                .weight(1f)
                .verticalScroll(scrollState)
                .padding(horizontal = 24.dp, vertical = 12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Spacer(Modifier.height(topSpacer))
            Box(
                modifier = Modifier.mfcEntrance(offsetYDp = 12f),
                contentAlignment = Alignment.Center,
            ) {
                AnimatedPulseDot(
                    color = MfcColors.Saffron,
                    size = if (isKeyboardOpen) 26.dp else 40.dp,
                    active = true,
                )
                Box(
                    modifier = Modifier
                        .size(badgeSize)
                        .clip(CircleShape)
                        .background(MfcColors.SaffronTint),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = Icons.Rounded.VerifiedUser,
                        contentDescription = null,
                        tint = MfcColors.Saffron,
                        modifier = Modifier.size(if (isKeyboardOpen) 26.dp else 36.dp),
                    )
                }
            }

            Spacer(Modifier.height(if (isKeyboardOpen) 12.dp else 20.dp))
            Text(
                text = "Enter Delivery OTP",
                fontFamily = FontFamily.Serif,
                fontWeight = FontWeight.Bold,
                fontSize = if (isKeyboardOpen) 21.sp else 24.sp,
                color = MfcColors.Espresso,
                modifier = Modifier.mfcEntrance(delayMs = 60, offsetYDp = 10f),
            )
            Spacer(Modifier.height(6.dp))
            Text(
                text = "Ask the customer for the 6-digit OTP to complete order #${delivery.orderId}.",
                fontSize = 13.5.sp,
                color = MfcColors.Muted,
                textAlign = TextAlign.Center,
                modifier = Modifier.mfcEntrance(delayMs = 100, offsetYDp = 10f),
            )

            Spacer(Modifier.height(if (isKeyboardOpen) 18.dp else 24.dp))

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .bringIntoViewRequester(otpBringIntoView),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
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
                                        .height(58.dp)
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
                    Column {
                        Spacer(Modifier.height(12.dp))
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
                }

                Spacer(Modifier.height(22.dp))

                Button(
                    onClick = { onSubmitOtp(otp) },
                    enabled = otp.length == 6 && !isBusy && isOnline,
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
                                Text("Complete Delivery", fontSize = 15.5.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }

                if (isKeyboardOpen) {
                    Spacer(Modifier.height(16.dp))
                }
            }
        }
    }
}
