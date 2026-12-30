package `in`.grkone.mfc.rider.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.grkone.mfc.rider.R
import `in`.grkone.mfc.rider.data.RiderDelivery
import `in`.grkone.mfc.rider.ui.theme.MfcColors
import java.time.Instant
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

private val ORDER_TIME_FORMATTER: DateTimeFormatter = DateTimeFormatter.ofPattern("h:mm a")

private fun parseInstant(raw: String?): Instant? {
    if (raw.isNullOrBlank()) return null
    return runCatching { Instant.parse(raw) }.getOrNull()
        ?: runCatching { OffsetDateTime.parse(raw).toInstant() }.getOrNull()
}

fun formatOrderTime(raw: String?): String? {
    val instant = parseInstant(raw) ?: return null
    return instant.atZone(ZoneId.systemDefault()).format(ORDER_TIME_FORMATTER)
}

fun isOrderToday(raw: String?): Boolean {
    val instant = parseInstant(raw) ?: return false
    val date = instant.atZone(ZoneId.systemDefault()).toLocalDate()
    return date == LocalDate.now(ZoneId.systemDefault())
}

fun formatDistanceKm(
    fromLat: Double?,
    fromLng: Double?,
    toLat: Double?,
    toLng: Double?,
): String? {
    if (
        fromLat == null || fromLng == null ||
        toLat == null || toLng == null ||
        !fromLat.isFinite() || !fromLng.isFinite() ||
        !toLat.isFinite() || !toLng.isFinite()
    ) return null
    val earthRadiusKm = 6371.0
    val dLat = Math.toRadians(toLat - fromLat)
    val dLng = Math.toRadians(toLng - fromLng)
    val a = sin(dLat / 2).pow(2) +
        cos(Math.toRadians(fromLat)) * cos(Math.toRadians(toLat)) * sin(dLng / 2).pow(2)
    val c = 2 * asin(sqrt(a.coerceIn(0.0, 1.0)))
    val km = earthRadiusKm * c
    return if (km < 1.0) {
        val m = (km * 1000).toInt().coerceAtLeast(50)
        "$m m"
    } else {
        "${"%.1f".format(km)} km"
    }
}

fun branchDisplayAddress(branchId: String): String = when (branchId.lowercase()) {
    "thagarapuvalasa" -> "Door No. 1-49-163, Bheemili-Thagarapuvalasa Rd, Adarsa Nagar"
    "sangivalasa" -> "NRI Medical Institute Area, Sangivalasa, Bheemunipatnam"
    else -> "Manikanta Food Court"
}

fun deliveryItemCount(delivery: RiderDelivery): Int {
    val summed = delivery.lines.sumOf { it.quantity }
    return if (summed > 0) summed else delivery.lines.size
}

/**
 * Subtle warm storefront line-art accent matching the Login screen aesthetic.
 */
@Composable
fun StorefrontLineArt(
    modifier: Modifier = Modifier,
    tint: Color = MfcColors.Saffron,
) {
    Canvas(
        modifier = modifier
            .fillMaxWidth()
            .height(92.dp)
    ) {
        val w = size.width
        val h = size.height
        val lineColor = tint.copy(alpha = 0.24f)
        val fillColor = tint.copy(alpha = 0.06f)
        val stroke = Stroke(width = 2.2f, cap = StrokeCap.Round, join = StrokeJoin.Round)

        // Ground line
        drawLine(lineColor, Offset(w * 0.04f, h * 0.92f), Offset(w * 0.96f, h * 0.92f), strokeWidth = 2f)

        // Main building block
        val left = w * 0.44f
        val right = w * 0.90f
        val top = h * 0.24f
        val bottom = h * 0.92f
        drawRoundRect(
            color = fillColor,
            topLeft = Offset(left, top),
            size = Size(right - left, bottom - top),
            cornerRadius = CornerRadius(6f, 6f),
        )
        drawRoundRect(
            color = lineColor,
            topLeft = Offset(left, top),
            size = Size(right - left, bottom - top),
            cornerRadius = CornerRadius(6f, 6f),
            style = stroke,
        )

        // Roof line & overhang
        drawLine(lineColor, Offset(left - w * 0.03f, top), Offset(right + w * 0.02f, top), strokeWidth = 2.6f)
        drawLine(lineColor, Offset(left + w * 0.02f, top - h * 0.08f), Offset(right - w * 0.02f, top - h * 0.08f), strokeWidth = 2f)

        // Windows & door
        val winW = (right - left) * 0.19f
        val winH = (bottom - top) * 0.34f
        val winY = top + (bottom - top) * 0.22f
        listOf(0.08f, 0.36f, 0.64f).forEach { frac ->
            val wx = left + (right - left) * frac
            drawRoundRect(
                color = lineColor,
                topLeft = Offset(wx, winY),
                size = Size(winW, winH),
                cornerRadius = CornerRadius(4f, 4f),
                style = stroke,
            )
        }

        // Small trees/bushes on the left
        listOf(0.14f to 0.22f, 0.25f to 0.28f, 0.36f to 0.19f).forEach { (cxFrac, rFrac) ->
            val r = h * rFrac
            drawCircle(fillColor, radius = r, center = Offset(w * cxFrac, h * 0.92f - r * 1.1f))
            drawCircle(lineColor, radius = r, center = Offset(w * cxFrac, h * 0.92f - r * 1.1f), style = stroke)
            drawLine(lineColor, Offset(w * cxFrac, h * 0.92f - r * 0.1f), Offset(w * cxFrac, h * 0.92f), strokeWidth = 2f)
        }
    }
}

/**
 * Clean minimal delivery scooter artwork drawn with Compose Canvas (no external bitmap needed).
 */
@Composable
fun RiderScooterIllustration(
    modifier: Modifier = Modifier,
    accent: Color = MfcColors.Saffron,
    subtle: Boolean = false,
) {
    val lineColor = if (subtle) accent.copy(alpha = 0.55f) else accent
    val fillBag = if (subtle) accent.copy(alpha = 0.14f) else accent
    val wheelFill = if (subtle) accent.copy(alpha = 0.10f) else MfcColors.Espresso.copy(alpha = 0.85f)
    val speedLineColor = accent.copy(alpha = if (subtle) 0.26f else 0.40f)

    Canvas(
        modifier = modifier
            .fillMaxWidth()
            .height(if (subtle) 84.dp else 128.dp)
    ) {
        val cx = size.width / 2f
        val baseY = size.height * 0.84f
        val s = (size.height / 120f).coerceIn(0.65f, 1.3f)
        val stroke = Stroke(width = 3.2f * s, cap = StrokeCap.Round, join = StrokeJoin.Round)

        // Road & speed lines
        drawLine(speedLineColor, Offset(cx - 118f * s, baseY), Offset(cx + 118f * s, baseY), strokeWidth = 2.4f * s, cap = StrokeCap.Round)
        drawLine(speedLineColor, Offset(cx - 110f * s, baseY - 22f * s), Offset(cx - 72f * s, baseY - 22f * s), strokeWidth = 2.6f * s, cap = StrokeCap.Round)
        drawLine(speedLineColor, Offset(cx - 98f * s, baseY - 38f * s), Offset(cx - 66f * s, baseY - 38f * s), strokeWidth = 2.2f * s, cap = StrokeCap.Round)

        // Wheels
        val wheelR = 14f * s
        val backWheel = Offset(cx - 38f * s, baseY - wheelR)
        val frontWheel = Offset(cx + 38f * s, baseY - wheelR)
        drawCircle(wheelFill, radius = wheelR, center = backWheel)
        drawCircle(Color.White, radius = wheelR * 0.45f, center = backWheel)
        drawCircle(lineColor, radius = wheelR, center = backWheel, style = stroke)

        drawCircle(wheelFill, radius = wheelR, center = frontWheel)
        drawCircle(Color.White, radius = wheelR * 0.45f, center = frontWheel)
        drawCircle(lineColor, radius = wheelR, center = frontWheel, style = stroke)

        // Scooter chassis
        val body = Path().apply {
            moveTo(cx - 48f * s, baseY - 18f * s)
            lineTo(cx - 20f * s, baseY - 36f * s)
            lineTo(cx + 12f * s, baseY - 36f * s)
            lineTo(cx + 22f * s, baseY - 22f * s)
            lineTo(cx + 34f * s, baseY - 56f * s)
            lineTo(cx + 46f * s, baseY - 18f * s)
        }
        drawPath(body, color = lineColor, style = stroke)

        // Handlebar
        drawLine(lineColor, Offset(cx + 24f * s, baseY - 56f * s), Offset(cx + 38f * s, baseY - 60f * s), strokeWidth = 3.5f * s, cap = StrokeCap.Round)

        // Delivery thermal bag on rear rack
        val bagLeft = cx - 64f * s
        val bagTop = baseY - 78f * s
        drawRoundRect(
            color = fillBag,
            topLeft = Offset(bagLeft, bagTop),
            size = Size(34f * s, 32f * s),
            cornerRadius = CornerRadius(6f * s, 6f * s),
        )
        drawRoundRect(
            color = lineColor,
            topLeft = Offset(bagLeft, bagTop),
            size = Size(34f * s, 32f * s),
            cornerRadius = CornerRadius(6f * s, 6f * s),
            style = stroke,
        )

        // Rider torso + arms
        drawLine(lineColor, Offset(cx - 6f * s, baseY - 40f * s), Offset(cx + 6f * s, baseY - 68f * s), strokeWidth = 4.2f * s, cap = StrokeCap.Round)
        drawLine(lineColor, Offset(cx + 5f * s, baseY - 63f * s), Offset(cx + 26f * s, baseY - 56f * s), strokeWidth = 3.2f * s, cap = StrokeCap.Round)

        // Helmet head
        val headCenter = Offset(cx + 12f * s, baseY - 82f * s)
        drawCircle(fillBag, radius = 12f * s, center = headCenter)
        drawCircle(lineColor, radius = 12f * s, center = headCenter, style = stroke)
    }
}

/**
 * Clean empty-state block for when the rider has no active deliveries.
 * Uses dedicated theme-matched transparent spot illustrations for Light and Dark/Midnight.
 */
@Composable
fun NoActiveDeliveriesState(
    title: String = "No Active Deliveries",
    subtitle: String = "You don't have any assigned deliveries right now.\nNew orders will appear here once assigned by the branch.",
    actionLabel: String = "Check for Orders",
    isLoading: Boolean = false,
    onAction: (() -> Unit)? = null,
    footer: @Composable (() -> Unit)? = null,
    modifier: Modifier = Modifier,
) {
    val illustrationRes = if (MfcColors.isDark) {
        R.drawable.rider_empty_deliveries_dark
    } else {
        R.drawable.rider_empty_deliveries_light
    }

    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 20.dp, vertical = 22.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Image(
            painter = painterResource(id = illustrationRes),
            contentDescription = null,
            contentScale = ContentScale.Fit,
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(640f / 306f)
                .mfcGentleFloat(amplitudeDp = 2.5f, durationMs = 3400),
        )

        Spacer(Modifier.height(16.dp))

        Text(
            text = title,
            fontSize = 21.sp,
            fontWeight = FontWeight.Bold,
            color = MfcColors.Espresso,
            textAlign = TextAlign.Center,
        )

        Spacer(Modifier.height(8.dp))

        Text(
            text = subtitle,
            fontSize = 13.5.sp,
            lineHeight = 20.sp,
            color = MfcColors.Muted,
            textAlign = TextAlign.Center,
        )

        if (onAction != null) {
            Spacer(Modifier.height(22.dp))
            OutlinedButton(
                onClick = onAction,
                enabled = !isLoading,
                shape = RoundedCornerShape(14.dp),
                border = BorderStroke(1.5.dp, MfcColors.Saffron),
                colors = ButtonDefaults.outlinedButtonColors(
                    containerColor = Color.Transparent,
                    contentColor = MfcColors.Saffron,
                    disabledContentColor = MfcColors.Saffron.copy(alpha = 0.65f),
                ),
                contentPadding = PaddingValues(horizontal = 24.dp, vertical = 10.dp),
                modifier = Modifier
                    .height(46.dp)
                    .widthIn(min = 210.dp)
                    .mfcPressScale(0.96f),
            ) {
                Icon(
                    imageVector = Icons.Rounded.Refresh,
                    contentDescription = null,
                    modifier = Modifier
                        .size(19.dp)
                        .mfcSpin(spinning = isLoading),
                )
                Spacer(Modifier.width(8.dp))
                Text(
                    text = if (isLoading) "Checking…" else actionLabel,
                    fontSize = 14.5.sp,
                    fontWeight = FontWeight.Bold,
                )
            }
        }

        if (footer != null) {
            Spacer(Modifier.height(12.dp))
            footer()
        }
    }
}

/**
 * Clean parcel box with verification badge drawn for the OTP Confirm Delivery screen.
 */
@Composable
fun ParcelCheckIllustration(
    modifier: Modifier = Modifier,
    accent: Color = MfcColors.Saffron,
) {
    Canvas(modifier = modifier.size(116.dp)) {
        val w = size.width
        val h = size.height
        val stroke = Stroke(width = 3.4f, cap = StrokeCap.Round, join = StrokeJoin.Round)
        val softFill = accent.copy(alpha = 0.14f)

        // Soft floor shadow
        drawOval(
            color = accent.copy(alpha = 0.10f),
            topLeft = Offset(w * 0.12f, h * 0.80f),
            size = Size(w * 0.76f, h * 0.12f),
        )

        // Box body
        val bx = w * 0.18f
        val by = h * 0.30f
        val bw = w * 0.56f
        val bh = h * 0.52f
        drawRoundRect(
            color = softFill,
            topLeft = Offset(bx, by),
            size = Size(bw, bh),
            cornerRadius = CornerRadius(12f, 12f),
        )
        drawRoundRect(
            color = accent,
            topLeft = Offset(bx, by),
            size = Size(bw, bh),
            cornerRadius = CornerRadius(12f, 12f),
            style = stroke,
        )

        // Box top flaps & tape
        drawLine(accent, Offset(bx, by + bh * 0.28f), Offset(bx + bw, by + bh * 0.28f), strokeWidth = 2.8f)
        drawRoundRect(
            color = accent.copy(alpha = 0.28f),
            topLeft = Offset(bx + bw * 0.40f, by),
            size = Size(bw * 0.20f, bh * 0.48f),
            cornerRadius = CornerRadius(4f, 4f),
        )

        // Check badge overlapping bottom-right
        val badgeCenter = Offset(w * 0.74f, h * 0.70f)
        val badgeR = w * 0.16f
        drawCircle(color = accent, radius = badgeR, center = badgeCenter)
        val check = Path().apply {
            moveTo(badgeCenter.x - badgeR * 0.40f, badgeCenter.y)
            lineTo(badgeCenter.x - badgeR * 0.10f, badgeCenter.y + badgeR * 0.32f)
            lineTo(badgeCenter.x + badgeR * 0.42f, badgeCenter.y - badgeR * 0.26f)
        }
        drawPath(check, color = Color.White, style = Stroke(width = 4.2f, cap = StrokeCap.Round, join = StrokeJoin.Round))
    }
}

/**
 * Clean hand-holding-rupee-note illustration for COD payment confirmation.
 */
@Composable
fun CashHandIllustration(
    modifier: Modifier = Modifier,
    accent: Color = MfcColors.Saffron,
) {
    Canvas(modifier = modifier.size(width = 148.dp, height = 100.dp)) {
        val w = size.width
        val h = size.height
        val stroke = Stroke(width = 3.4f, cap = StrokeCap.Round, join = StrokeJoin.Round)
        val softFill = accent.copy(alpha = 0.14f)

        // Subtle sparkle rays
        drawLine(accent.copy(alpha = 0.55f), Offset(w * 0.28f, h * 0.16f), Offset(w * 0.24f, h * 0.06f), strokeWidth = 2.6f, cap = StrokeCap.Round)
        drawLine(accent.copy(alpha = 0.55f), Offset(w * 0.40f, h * 0.12f), Offset(w * 0.40f, h * 0.02f), strokeWidth = 2.6f, cap = StrokeCap.Round)
        drawLine(accent.copy(alpha = 0.55f), Offset(w * 0.62f, h * 0.14f), Offset(w * 0.66f, h * 0.04f), strokeWidth = 2.6f, cap = StrokeCap.Round)

        // Rupee banknote tilted slightly
        val notePath = Path().apply {
            moveTo(w * 0.22f, h * 0.34f)
            lineTo(w * 0.72f, h * 0.18f)
            lineTo(w * 0.80f, h * 0.44f)
            lineTo(w * 0.30f, h * 0.60f)
            close()
        }
        drawPath(notePath, color = softFill)
        drawPath(notePath, color = accent, style = stroke)

        // Center coin emblem on note
        val coinCenter = Offset(w * 0.51f, h * 0.39f)
        drawCircle(color = accent.copy(alpha = 0.22f), radius = h * 0.12f, center = coinCenter)
        drawCircle(color = accent, radius = h * 0.12f, center = coinCenter, style = stroke)

        // Stylized outstretched palm below note
        val handPath = Path().apply {
            moveTo(w * 0.14f, h * 0.66f)
            lineTo(w * 0.30f, h * 0.64f)
            lineTo(w * 0.56f, h * 0.64f)
            quadraticTo(w * 0.78f, h * 0.62f, w * 0.84f, h * 0.68f)
            quadraticTo(w * 0.80f, h * 0.78f, w * 0.58f, h * 0.82f)
            lineTo(w * 0.24f, h * 0.86f)
            lineTo(w * 0.14f, h * 0.84f)
            close()
        }
        drawPath(handPath, color = softFill)
        drawPath(handPath, color = accent, style = stroke)

        // Wrist cuff
        drawRoundRect(
            color = accent.copy(alpha = 0.22f),
            topLeft = Offset(w * 0.08f, h * 0.62f),
            size = Size(w * 0.10f, h * 0.26f),
            cornerRadius = CornerRadius(6f, 6f),
        )
        drawRoundRect(
            color = accent,
            topLeft = Offset(w * 0.08f, h * 0.62f),
            size = Size(w * 0.10f, h * 0.26f),
            cornerRadius = CornerRadius(6f, 6f),
            style = stroke,
        )
    }
}

