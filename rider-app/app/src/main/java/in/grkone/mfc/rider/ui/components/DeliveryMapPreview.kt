package `in`.grkone.mfc.rider.ui.components

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color as AndroidColor
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.drawable.BitmapDrawable
import android.view.MotionEvent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.MyLocation
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import `in`.grkone.mfc.rider.BuildConfig
import `in`.grkone.mfc.rider.ui.theme.MfcColors
import org.osmdroid.config.Configuration
import org.osmdroid.tileprovider.tilesource.TileSourceFactory
import org.osmdroid.util.BoundingBox
import org.osmdroid.util.GeoPoint
import org.osmdroid.views.CustomZoomButtonsController
import org.osmdroid.views.MapView
import org.osmdroid.views.overlay.Marker
import org.osmdroid.views.overlay.Polyline
import java.io.File

private fun isValidLatLng(lat: Double?, lng: Double?): Boolean =
    lat != null &&
        lng != null &&
        lat.isFinite() &&
        lng.isFinite() &&
        lat in -90.0..90.0 &&
        lng in -180.0..180.0

private fun ensureMapConfig(context: Context) {
    val cfg = Configuration.getInstance()
    val cacheRoot = File(context.cacheDir, "mfc_map_cache")
    if (!cacheRoot.exists()) cacheRoot.mkdirs()
    cfg.osmdroidBasePath = cacheRoot
    cfg.osmdroidTileCache = File(cacheRoot, "tiles")
    cfg.userAgentValue = "${BuildConfig.APPLICATION_ID}/${BuildConfig.VERSION_NAME}"
}

private fun createPinDrawable(
    context: Context,
    fillHex: String,
    label: String? = null,
    sizeDp: Int = 28,
): BitmapDrawable {
    val density = context.resources.displayMetrics.density
    val px = (sizeDp * density).toInt().coerceAtLeast(24)
    val bmp = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bmp)
    val cx = px / 2f
    val cy = px / 2f
    val outerR = px / 2f - 2f * density

    // Soft drop shadow
    val shadowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = AndroidColor.argb(65, 36, 19, 9)
        style = Paint.Style.FILL
    }
    canvas.drawCircle(cx, cy + density, outerR, shadowPaint)

    // White border
    val borderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = AndroidColor.WHITE
        style = Paint.Style.FILL
    }
    canvas.drawCircle(cx, cy, outerR, borderPaint)

    // Colored core
    val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = AndroidColor.parseColor(fillHex)
        style = Paint.Style.FILL
    }
    canvas.drawCircle(cx, cy, outerR - 2.5f * density, fillPaint)

    if (!label.isNullOrBlank()) {
        val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = AndroidColor.WHITE
            textSize = 11f * density
            isFakeBoldText = true
            textAlign = Paint.Align.CENTER
        }
        val bounds = Rect()
        textPaint.getTextBounds(label, 0, label.length, bounds)
        canvas.drawText(label, cx, cy + bounds.height() / 2f, textPaint)
    } else {
        val innerDot = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = AndroidColor.WHITE
            style = Paint.Style.FILL
        }
        canvas.drawCircle(cx, cy, 4f * density, innerDot)
    }

    return BitmapDrawable(context.resources, bmp)
}

private fun fitMapToPoints(mapView: MapView, points: List<GeoPoint>, animate: Boolean) {
    if (points.isEmpty()) return
    if (points.size == 1) {
        val target = points.first()
        if (animate) mapView.controller.animateTo(target, 15.5, 350L)
        else {
            mapView.controller.setZoom(15.5)
            mapView.controller.setCenter(target)
        }
        return
    }
    val box = BoundingBox.fromGeoPointsSafe(points)
    val pad = (44 * mapView.resources.displayMetrics.density).toInt()
    mapView.post {
        runCatching {
            mapView.zoomToBoundingBox(box, animate, pad, 16.5, if (animate) 350L else 0L)
        }
    }
}

@SuppressLint("ClickableViewAccessibility")
@Composable
fun DeliveryMapPreview(
    branchLatitude: Double?,
    branchLongitude: Double?,
    branchLabel: String,
    destinationLatitude: Double?,
    destinationLongitude: Double?,
    riderLatitude: Double?,
    riderLongitude: Double?,
    modifier: Modifier = Modifier,
    height: Dp? = 210.dp,
    cornerRadius: Dp = 14.dp,
    onTapPreview: (() -> Unit)? = null,
) {
    val branchPoint = if (isValidLatLng(branchLatitude, branchLongitude)) {
        GeoPoint(branchLatitude!!, branchLongitude!!)
    } else null
    val destPoint = if (isValidLatLng(destinationLatitude, destinationLongitude)) {
        GeoPoint(destinationLatitude!!, destinationLongitude!!)
    } else null
    val riderPoint = if (isValidLatLng(riderLatitude, riderLongitude)) {
        GeoPoint(riderLatitude!!, riderLongitude!!)
    } else null

    val allPoints = listOfNotNull(branchPoint, destPoint, riderPoint)
    if (allPoints.isEmpty()) return

    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val currentPoints by rememberUpdatedState(allPoints)

    val mapView = remember {
        ensureMapConfig(context)
        MapView(context).apply {
            setTileSource(TileSourceFactory.MAPNIK)
            setMultiTouchControls(onTapPreview == null)
            zoomController.setVisibility(CustomZoomButtonsController.Visibility.NEVER)
            minZoomLevel = 4.0
            maxZoomLevel = 19.0
            isTilesScaledToDpi = true
            setOnTouchListener { v, event ->
                if (onTapPreview == null) {
                    when (event.actionMasked) {
                        MotionEvent.ACTION_DOWN, MotionEvent.ACTION_MOVE ->
                            v.parent?.requestDisallowInterceptTouchEvent(true)
                        MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL ->
                            v.parent?.requestDisallowInterceptTouchEvent(false)
                    }
                }
                onTapPreview != null
            }
        }
    }

    val branchPin = remember { createPinDrawable(context, "#78350F", "M", 28) }
    val destPin = remember { createPinDrawable(context, "#15803D", null, 28) }
    val riderPin = remember { createPinDrawable(context, "#EA580C", null, 24) }

    DisposableEffect(lifecycleOwner, mapView) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_RESUME -> mapView.onResume()
                Lifecycle.Event.ON_PAUSE -> mapView.onPause()
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            mapView.onPause()
            mapView.onDetach()
        }
    }

    val sizeModifier = if (height != null) {
        modifier
            .fillMaxWidth()
            .height(height)
    } else {
        modifier.fillMaxSize()
    }

    Box(
        modifier = sizeModifier
            .clip(RoundedCornerShape(cornerRadius))
            .background(Color(0xFFF4EFE8)),
    ) {
        AndroidView(
            factory = {
                fitMapToPoints(mapView, allPoints, animate = false)
                mapView
            },
            update = { view ->
                view.overlays.clear()

                // Straight dashed guide line between rider/branch and drop-off
                val linePoints = when {
                    riderPoint != null && destPoint != null -> listOf(riderPoint, destPoint)
                    branchPoint != null && destPoint != null -> listOf(branchPoint, destPoint)
                    else -> emptyList()
                }
                if (linePoints.size == 2) {
                    val density = view.resources.displayMetrics.density
                    val line = Polyline(view).apply {
                        setPoints(linePoints)
                        outlinePaint.color = AndroidColor.parseColor("#EA580C")
                        outlinePaint.strokeWidth = 3f * density
                        outlinePaint.pathEffect = DashPathEffect(floatArrayOf(12f * density, 10f * density), 0f)
                        outlinePaint.isAntiAlias = true
                    }
                    view.overlays.add(line)
                }

                branchPoint?.let { pt ->
                    view.overlays.add(
                        Marker(view).apply {
                            position = pt
                            title = branchLabel
                            icon = branchPin
                            setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
                        }
                    )
                }

                destPoint?.let { pt ->
                    view.overlays.add(
                        Marker(view).apply {
                            position = pt
                            title = "Drop-off"
                            icon = destPin
                            setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
                        }
                    )
                }

                riderPoint?.let { pt ->
                    view.overlays.add(
                        Marker(view).apply {
                            position = pt
                            title = "You"
                            icon = riderPin
                            setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
                        }
                    )
                }

                view.invalidate()
            },
            modifier = Modifier.fillMaxSize(),
        )

        if (onTapPreview != null) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .clickable(onClick = onTapPreview),
            )
        } else {
            // Subtle recenter button
            Surface(
                onClick = { fitMapToPoints(mapView, currentPoints, animate = true) },
                shape = CircleShape,
                color = MfcColors.Card.copy(alpha = 0.94f),
                border = BorderStroke(1.dp, MfcColors.BorderWarm),
                shadowElevation = 2.dp,
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(12.dp)
                    .size(40.dp)
                    .mfcPressScale(0.9f),
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = Icons.Rounded.MyLocation,
                        contentDescription = "Recenter map",
                        tint = MfcColors.Espresso,
                        modifier = Modifier.size(19.dp),
                    )
                }
            }
        }
    }
}
