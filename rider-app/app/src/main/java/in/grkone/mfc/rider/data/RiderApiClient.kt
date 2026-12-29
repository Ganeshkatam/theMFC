package `in`.grkone.mfc.rider.data

import `in`.grkone.mfc.rider.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.IOException
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

class ApiException(val statusCode: Int, message: String) : IOException(message)

data class MeResponse(
    val rider: RiderProfile,
    val activeBranches: List<String>,
)

data class LoginResponse(
    val rider: RiderProfile,
    val token: String?,
)

class RiderApiClient(
    private val sessionStore: SessionStore,
    private val baseUrl: String = BuildConfig.API_BASE_URL.trimEnd('/'),
) {
    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()
    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .writeTimeout(15, TimeUnit.SECONDS)
        .build()

    suspend fun login(email: String, password: String): LoginResponse {
        val payload = JSONObject()
            .put("email", email.trim())
            .put("password", password)
        val obj = request("POST", "/rider/auth/login", payload, includeAuth = false)
        val rider = RiderJson.parseProfile(obj.getJSONObject("rider"))
        val token = obj.optString("token").takeIf { it.isNotBlank() }
        sessionStore.saveToken(token)
        return LoginResponse(rider = rider, token = token)
    }

    suspend fun logout() {
        runCatching { request("POST", "/rider/auth/logout", JSONObject()) }
        sessionStore.saveToken(null)
    }

    suspend fun fetchMe(): MeResponse {
        val obj = request("GET", "/rider/auth/me")
        return MeResponse(
            rider = RiderJson.parseProfile(obj.getJSONObject("rider")),
            activeBranches = RiderJson.parseStringList(obj.optJSONArray("activeBranches")),
        )
    }

    suspend fun setAvailability(available: Boolean): RiderProfile {
        val payload = JSONObject().put("available", available)
        val obj = request("PATCH", "/rider/me/availability", payload)
        return RiderJson.parseProfile(obj.getJSONObject("rider"))
    }

    suspend fun sendHeartbeat(
        appState: String = "foreground",
        latitude: Double? = null,
        longitude: Double? = null,
        heading: Double? = null,
        accuracyM: Double? = null,
    ) {
        val payload = JSONObject().put("appState", appState)
        if (latitude != null && longitude != null && latitude.isFinite() && longitude.isFinite()) {
            payload.put("latitude", latitude).put("longitude", longitude)
            if (heading != null && heading.isFinite() && heading in 0.0..360.0) {
                payload.put("heading", heading)
            }
            if (accuracyM != null && accuracyM.isFinite() && accuracyM in 0.0..5000.0) {
                payload.put("accuracyM", accuracyM)
            }
        }
        request("POST", "/rider/me/heartbeat", payload)
    }

    suspend fun fetchDeliveries(): List<RiderDelivery> {
        val obj = request("GET", "/rider/deliveries?includeHistory=true")
        return RiderJson.parseDeliveries(obj.optJSONArray("deliveries"))
    }

    suspend fun acceptDelivery(deliveryId: String) {
        val encoded = encodeSegment(deliveryId)
        val payload = JSONObject().put("expectedStatus", "ASSIGNED")
        request("POST", "/rider/deliveries/$encoded/accept", payload)
    }

    suspend fun pickupDelivery(deliveryId: String) {
        val encoded = encodeSegment(deliveryId)
        val payload = JSONObject().put("expectedStatus", "ACCEPTED")
        request("POST", "/rider/deliveries/$encoded/pickup", payload)
    }

    suspend fun deliverOrder(deliveryId: String, verificationCode: String) {
        val encoded = encodeSegment(deliveryId)
        val payload = JSONObject()
            .put("expectedStatus", "PICKED_UP")
            .put("verificationCode", verificationCode.trim())
        request("POST", "/rider/deliveries/$encoded/deliver", payload)
    }

    suspend fun collectCodPayment(deliveryId: String, amountInr: Double) {
        val encoded = encodeSegment(deliveryId)
        val payload = JSONObject()
            .put("amountInr", amountInr)
            .put("note", "Collected by rider via MFC Rider app")
        request("POST", "/rider/deliveries/$encoded/payment/collect", payload)
    }

    suspend fun updateDeliveryLocation(
        deliveryId: String,
        latitude: Double,
        longitude: Double,
        heading: Double? = null,
        accuracyM: Double? = null,
    ) {
        val encoded = encodeSegment(deliveryId)
        val payload = JSONObject()
            .put("latitude", latitude)
            .put("longitude", longitude)
        if (heading != null && heading.isFinite() && heading in 0.0..360.0) {
            payload.put("heading", heading)
        }
        if (accuracyM != null && accuracyM.isFinite() && accuracyM in 0.0..5000.0) {
            payload.put("accuracyM", accuracyM)
        }
        request("POST", "/rider/deliveries/$encoded/location", payload)
    }

    suspend fun registerPushToken(token: String) {
        val payload = JSONObject()
            .put("token", token)
            .put("platform", "android")
        request("POST", "/rider/me/push-token", payload)
        sessionStore.savePushToken(token)
    }

    suspend fun unregisterPushToken() {
        val token = sessionStore.getPushToken() ?: return
        val payload = JSONObject().put("token", token)
        request("DELETE", "/rider/me/push-token", payload)
        sessionStore.savePushToken(null)
    }

    suspend fun fetchBranchContacts(): List<BranchContact> {
        val obj = request("GET", "/store", includeAuth = false)
        return RiderJson.parseBranches(obj.optJSONArray("branches"))
    }

    private suspend fun request(
        method: String,
        path: String,
        body: JSONObject? = null,
        includeAuth: Boolean = true,
    ): JSONObject = withContext(Dispatchers.IO) {
        val builder = Request.Builder()
            .url("$baseUrl$path")
            .header("Accept", "application/json")

        if (includeAuth) {
            val token = sessionStore.getToken()
            if (!token.isNullOrBlank()) {
                builder.header("Authorization", "Bearer $token")
            }
        }

        val requestBody = body?.toString()?.toRequestBody(jsonMediaType)
        when (method.uppercase()) {
            "GET" -> builder.get()
            "POST" -> builder.post(requestBody ?: "{}".toRequestBody(jsonMediaType))
            "PATCH" -> builder.patch(requestBody ?: "{}".toRequestBody(jsonMediaType))
            "DELETE" -> builder.delete(requestBody ?: "{}".toRequestBody(jsonMediaType))
            else -> builder.method(method, requestBody)
        }

        client.newCall(builder.build()).execute().use { response ->
            val raw = response.body?.string().orEmpty()
            val json = runCatching {
                if (raw.isBlank()) JSONObject() else JSONObject(raw)
            }.getOrElse { JSONObject() }

            if (!response.isSuccessful) {
                val message = json.optString("error").takeIf { it.isNotBlank() }
                    ?: "Request failed (${response.code})"
                throw ApiException(response.code, message)
            }
            json
        }
    }

    private fun encodeSegment(value: String): String =
        URLEncoder.encode(value, "UTF-8").replace("+", "%20")
}
