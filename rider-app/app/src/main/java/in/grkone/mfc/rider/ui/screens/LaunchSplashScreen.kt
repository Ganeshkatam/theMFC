package `in`.grkone.mfc.rider.ui.screens

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.grkone.mfc.rider.ui.components.MfcChefHatIcon
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Rich burnt-terracotta branded launch screen with curved saffron wave,
 * MFC emblem, "Rider App" badge, tagline, and spinner.
 */
@Composable
fun LaunchSplashScreen() {
    val logoScale = remember { Animatable(0.76f) }
    val logoAlpha = remember { Animatable(0f) }
    val taglineAlpha = remember { Animatable(0f) }
    val taglineOffset = remember { Animatable(24f) }

    val infinite = rememberInfiniteTransition(label = "splash_aura")
    val haloScale by infinite.animateFloat(
        initialValue = 0.92f,
        targetValue = 1.22f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1600, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "halo_scale",
    )

    LaunchedEffect(Unit) {
        launch {
            logoAlpha.animateTo(1f, tween(420, easing = FastOutSlowInEasing))
        }
        launch {
            logoScale.animateTo(
                1f,
                spring(
                    dampingRatio = Spring.DampingRatioMediumBouncy,
                    stiffness = Spring.StiffnessLow,
                ),
            )
        }
        delay(200L)
        launch {
            taglineAlpha.animateTo(1f, tween(400, easing = FastOutSlowInEasing))
        }
        launch {
            taglineOffset.animateTo(0f, tween(420, easing = FastOutSlowInEasing))
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    colors = listOf(
                        Color(0xFF4A180B),
                        Color(0xFF7B280D),
                        Color(0xFF4E190B),
                    )
                )
            )
    ) {
        // Warm atmospheric glow behind emblem & bottom curved saffron wave
        Canvas(modifier = Modifier.fillMaxSize()) {
            val w = size.width
            val h = size.height

            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        Color(0xFFEA580C).copy(alpha = 0.34f),
                        Color.Transparent,
                    ),
                    center = Offset(w * 0.5f, h * 0.36f),
                    radius = w * 0.72f,
                ),
                center = Offset(w * 0.5f, h * 0.36f),
                radius = w * 0.72f,
            )

            // Back subtle highlight arc
            val highlightWave = Path().apply {
                moveTo(0f, h * 0.72f)
                quadraticTo(w * 0.38f, h * 0.58f, w, h * 0.68f)
                lineTo(w, h)
                lineTo(0f, h)
                close()
            }
            drawPath(
                path = highlightWave,
                color = Color(0xFFF97316).copy(alpha = 0.28f),
            )

            // Foreground rich saffron wave
            val frontWave = Path().apply {
                moveTo(0f, h * 0.74f)
                quadraticTo(w * 0.36f, h * 0.61f, w, h * 0.71f)
                lineTo(w, h)
                lineTo(0f, h)
                close()
            }
            drawPath(
                path = frontWave,
                brush = Brush.verticalGradient(
                    colors = listOf(
                        Color(0xFFEA580C),
                        Color(0xFFB53B0B),
                        Color(0xFF7A2408),
                    ),
                    startY = h * 0.61f,
                    endY = h,
                ),
            )
        }

        // Centered brand emblem
        Column(
            modifier = Modifier
                .align(Alignment.TopCenter)
                .padding(top = 132.dp)
                .graphicsLayer {
                    alpha = logoAlpha.value
                    scaleX = logoScale.value
                    scaleY = logoScale.value
                },
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Box(contentAlignment = Alignment.Center) {
                Box(
                    modifier = Modifier
                        .size(164.dp)
                        .scale(haloScale)
                        .alpha(0.28f)
                        .clip(CircleShape)
                        .background(
                            Brush.radialGradient(
                                colors = listOf(Color(0xFFFFB07A), Color.Transparent)
                            )
                        )
                )
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    MfcChefHatIcon(
                        tint = Color.White,
                        width = 88.dp,
                        height = 34.dp,
                    )
                    Text(
                        text = "MFC",
                        fontFamily = FontFamily.Serif,
                        fontWeight = FontWeight.Bold,
                        fontSize = 52.sp,
                        color = Color.White,
                        lineHeight = 52.sp,
                    )
                }
            }

            Spacer(Modifier.height(2.dp))
            Text(
                text = "Manikanta Food Court",
                fontFamily = FontFamily.Serif,
                fontWeight = FontWeight.SemiBold,
                fontSize = 18.sp,
                color = Color.White.copy(alpha = 0.94f),
            )

            Spacer(Modifier.height(14.dp))
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(999.dp))
                    .background(Color(0xFFD95314))
                    .border(1.dp, Color.White.copy(alpha = 0.28f), RoundedCornerShape(999.dp))
                    .padding(horizontal = 18.dp, vertical = 6.dp),
            ) {
                Text(
                    text = "Rider App",
                    color = Color.White,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 0.4.sp,
                )
            }
        }

        // Bottom tagline & subtle spinner over the saffron wave
        Column(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
                .padding(bottom = 64.dp)
                .graphicsLayer {
                    alpha = taglineAlpha.value
                    translationY = taglineOffset.value
                },
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(22.dp),
        ) {
            Text(
                text = "Delivering\nMFC Favourites",
                fontFamily = FontFamily.Serif,
                fontWeight = FontWeight.Bold,
                fontSize = 26.sp,
                lineHeight = 32.sp,
                color = Color.White,
                textAlign = TextAlign.Center,
            )
            CircularProgressIndicator(
                modifier = Modifier.size(30.dp),
                color = Color.White.copy(alpha = 0.92f),
                trackColor = Color.White.copy(alpha = 0.22f),
                strokeWidth = 2.6.dp,
            )
        }
    }
}
