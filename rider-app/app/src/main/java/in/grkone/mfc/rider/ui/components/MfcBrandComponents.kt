package `in`.grkone.mfc.rider.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.grkone.mfc.rider.data.DeliveryStatus
import `in`.grkone.mfc.rider.ui.theme.MfcColors

/**
 * Draws the exact MFC chef-hat outline mark above the serif MFC wordmark.
 */
@Composable
fun MfcChefHatIcon(
    tint: Color = MfcColors.Saffron,
    width: Dp = 36.dp,
    height: Dp = 15.dp,
) {
    Canvas(modifier = Modifier.size(width = width, height = height)) {
        val sx = size.width / 64f
        val sy = size.height / 22f
        val path = Path().apply {
            moveTo(21f * sx, 18.5f * sy)
            cubicTo(16.8f * sx, 18.5f * sy, 13.5f * sx, 15.6f * sy, 13.5f * sx, 12f * sy)
            cubicTo(13.5f * sx, 9f * sy, 15.7f * sx, 6.6f * sy, 18.6f * sx, 6.2f * sy)
            cubicTo(20.1f * sx, 3.1f * sy, 23.1f * sx, 1.2f * sy, 26.6f * sx, 1.2f * sy)
            cubicTo(28.8f * sx, 1.2f * sy, 30.8f * sx, 2f * sy, 32f * sx, 3.3f * sy)
            cubicTo(33.2f * sx, 2f * sy, 35.2f * sx, 1.2f * sy, 37.4f * sx, 1.2f * sy)
            cubicTo(40.9f * sx, 1.2f * sy, 43.9f * sx, 3.1f * sy, 45.4f * sx, 6.2f * sy)
            cubicTo(48.3f * sx, 6.6f * sy, 50.5f * sx, 9f * sy, 50.5f * sx, 12f * sy)
            cubicTo(50.5f * sx, 15.6f * sy, 47.2f * sx, 18.5f * sy, 43f * sx, 18.5f * sy)
            close()
        }
        drawPath(
            path = path,
            color = tint,
            style = Stroke(width = 3f * sx.coerceAtMost(sy) * 1.15f, join = StrokeJoin.Round),
        )
    }
}

@Composable
fun MfcRiderWordmark(compact: Boolean = false) {
    if (compact) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                MfcChefHatIcon(width = 28.dp, height = 11.dp)
                Text(
                    text = "MFC",
                    fontFamily = FontFamily.Serif,
                    fontWeight = FontWeight.Bold,
                    fontSize = 18.sp,
                    color = MfcColors.Saffron,
                    lineHeight = 18.sp,
                )
            }
            Text(
                text = "Rider",
                fontWeight = FontWeight.Bold,
                fontSize = 18.sp,
                color = MfcColors.Espresso,
            )
        }
    } else {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            MfcChefHatIcon(width = 52.dp, height = 20.dp)
            Text(
                text = "MFC",
                fontFamily = FontFamily.Serif,
                fontWeight = FontWeight.Bold,
                fontSize = 36.sp,
                color = MfcColors.Saffron,
                lineHeight = 36.sp,
            )
            Spacer(Modifier.height(2.dp))
            Text(
                text = "Manikanta Food Court",
                fontFamily = FontFamily.Serif,
                fontWeight = FontWeight.Bold,
                fontSize = 18.sp,
                color = MfcColors.Espresso,
            )
            Text(
                text = "Rider App",
                fontWeight = FontWeight.Bold,
                fontSize = 14.sp,
                color = MfcColors.Saffron,
            )
        }
    }
}

@Composable
fun DeliveryStatusBadge(status: DeliveryStatus) {
    val (bg, fg) = when (status) {
        DeliveryStatus.DELIVERED -> MfcColors.OnlineGreenBg to MfcColors.OnlineGreen
        DeliveryStatus.PICKED_UP -> MfcColors.SaffronTint to MfcColors.SaffronDeep
        DeliveryStatus.ACCEPTED -> MfcColors.CreamSoft to MfcColors.SaffronDeep
        DeliveryStatus.CANCELLED -> MfcColors.DangerBg to MfcColors.Danger
        else -> MfcColors.CreamSoft to MfcColors.SaffronDeep
    }
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(999.dp))
            .background(bg)
            .padding(horizontal = 10.dp, vertical = 4.dp),
    ) {
        Text(
            text = status.label,
            color = fg,
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold,
        )
    }
}

/**
 * Real backend 4-stage delivery stepper: Assigned -> Accepted -> Picked Up -> Delivered.
 */
@Composable
fun DeliveryStatusStepper(status: DeliveryStatus) {
    val steps = listOf(
        "Assigned" to 0,
        "Accepted" to 1,
        "Picked Up" to 2,
        "Delivered" to 3,
    )
    val currentIndex = when (status) {
        DeliveryStatus.ASSIGNED, DeliveryStatus.UNASSIGNED -> 0
        DeliveryStatus.ACCEPTED -> 1
        DeliveryStatus.PICKED_UP -> 2
        DeliveryStatus.DELIVERED -> 3
        DeliveryStatus.CANCELLED -> -1
    }

    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.Top,
    ) {
        steps.forEachIndexed { index, (label, stepIdx) ->
            val completed = currentIndex > stepIdx
            val active = currentIndex == stepIdx
            val circleColor by animateColorAsState(
                targetValue = if (completed || active) MfcColors.Saffron else MfcColors.Card,
                animationSpec = tween(320),
                label = "step_circle_$index",
            )
            val borderColor by animateColorAsState(
                targetValue = if (completed || active) MfcColors.Saffron else MfcColors.BorderWarm,
                animationSpec = tween(320),
                label = "step_border_$index",
            )
            val leftLineColor by animateColorAsState(
                targetValue = when {
                    index == 0 -> Color.Transparent
                    currentIndex >= stepIdx -> MfcColors.Saffron
                    else -> MfcColors.BorderWarm
                },
                animationSpec = tween(360),
                label = "step_left_$index",
            )
            val rightLineColor by animateColorAsState(
                targetValue = when {
                    index == steps.lastIndex -> Color.Transparent
                    currentIndex > stepIdx -> MfcColors.Saffron
                    else -> MfcColors.BorderWarm
                },
                animationSpec = tween(360),
                label = "step_right_$index",
            )

            Column(
                modifier = Modifier.weight(1f),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .height(3.dp)
                            .background(leftLineColor)
                    )
                    Box(
                        modifier = Modifier.size(30.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        if (active) {
                            AnimatedPulseDot(color = MfcColors.Saffron, size = 14.dp, active = true)
                        }
                        Box(
                            modifier = Modifier
                                .size(26.dp)
                                .clip(CircleShape)
                                .background(circleColor)
                                .border(2.dp, borderColor, CircleShape),
                            contentAlignment = Alignment.Center,
                        ) {
                            when {
                                completed -> Icon(
                                    imageVector = Icons.Rounded.Check,
                                    contentDescription = null,
                                    tint = Color.White,
                                    modifier = Modifier.size(15.dp),
                                )
                                active -> Box(
                                    modifier = Modifier
                                        .size(9.dp)
                                        .clip(CircleShape)
                                        .background(Color.White)
                                )
                            }
                        }
                    }
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .height(3.dp)
                            .background(rightLineColor)
                    )
                }
                Spacer(Modifier.height(6.dp))
                Text(
                    text = label,
                    fontSize = 11.sp,
                    fontWeight = if (active || completed) FontWeight.Bold else FontWeight.Medium,
                    color = if (active || completed) MfcColors.Espresso else MfcColors.Muted,
                    textAlign = TextAlign.Center,
                )
            }
        }
    }
}

@Composable
fun OfflineBanner() {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(MfcColors.DangerBg)
            .border(1.dp, MfcColors.DangerBorder, RoundedCornerShape(12.dp))
            .padding(horizontal = 14.dp, vertical = 10.dp),
    ) {
        Text(
            text = "You are offline. Reconnect to sync or update deliveries.",
            color = MfcColors.Danger,
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold,
        )
    }
}
