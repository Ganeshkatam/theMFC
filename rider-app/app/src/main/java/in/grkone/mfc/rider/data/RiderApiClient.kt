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

class ApiException(
    val statusCode: Int,
    message: String,
    val code: String? = null,
) : IOException(message)

private val ACCOUNT_REVOCATION_CODES = setOf(
    "ACCOUNT_REVOKED",
    "ACCOUNT_DISABLED",
    "RIDER_SUSPENDED",
    "RIDER_REVOKED",
    "MEMBERSHIP_REVOKED",
)

fun isAccountRevocationError(err: Throwable?): Boolean {
    if (err !is ApiException) return false
    if (err.statusCode == 401) return true
    if (err.statusCode == 403 && err.code != null && err.code in ACCOUNT_REVOCATION_CODES) {
        return true
    }
    return false
}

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

    suspend fun updateProfile(name: String): RiderProfile {
        val payload = JSONObject().put("name", name.trim())
        val obj = request("PATCH", "/rider/me", payload)
        return RiderJson.parseProfile(obj.getJSONObject("rider"))
    }

    suspend fun changePassword(currentPassword: String, newPassword: String): String {
        val payload = JSONObject()
            .put("currentPassword", currentPassword)
            .put("newPassword", newPassword)
        val obj = request("POST", "/rider/me/change-password", payload)
        return obj.optString("message").ifBlank { "Password updated successfully." }
    }

    suspend fun uploadAvatar(base64: String, contentType: String = "image/jpeg"): RiderProfile {
        val payload = JSONObject()
            .put("base64", base64)
            .put("contentType", contentType)
        val obj = request("POST", "/rider/me/avatar", payload)
        return RiderJson.parseProfile(obj.getJSONObject("rider"))
    }

    suspend fun deleteAvatar(): RiderProfile {
        val obj = request("DELETE", "/rider/me/avatar")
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

    suspend fun collectDeliveryStop(deliveryId: String, stopId: String) {
        val encodedDelivery = encodeSegment(deliveryId)
        val encodedStop = encodeSegment(stopId)
        request("POST", "/rider/deliveries/$encodedDelivery/stops/$encodedStop/collect", JSONObject())
    }

    suspend fun deliverOrder(deliveryId: String, verificationCode: String) {
        val encoded = encodeSegment(deliveryId)
        val payload = JSONObject()
            .put("expectedStatus", "PICKED_UP")
            .put("verificationCode", verificationCode.trim())
        request("POST", "/rider/deliveries/$encoded/deliver", payload)
    }

    suspend fun collectCodPayment(
        deliveryId: String,
        amountInr: Double,
        idempotencyKey: String,
        note: String = SessionStore.DEFAULT_COD_NOTE,
    ) {
        val encoded = encodeSegment(deliveryId)
        val payload = JSONObject()
            .put("amountInr", amountInr)
            .put("note", note)
        request(
            method = "POST",
            path = "/rider/deliveries/$encoded/payment/collect",
            body = payload,
            extraHeaders = mapOf("Idempotency-Key" to idempotencyKey),
        )
    }

    suspend fun resendDeliveryOtp(deliveryId: String): String {
        val encoded = encodeSegment(deliveryId)
        val obj = request("POST", "/rider/deliveries/$encoded/resend-otp", JSONObject())
        return obj.optString("message").ifBlank { "OTP reminder sent to the customer." }
    }

    suspend fun fetchPaymentSummary(): RiderPaymentSummary {
        val obj = request("GET", "/rider/payments/summary")
        return RiderJson.parsePaymentSummary(obj)
    }

    suspend fun submitCashHandover(branchId: String? = null, note: String? = null): CashHandoverRecord {
        val payload = JSONObject()
        if (!branchId.isNullOrBlank()) payload.put("branchId", branchId)
        if (!note.isNullOrBlank()) payload.put("note", note.trim())
        val obj = request("POST", "/rider/payments/handover", payload)
        return RiderJson.parseHandover(obj.getJSONObject("handover"))
    }

    suspend fun fetchNotifications(category: String = "all"): Pair<List<RiderNotification>, Int> {
        val q = encodeSegment(category)
        val obj = request("GET", "/rider/notifications?category=$q")
        return RiderJson.parseNotifications(obj)
    }

    suspend fun markNotificationRead(notificationId: String) {
        val encoded = encodeSegment(notificationId)
        request("PATCH", "/rider/notifications/$encoded/read", JSONObject())
    }

    suspend fun markAllNotificationsRead() {
        request("POST", "/rider/notifications/read-all", JSONObject())
    }

    suspend fun fetchIssues(): List<RiderIssueReport> {
        val obj = request("GET", "/rider/issues")
        return RiderJson.parseIssues(obj.optJSONArray("issues"))
    }

    suspend fun submitIssue(
        category: String,
        description: String,
        branchId: String? = null,
        orderId: String? = null,
    ): RiderIssueReport {
        val payload = JSONObject()
            .put("category", category)
            .put("description", description.trim())
        if (!branchId.isNullOrBlank()) payload.put("branchId", branchId)
        if (!orderId.isNullOrBlank()) payload.put("orderId", orderId)
        val obj = request("POST", "/rider/issues", payload)
        return RiderJson.parseIssue(obj.getJSONObject("issue"))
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

    suspend fun fetchAppVersion(): RiderAppUpdateInfo {
        val obj = request("GET", "/rider/app-version", includeAuth = false)
        return RiderJson.parseAppUpdateInfo(obj)
    }

    private suspend fun request(
        method: String,
        path: String,
        body: JSONObject? = null,
        includeAuth: Boolean = true,
        extraHeaders: Map<String, String> = emptyMap(),
    ): JSONObject = withContext(Dispatchers.IO) {
        val builder = Request.Builder()
            .url("$baseUrl$path")
            .header("Accept", "application/json")

        for ((headerName, headerValue) in extraHeaders) {
            if (headerValue.isNotBlank()) {
                builder.header(headerName, headerValue)
            }
        }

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
                val code = json.optString("code").takeIf { it.isNotBlank() }
                throw ApiException(response.code, message, code)
            }
            json
        }
    }

    private fun encodeSegment(value: String): String =
        URLEncoder.encode(value, "UTF-8").replace("+", "%20")
}
