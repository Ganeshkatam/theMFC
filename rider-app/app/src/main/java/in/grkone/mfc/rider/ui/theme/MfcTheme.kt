package `in`.grkone.mfc.rider.ui.theme

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

enum class MfcRiderThemeMode(
    val id: String,
    val label: String,
    val subtitle: String,
    val previewBg: Color,
    val previewCard: Color,
    val previewAccent: Color,
) {
    LIGHT(
        id = "light",
        label = "Light",
        subtitle = "Clean white",
        previewBg = Color(0xFFFFFFFF),
        previewCard = Color(0xFFF6F6F6),
        previewAccent = Color(0xFFEA580C),
    ),
    DARK(
        id = "dark",
        label = "Dark",
        subtitle = "Pure black",
        previewBg = Color(0xFF000000),
        previewCard = Color(0xFF121212),
        previewAccent = Color(0xFFF97316),
    ),
    MIDNIGHT(
        id = "midnight",
        label = "Midnight",
        subtitle = "Slate blue",
        previewBg = Color(0xFF0E1626),
        previewCard = Color(0xFF172236),
        previewAccent = Color(0xFFFB923C),
    );

    companion object {
        fun fromId(raw: String?): MfcRiderThemeMode =
            entries.firstOrNull { it.id.equals(raw, ignoreCase = true) } ?: LIGHT
    }
}

@Immutable
data class MfcPalette(
    val isDark: Boolean,
    val cream: Color,
    val creamSoft: Color,
    val canvasTop: Color,
    val canvasBottom: Color,
    val card: Color,
    val inputBg: Color,
    val saffron: Color,
    val saffronLight: Color,
    val saffronDeep: Color,
    val saffronTint: Color,
    val espresso: Color,
    val ink: Color,
    val muted: Color,
    val borderWarm: Color,
    val dividerWarm: Color,
    val onlineGreen: Color,
    val onlineGreenBg: Color,
    val danger: Color,
    val dangerBg: Color,
    val dangerBorder: Color,
    val offlineGray: Color,
    val offlineBg: Color,
)

val SaffronLightPalette = MfcPalette(
    isDark = false,
    cream = Color(0xFFFFFFFF),
    creamSoft = Color(0xFFFFF5EC),
    canvasTop = Color(0xFFFFFFFF),
    canvasBottom = Color(0xFFFFFFFF),
    card = Color(0xFFFFFFFF),
    inputBg = Color(0xFFFFFFFF),
    saffron = Color(0xFFEA580C),
    saffronLight = Color(0xFFF97316),
    saffronDeep = Color(0xFFC2410C),
    saffronTint = Color(0xFFFFEFE3),
    espresso = Color(0xFF1C130E),
    ink = Color(0xFF3E3129),
    muted = Color(0xFF6F635A),
    borderWarm = Color(0xFFEAEAEA),
    dividerWarm = Color(0xFFF0F0F0),
    onlineGreen = Color(0xFF15803D),
    onlineGreenBg = Color(0xFFE9F8EF),
    danger = Color(0xFF991B1B),
    dangerBg = Color(0xFFFEECEC),
    dangerBorder = Color(0xFFF5C9CE),
    offlineGray = Color(0xFF57534E),
    offlineBg = Color(0xFFF1F1F1),
)

val NightDarkPalette = MfcPalette(
    isDark = true,
    cream = Color(0xFF000000),
    creamSoft = Color(0xFF1C1714),
    canvasTop = Color(0xFF000000),
    canvasBottom = Color(0xFF000000),
    card = Color(0xFF121212),
    inputBg = Color(0xFF1A1A1A),
    saffron = Color(0xFFF97316),
    saffronLight = Color(0xFFFB923C),
    saffronDeep = Color(0xFFFDBA74),
    saffronTint = Color(0xFF2B1C12),
    espresso = Color(0xFFFFFFFF),
    ink = Color(0xFFE0E0E0),
    muted = Color(0xFF9E9E9E),
    borderWarm = Color(0xFF262626),
    dividerWarm = Color(0xFF202020),
    onlineGreen = Color(0xFF4ADE80),
    onlineGreenBg = Color(0xFF11261A),
    danger = Color(0xFFFCA5A5),
    dangerBg = Color(0xFF2B1214),
    dangerBorder = Color(0xFF522024),
    offlineGray = Color(0xFFA3A3A3),
    offlineBg = Color(0xFF1E1E1E),
)

val MidnightPalette = MfcPalette(
    isDark = true,
    cream = Color(0xFF0E1626),
    creamSoft = Color(0xFF1C2740),
    canvasTop = Color(0xFF13203A),
    canvasBottom = Color(0xFF090F1B),
    card = Color(0xFF172236),
    inputBg = Color(0xFF1E2C45),
    saffron = Color(0xFFFB923C),
    saffronLight = Color(0xFFFDBA74),
    saffronDeep = Color(0xFFFED7AA),
    saffronTint = Color(0xFF29202D),
    espresso = Color(0xFFF1F5F9),
    ink = Color(0xFFCBD5E1),
    muted = Color(0xFF94A3B8),
    borderWarm = Color(0xFF25344F),
    dividerWarm = Color(0xFF202D46),
    onlineGreen = Color(0xFF4ADE80),
    onlineGreenBg = Color(0xFF112922),
    danger = Color(0xFFFCA5A5),
    dangerBg = Color(0xFF331822),
    dangerBorder = Color(0xFF5A2535),
    offlineGray = Color(0xFF94A3B8),
    offlineBg = Color(0xFF1D2940),
)

val LocalMfcPalette = compositionLocalOf { SaffronLightPalette }

object MfcColors {
    val isDark: Boolean @Composable @ReadOnlyComposable get() = LocalMfcPalette.current.isDark
    val Cream: Color @Composable @ReadOnlyComposable get() = LocalMfcPalette.current.cream
    val CreamSoft: Color @Composable @ReadOnlyComposable get() = LocalMfcPalette.current.creamSoft
    val CanvasTop: Color @Composable @ReadOnlyComposable get() = LocalMfcPalette.current.canvasTop
    val CanvasBottom: Color @Composable @ReadOnlyComposable get() = LocalMfcPalette.current.canvasBottom
    val Card: Color @Composable @ReadOnlyComposable get() = LocalMfcPalette.current.card
    val InputBg: Color @Composable @ReadOnlyComposable get() = LocalMfcPalette.current.inputBg
    val Saffron: Color @Composable @ReadOnlyComposable get() = LocalMfcPalette.current.saffron
    val SaffronLight: Color @Composable @ReadOnlyComposable get() = LocalMfcPalette.current.saffronLight
    val SaffronDeep: Color @Composable @ReadOnlyComposable get() = LocalMfcPalette.current.saffronDeep
    val SaffronTint: Color @Composable @ReadOnlyComposable get() = LocalMfcPalette.current.saffronTint
    val Espresso: Color @Composable @ReadOnlyComposable get() = LocalMfcPalette.current.espresso
    val Ink: Color @Composable @ReadOnlyComposable get() = LocalMfcPalette.current.ink
    val Muted: Color @Composable @ReadOnlyComposable get() = LocalMfcPalette.current.muted
    val BorderWarm: Color @Composable @ReadOnlyComposable get() = LocalMfcPalette.current.borderWarm
    val DividerWarm: Color @Composable @ReadOnlyComposable get() = LocalMfcPalette.current.dividerWarm
    val OnlineGreen: Color @Composable @ReadOnlyComposable get() = LocalMfcPalette.current.onlineGreen
    val OnlineGreenBg: Color @Composable @ReadOnlyComposable get() = LocalMfcPalette.current.onlineGreenBg
    val Danger: Color @Composable @ReadOnlyComposable get() = LocalMfcPalette.current.danger
    val DangerBg: Color @Composable @ReadOnlyComposable get() = LocalMfcPalette.current.dangerBg
    val DangerBorder: Color @Composable @ReadOnlyComposable get() = LocalMfcPalette.current.dangerBorder
    val OfflineGray: Color @Composable @ReadOnlyComposable get() = LocalMfcPalette.current.offlineGray
    val OfflineBg: Color @Composable @ReadOnlyComposable get() = LocalMfcPalette.current.offlineBg
}

@Composable
private fun animatePalette(target: MfcPalette): MfcPalette {
    val spec = tween<Color>(durationMillis = 280)
    val cream by animateColorAsState(target.cream, spec, label = "p_cream")
    val creamSoft by animateColorAsState(target.creamSoft, spec, label = "p_creamSoft")
    val canvasTop by animateColorAsState(target.canvasTop, spec, label = "p_canvasTop")
    val canvasBottom by animateColorAsState(target.canvasBottom, spec, label = "p_canvasBottom")
    val card by animateColorAsState(target.card, spec, label = "p_card")
    val inputBg by animateColorAsState(target.inputBg, spec, label = "p_inputBg")
    val saffron by animateColorAsState(target.saffron, spec, label = "p_saffron")
    val saffronLight by animateColorAsState(target.saffronLight, spec, label = "p_saffronLight")
    val saffronDeep by animateColorAsState(target.saffronDeep, spec, label = "p_saffronDeep")
    val saffronTint by animateColorAsState(target.saffronTint, spec, label = "p_saffronTint")
    val espresso by animateColorAsState(target.espresso, spec, label = "p_espresso")
    val ink by animateColorAsState(target.ink, spec, label = "p_ink")
    val muted by animateColorAsState(target.muted, spec, label = "p_muted")
    val borderWarm by animateColorAsState(target.borderWarm, spec, label = "p_borderWarm")
    val dividerWarm by animateColorAsState(target.dividerWarm, spec, label = "p_dividerWarm")
    val onlineGreen by animateColorAsState(target.onlineGreen, spec, label = "p_onlineGreen")
    val onlineGreenBg by animateColorAsState(target.onlineGreenBg, spec, label = "p_onlineGreenBg")
    val danger by animateColorAsState(target.danger, spec, label = "p_danger")
    val dangerBg by animateColorAsState(target.dangerBg, spec, label = "p_dangerBg")
    val dangerBorder by animateColorAsState(target.dangerBorder, spec, label = "p_dangerBorder")
    val offlineGray by animateColorAsState(target.offlineGray, spec, label = "p_offlineGray")
    val offlineBg by animateColorAsState(target.offlineBg, spec, label = "p_offlineBg")

    return MfcPalette(
        isDark = target.isDark,
        cream = cream,
        creamSoft = creamSoft,
        canvasTop = canvasTop,
        canvasBottom = canvasBottom,
        card = card,
        inputBg = inputBg,
        saffron = saffron,
        saffronLight = saffronLight,
        saffronDeep = saffronDeep,
        saffronTint = saffronTint,
        espresso = espresso,
        ink = ink,
        muted = muted,
        borderWarm = borderWarm,
        dividerWarm = dividerWarm,
        onlineGreen = onlineGreen,
        onlineGreenBg = onlineGreenBg,
        danger = danger,
        dangerBg = dangerBg,
        dangerBorder = dangerBorder,
        offlineGray = offlineGray,
        offlineBg = offlineBg,
    )
}

@Composable
fun MfcRiderTheme(
    themeMode: MfcRiderThemeMode = MfcRiderThemeMode.LIGHT,
    content: @Composable () -> Unit,
) {
    val target = when (themeMode) {
        MfcRiderThemeMode.LIGHT -> SaffronLightPalette
        MfcRiderThemeMode.DARK -> NightDarkPalette
        MfcRiderThemeMode.MIDNIGHT -> MidnightPalette
    }
    val palette = animatePalette(target)

    val colorScheme = if (palette.isDark) {
        darkColorScheme(
            primary = palette.saffron,
            onPrimary = Color.White,
            primaryContainer = palette.saffronTint,
            onPrimaryContainer = palette.saffronDeep,
            secondary = palette.espresso,
            onSecondary = palette.cream,
            background = palette.cream,
            onBackground = palette.espresso,
            surface = palette.card,
            onSurface = palette.espresso,
            surfaceVariant = palette.creamSoft,
            onSurfaceVariant = palette.muted,
            outline = palette.borderWarm,
            error = palette.danger,
            errorContainer = palette.dangerBg,
        )
    } else {
        lightColorScheme(
            primary = palette.saffron,
            onPrimary = Color.White,
            primaryContainer = palette.saffronTint,
            onPrimaryContainer = palette.saffronDeep,
            secondary = palette.espresso,
            onSecondary = Color.White,
            background = palette.cream,
            onBackground = palette.espresso,
            surface = palette.card,
            onSurface = palette.espresso,
            surfaceVariant = palette.creamSoft,
            onSurfaceVariant = palette.muted,
            outline = palette.borderWarm,
            error = palette.danger,
            errorContainer = palette.dangerBg,
        )
    }

    val typography = Typography(
        displaySmall = TextStyle(
            fontFamily = FontFamily.Serif,
            fontWeight = FontWeight.Bold,
            fontSize = 32.sp,
            lineHeight = 36.sp,
            color = palette.espresso,
        ),
        headlineMedium = TextStyle(
            fontFamily = FontFamily.Serif,
            fontWeight = FontWeight.Bold,
            fontSize = 24.sp,
            lineHeight = 30.sp,
            color = palette.espresso,
        ),
        titleLarge = TextStyle(
            fontFamily = FontFamily.SansSerif,
            fontWeight = FontWeight.Bold,
            fontSize = 20.sp,
            lineHeight = 26.sp,
            color = palette.espresso,
        ),
        titleMedium = TextStyle(
            fontFamily = FontFamily.SansSerif,
            fontWeight = FontWeight.Bold,
            fontSize = 16.sp,
            lineHeight = 22.sp,
            color = palette.espresso,
        ),
        bodyMedium = TextStyle(
            fontFamily = FontFamily.SansSerif,
            fontWeight = FontWeight.Normal,
            fontSize = 14.sp,
            lineHeight = 20.sp,
            color = palette.ink,
        ),
        bodySmall = TextStyle(
            fontFamily = FontFamily.SansSerif,
            fontWeight = FontWeight.Normal,
            fontSize = 12.sp,
            lineHeight = 16.sp,
            color = palette.muted,
        ),
        labelLarge = TextStyle(
            fontFamily = FontFamily.SansSerif,
            fontWeight = FontWeight.Bold,
            fontSize = 14.sp,
            lineHeight = 18.sp,
        ),
    )

    CompositionLocalProvider(LocalMfcPalette provides palette) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = typography,
            content = content,
        )
    }
}

/**
 * Refined atmospheric background with soft radial accent washes and subtle
 * concentric geometric rings that adapt smoothly across all 3 rider themes.
 */
@Composable
fun MfcAppBackground(
    modifier: Modifier = Modifier,
    heroIntensity: Float = 1f,
    content: @Composable BoxScope.() -> Unit,
) {
    val palette = LocalMfcPalette.current
    Box(
        modifier = modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    colors = listOf(
                        palette.canvasTop,
                        palette.cream,
                        palette.canvasBottom,
                    )
                )
            )
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val w = size.width
            val h = size.height
            val baseBoost = if (palette.isDark) 0.55f else 0.45f
            val topAlpha = (0.10f * heroIntensity * baseBoost).coerceIn(0.02f, 0.14f)
            val cornerAlpha = (0.06f * heroIntensity * baseBoost).coerceIn(0.01f, 0.10f)

            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        palette.saffronLight.copy(alpha = topAlpha),
                        Color.Transparent,
                    ),
                    center = Offset(w * 0.92f, h * 0.04f),
                    radius = w * 0.85f,
                ),
                center = Offset(w * 0.92f, h * 0.04f),
                radius = w * 0.85f,
            )

            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        palette.saffron.copy(alpha = cornerAlpha),
                        Color.Transparent,
                    ),
                    center = Offset(w * 0.05f, h * 0.42f),
                    radius = w * 0.68f,
                ),
                center = Offset(w * 0.05f, h * 0.42f),
                radius = w * 0.68f,
            )

            val ringCenter = Offset(w * 0.96f, h * -0.02f)
            val ringColor = palette.saffron.copy(alpha = (if (palette.isDark) 0.09f else 0.05f) * heroIntensity)
            drawCircle(
                color = ringColor,
                radius = w * 0.44f,
                center = ringCenter,
                style = Stroke(width = 1.5f),
            )
            drawCircle(
                color = ringColor,
                radius = w * 0.62f,
                center = ringCenter,
                style = Stroke(width = 1.5f),
            )
        }
        content()
    }
}
