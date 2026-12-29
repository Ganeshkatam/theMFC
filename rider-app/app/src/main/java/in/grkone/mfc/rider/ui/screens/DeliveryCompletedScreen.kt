package `in`.grkone.mfc.rider.ui.screens

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Payments
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.grkone.mfc.rider.ui.components.RiderScooterIllustration
import `in`.grkone.mfc.rider.ui.components.mfcEntrance
import `in`.grkone.mfc.rider.ui.components.mfcGentleFloat
import `in`.grkone.mfc.rider.ui.components.mfcPressScale
import `in`.grkone.mfc.rider.ui.theme.MfcColors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.cos
import kotlin.math.sin

/**
 * Celebratory Delivery Completed screen shown immediately after OTP verification succeeds.
 */
@Composable
fun DeliveryCompletedScreen(
    orderId: String,
    paymentCollectedAmount: String? = null,
    onBackToHome: () -> Unit,
) {
    val badgeScale = remember { Animatable(0.4f) }
    val raysAlpha = remember { Animatable(0f) }

    LaunchedEffect(Unit) {
        launch {
            badgeScale.animateTo(
                targetValue = 1f,
                animationSpec = spring(
                    dampingRatio = Spring.DampingRatioMediumBouncy,
                    stiffness = Spring.StiffnessLow,
                ),
            )
        }
        delay(160L)
        raysAlpha.animateTo(1f, tween(340))
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    colors = listOf(
                        MfcColors.OnlineGreenBg,
                        MfcColors.Cream,
                        MfcColors.OnlineGreenBg.copy(alpha = 0.7f),
                    )
                )
            )
            .navigationBarsPadding()
            .padding(horizontal = 24.dp, vertical = 28.dp),
    ) {
        Column(
            modifier = Modifier
                .align(Alignment.Center)
                .fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(18.dp),
        ) {
            // Animated Checkmark Badge with celebratory rays
            Box(
                modifier = Modifier.size(144.dp),
                contentAlignment = Alignment.Center,
            ) {
                val rayColor = MfcColors.Saffron
                Canvas(
                    modifier = Modifier
                        .fillMaxSize()
                        .graphicsLayer { alpha = raysAlpha.value }
                ) {
                    val cx = size.width / 2f
                    val cy = size.height / 2f
                    val innerR = size.minDimension * 0.36f
                    val outerR = size.minDimension * 0.48f
                    val angles = listOf(-145.0, -110.0, -70.0, -35.0, 20.0, 160.0)
                    angles.forEach { deg ->
                        val rad = Math.toRadians(deg)
                        drawLine(
                            color = rayColor,
                            start = Offset(
                                cx + (cos(rad) * innerR).toFloat(),
                                cy + (sin(rad) * innerR).toFloat(),
                            ),
                            end = Offset(
                                cx + (cos(rad) * outerR).toFloat(),
                                cy + (sin(rad) * outerR).toFloat(),
                            ),
                            strokeWidth = 6f,
                            cap = StrokeCap.Round,
                        )
                    }
                }

                Box(
                    modifier = Modifier
                        .size(84.dp)
                        .graphicsLayer {
                            scaleX = badgeScale.value
                            scaleY = badgeScale.value
                        }
                        .clip(CircleShape)
                        .background(MfcColors.OnlineGreen),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Check,
                        contentDescription = "Completed",
                        tint = Color.White,
                        modifier = Modifier.size(48.dp),
                    )
                }
            }

            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.mfcEntrance(delayMs = 120, offsetYDp = 14f),
            ) {
                Text(
                    text = "Delivery Completed!",
                    fontFamily = FontFamily.Serif,
                    fontWeight = FontWeight.Bold,
                    fontSize = 27.sp,
                    color = MfcColors.Espresso,
                    textAlign = TextAlign.Center,
                )
                Text(
                    text = "Order #$orderId has been delivered successfully.",
                    fontSize = 14.5.sp,
                    color = MfcColors.Muted,
                    textAlign = TextAlign.Center,
                )
            }

            if (!paymentCollectedAmount.isNullOrBlank()) {
                Surface(
                    color = MfcColors.Card,
                    shape = RoundedCornerShape(16.dp),
                    border = BorderStroke(1.dp, MfcColors.OnlineGreen.copy(alpha = 0.25f)),
                    shadowElevation = 2.dp,
                    modifier = Modifier
                        .fillMaxWidth()
                        .mfcEntrance(delayMs = 180, offsetYDp = 14f),
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 18.dp, vertical = 14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Payments,
                                contentDescription = null,
                                tint = MfcColors.OnlineGreen,
                                modifier = Modifier.size(20.dp),
                            )
                            Text(
                                text = "Payment Collected",
                                fontSize = 14.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = MfcColors.Espresso,
                            )
                        }
                        Text(
                            text = paymentCollectedAmount,
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Bold,
                            color = MfcColors.OnlineGreen,
                        )
                    }
                }
            }

            Spacer(Modifier.height(6.dp))

            RiderScooterIllustration(
                subtle = false,
                modifier = Modifier
                    .mfcEntrance(delayMs = 220, offsetYDp = 16f)
                    .mfcGentleFloat(amplitudeDp = 3f, durationMs = 2800),
            )
        }

        Button(
            onClick = onBackToHome,
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .height(54.dp)
                .mfcPressScale(),
            shape = RoundedCornerShape(999.dp),
            colors = ButtonDefaults.buttonColors(
                containerColor = MfcColors.Saffron,
                contentColor = Color.White,
            ),
        ) {
            Text(
                text = "Back to Home",
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold,
            )
        }
    }
}
