package `in`.grkone.mfc.rider.ui.components

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.LruCache
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.TextUnit
import `in`.grkone.mfc.rider.ui.theme.MfcColors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URL

private object RiderAvatarMemoryCache {
    private val cache = LruCache<String, Bitmap>(8)

    fun get(url: String): Bitmap? = cache.get(url)
    fun put(url: String, bitmap: Bitmap) {
        cache.put(url, bitmap)
    }
}

private suspend fun fetchAvatarBitmap(url: String): Bitmap? = withContext(Dispatchers.IO) {
    if (!url.startsWith("https://", ignoreCase = true)) return@withContext null
    RiderAvatarMemoryCache.get(url)?.let { return@withContext it }
    runCatching {
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 8_000
            readTimeout = 10_000
            instanceFollowRedirects = true
        }
        try {
            conn.inputStream.use { stream ->
                val bmp = BitmapFactory.decodeStream(stream)
                if (bmp != null) {
                    RiderAvatarMemoryCache.put(url, bmp)
                }
                bmp
            }
        } finally {
            conn.disconnect()
        }
    }.getOrNull()
}

@Composable
fun RiderAvatarImage(
    avatarUrl: String?,
    initials: String,
    initialsSize: TextUnit,
    modifier: Modifier = Modifier,
) {
    var bitmap by remember(avatarUrl) {
        mutableStateOf(avatarUrl?.let { RiderAvatarMemoryCache.get(it) })
    }

    LaunchedEffect(avatarUrl) {
        if (avatarUrl.isNullOrBlank()) {
            bitmap = null
        } else if (bitmap == null) {
            bitmap = fetchAvatarBitmap(avatarUrl)
        }
    }

    Box(
        modifier = modifier
            .clip(CircleShape)
            .background(MfcColors.SaffronTint),
        contentAlignment = Alignment.Center,
    ) {
        val loaded = bitmap
        if (loaded != null) {
            Image(
                bitmap = loaded.asImageBitmap(),
                contentDescription = "Rider profile photo",
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )
        } else {
            Text(
                text = initials,
                fontSize = initialsSize,
                fontWeight = FontWeight.Bold,
                color = MfcColors.SaffronDeep,
            )
        }
    }
}
