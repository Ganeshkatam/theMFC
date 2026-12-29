package `in`.grkone.mfc.rider.location

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Bundle
import android.os.Looper
import androidx.core.content.ContextCompat

data class RiderLocationFix(
    val latitude: Double,
    val longitude: Double,
    val heading: Double?,
    val accuracyM: Double?,
    val timestampMs: Long,
)

/**
 * Lightweight, zero-dependency foreground GPS tracker backed by Android's
 * system [LocationManager]. Uses GPS with Network fallback, throttles pings,
 * and stops automatically when there are no active deliveries or app pauses.
 */
class RiderLocationTracker(
    private val context: Context,
    private val onFix: (RiderLocationFix) -> Unit,
) {
    private val locationManager =
        context.getSystemService(Context.LOCATION_SERVICE) as LocationManager

    private var started = false
    private var lastEmitMs = 0L

    private val listener = object : LocationListener {
        override fun onLocationChanged(location: Location) {
            emitIfValid(location, force = false)
        }

        @Deprecated("Deprecated in Java")
        override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
        override fun onProviderEnabled(provider: String) {}
        override fun onProviderDisabled(provider: String) {}
    }

    fun hasLocationPermission(): Boolean {
        val fine = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val coarse = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        return fine || coarse
    }

    fun isRunning(): Boolean = started

    @SuppressLint("MissingPermission")
    fun start(): Boolean {
        if (!hasLocationPermission()) {
            stop()
            return false
        }
        if (started) return true

        val providers = buildList {
            if (runCatching { locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER) }.getOrDefault(false)) {
                add(LocationManager.GPS_PROVIDER)
            }
            if (runCatching { locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER) }.getOrDefault(false)) {
                add(LocationManager.NETWORK_PROVIDER)
            }
        }
        if (providers.isEmpty()) {
            return false
        }

        var subscribed = false
        for (provider in providers) {
            val ok = runCatching {
                locationManager.requestLocationUpdates(
                    provider,
                    MIN_UPDATE_INTERVAL_MS,
                    MIN_UPDATE_DISTANCE_METERS,
                    listener,
                    Looper.getMainLooper()
                )
            }.isSuccess
            if (ok) subscribed = true
        }
        if (!subscribed) return false
        started = true

        // Seed with the freshest recent last-known fix so the customer sees a pin immediately
        val bestLast = providers
            .mapNotNull { provider ->
                runCatching { locationManager.getLastKnownLocation(provider) }.getOrNull()
            }
            .filter { System.currentTimeMillis() - it.time <= MAX_LAST_KNOWN_AGE_MS }
            .maxByOrNull { it.time }

        if (bestLast != null) {
            emitIfValid(bestLast, force = true)
        }
        return true
    }

    fun stop() {
        if (!started) return
        started = false
        runCatching { locationManager.removeUpdates(listener) }
    }

    private fun emitIfValid(location: Location, force: Boolean) {
        val now = System.currentTimeMillis()
        if (!force && now - lastEmitMs < MIN_EMIT_INTERVAL_MS) return

        val lat = location.latitude
        val lng = location.longitude
        if (!lat.isFinite() || !lng.isFinite() || lat !in -90.0..90.0 || lng !in -180.0..180.0) {
            return
        }

        val accuracy = if (location.hasAccuracy() && location.accuracy.isFinite() && location.accuracy >= 0f) {
            location.accuracy.toDouble()
        } else {
            null
        }
        if (accuracy != null && accuracy > 5000.0) return

        val heading = if (location.hasBearing() && location.bearing.isFinite()) {
            val norm = ((location.bearing.toDouble() % 360.0) + 360.0) % 360.0
            norm
        } else {
            null
        }

        lastEmitMs = now
        onFix(
            RiderLocationFix(
                latitude = lat,
                longitude = lng,
                heading = heading,
                accuracyM = accuracy,
                timestampMs = now,
            )
        )
    }

    companion object {
        private const val MIN_UPDATE_INTERVAL_MS = 8_000L
        private const val MIN_EMIT_INTERVAL_MS = 7_000L
        private const val MIN_UPDATE_DISTANCE_METERS = 10f
        private const val MAX_LAST_KNOWN_AGE_MS = 60_000L
    }
}
