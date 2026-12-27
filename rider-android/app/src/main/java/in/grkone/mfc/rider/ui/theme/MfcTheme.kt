package `in`.grkone.mfc.rider.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

object MfcColors {
    val Cream = Color(0xFFFCF6EA)
    val CreamSoft = Color(0xFFFFF5E8)
    val Card = Color(0xFFFFFCF8)
    val Saffron = Color(0xFFEA580C)
    val SaffronDeep = Color(0xFFC2410C)
    val SaffronTint = Color(0xFFFCE8D5)
    val Espresso = Color(0xFF241309)
    val Ink = Color(0xFF3D2E25)
    val Muted = Color(0xFF6E6055)
    val BorderWarm = Color(0xFFEEDEC9)
    val DividerWarm = Color(0xFFF0E2D3)
    val OnlineGreen = Color(0xFF15803D)
    val OnlineGreenBg = Color(0xFFECF9F0)
    val Danger = Color(0xFF991B1B)
    val DangerBg = Color(0xFFFEE2E2)
    val DangerBorder = Color(0xFFF3C8CD)
    val OfflineGray = Color(0xFF57534E)
}

private val MfcLightColorScheme = lightColorScheme(
    primary = MfcColors.Saffron,
    onPrimary = Color.White,
    primaryContainer = MfcColors.SaffronTint,
    onPrimaryContainer = MfcColors.SaffronDeep,
    secondary = MfcColors.Espresso,
    onSecondary = Color.White,
    background = MfcColors.Cream,
    onBackground = MfcColors.Espresso,
    surface = MfcColors.Card,
    onSurface = MfcColors.Espresso,
    surfaceVariant = MfcColors.CreamSoft,
    onSurfaceVariant = MfcColors.Muted,
    outline = MfcColors.BorderWarm,
    error = MfcColors.Danger,
    errorContainer = MfcColors.DangerBg,
)

private val MfcTypography = Typography(
    displaySmall = TextStyle(
        fontFamily = FontFamily.Serif,
        fontWeight = FontWeight.Bold,
        fontSize = 32.sp,
        lineHeight = 36.sp,
        color = MfcColors.Espresso,
    ),
    headlineMedium = TextStyle(
        fontFamily = FontFamily.Serif,
        fontWeight = FontWeight.Bold,
        fontSize = 24.sp,
        lineHeight = 30.sp,
        color = MfcColors.Espresso,
    ),
    titleLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 20.sp,
        lineHeight = 26.sp,
        color = MfcColors.Espresso,
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 16.sp,
        lineHeight = 22.sp,
        color = MfcColors.Espresso,
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp,
        color = MfcColors.Ink,
    ),
    bodySmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 12.sp,
        lineHeight = 16.sp,
        color = MfcColors.Muted,
    ),
    labelLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 14.sp,
        lineHeight = 18.sp,
    ),
)

@Composable
fun MfcRiderTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = MfcLightColorScheme,
        typography = MfcTypography,
        content = content,
    )
}
