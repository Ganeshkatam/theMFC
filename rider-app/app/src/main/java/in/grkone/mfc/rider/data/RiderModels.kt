package `in`.grkone.mfc.rider.data

import org.json.JSONArray
import org.json.JSONObject

data class RiderProfile(
    val id: String,
    val riderCode: String? = null,
    val name: String,
    val email: String,
    val phone: String,
    val gender: String? = null,
    val avatarUrl: String? = null,
    val status: String,
    val available: Boolean,
) {
    val displayId: String
        get() = riderCode?.takeIf { it.isNotBlank() } ?: id
}

data class DeliveryLine(
    val productId: String,
    val name: String,
    val quantity: Int,
    val unit: String,
    val lineSubtotal: Double?,
)

data class DeliveryStop(
    val id: String,
    val branchId: String,
    val branchName: String?,
    val branchPhone: String?,
    val branchAddress: String?,
    val stopSequence: Int,
    val status: String,
    val collectedAt: String? = null,
    val items: List<DeliveryLine> = emptyList(),
) {
    val isCollected: Boolean
        get() = status.equals("COLLECTED", ignoreCase = true)

    val displayBranchName: String
        get() = branchName?.takeIf { it.isNotBlank() } ?: when (branchId.lowercase()) {
            "thagarapuvalasa" -> "Thagarapuvalasa"
            "sangivalasa" -> "Sangivalasa"
            else -> branchId.replaceFirstChar { it.uppercase() }
        }
}

data class BranchContact(
    val id: String,
    val shortName: String,
    val phone: String,
    val whatsappPhone: String,
    val latitude: Double? = null,
    val longitude: Double? = null,
)

data class PendingCashHandover(
    val handoverDate: String,
    val branchId: String?,
    val branchName: String?,
    val totalAmountInr: Double,
    val orderCount: Int,
    val orderIds: List<String>,
)

data class DailyCodCollection(
    val date: String,
    val orderCount: Int,
    val totalAmountInr: Double,
    val handedOverCount: Int,
    val allHandedOver: Boolean,
)

data class CashHandoverRecord(
    val id: String,
    val branchId: String,
    val branchName: String,
    val handoverDate: String,
    val totalAmountInr: Double,
    val orderCount: Int,
    val status: String,
    val note: String? = null,
    val confirmedAt: String? = null,
    val createdAt: String? = null,
)

data class RiderPaymentSummary(
    val pendingHandover: PendingCashHandover = PendingCashHandover("", null, null, 0.0, 0, emptyList()),
    val pendingHandoversByBranch: List<PendingCashHandover> = emptyList(),
    val pendingTotalAllBranchesInr: Double = 0.0,
    val pendingOrderCountAllBranches: Int = 0,
    val dailyCollections: List<DailyCodCollection> = emptyList(),
    val handovers: List<CashHandoverRecord> = emptyList(),
) {
    val effectivePendingByBranch: List<PendingCashHandover>
        get() = when {
            pendingHandoversByBranch.isNotEmpty() -> pendingHandoversByBranch.filter { it.orderCount > 0 && it.totalAmountInr > 0.0 }
            pendingHandover.orderCount > 0 && pendingHandover.totalAmountInr > 0.0 -> listOf(pendingHandover)
            else -> emptyList()
        }
}

data class RiderNotification(
    val id: String,
    val category: String,
    val title: String,
    val body: String,
    val orderId: String? = null,
    val readAt: String? = null,
    val createdAt: String? = null,
) {
    val isUnread: Boolean get() = readAt.isNullOrBlank()
}

data class RiderIssueReport(
    val id: String,
    val branchId: String? = null,
    val orderId: String? = null,
    val category: String,
    val description: String,
    val status: String,
    val createdAt: String? = null,
)

data class RiderAppUpdateInfo(
    val latestVersionCode: Int,
    val latestVersionName: String,
    val minSupportedVersionCode: Int,
    val downloadUrl: String?,
    val releaseNotes: String,
) {
    fun isUpdateAvailable(currentVersionCode: Int, currentVersionName: String = "1.0.0"): Boolean =
        latestVersionCode > currentVersionCode || compareSemver(latestVersionName, currentVersionName) > 0

    fun isForceUpdate(currentVersionCode: Int): Boolean =
        minSupportedVersionCode > currentVersionCode

    private fun compareSemver(a: String, b: String): Int {
        val pa = a.removePrefix("v").trim().split(".").map { it.toIntOrNull() ?: 0 }
        val pb = b.removePrefix("v").trim().split(".").map { it.toIntOrNull() ?: 0 }
        val maxLen = maxOf(pa.size, pb.size, 3)
        for (i in 0 until maxLen) {
            val va = pa.getOrElse(i) { 0 }
            val vb = pb.getOrElse(i) { 0 }
            if (va != vb) return va.compareTo(vb)
        }
        return 0
    }
}

enum class DeliveryStatus(val wireValue: String, val label: String) {
    UNASSIGNED("UNASSIGNED", "Unassigned"),
    ASSIGNED("ASSIGNED", "Assigned"),
    ACCEPTED("ACCEPTED", "Accepted"),
    PICKED_UP("PICKED_UP", "Picked Up"),
    DELIVERED("DELIVERED", "Delivered"),
    CANCELLED("CANCELLED", "Cancelled");

    companion object {
        fun fromWire(value: String?): DeliveryStatus =
            entries.firstOrNull { it.wireValue.equals(value, ignoreCase = true) } ?: ASSIGNED
    }
}

data class RiderDelivery(
    val id: String,
    val orderId: String,
    val branchId: String,
    val status: DeliveryStatus,
    val isVerified: Boolean,
    val deliveryAddress: String?,
    val deliveryLatitude: Double? = null,
    val deliveryLongitude: Double? = null,
    val customerName: String?,
    val customerPhone: String?,
    val paymentMethod: String,
    val paymentStatus: String,
    val paymentCollectedAmountInr: Double?,
    val knownSubtotal: Double?,
    val payableTotalInr: Double? = null,
    val hasUnlistedRates: Boolean,
    val instructions: String?,
    val lines: List<DeliveryLine>,
    val stops: List<DeliveryStop> = emptyList(),
    val acceptedAt: String?,
    val pickedUpAt: String?,
    val deliveredAt: String?,
    val createdAt: String?,
) {
    val activeStops: List<DeliveryStop>
        get() = stops
            .filter { !it.status.equals("CANCELLED", ignoreCase = true) }
            .sortedBy { it.stopSequence }

    val isMultiBranch: Boolean
        get() = activeStops.size > 1

    val collectedStopCount: Int
        get() = activeStops.count { it.isCollected }

    val allStopsCollected: Boolean
        get() = activeStops.isEmpty() || activeStops.all { it.isCollected }

    val isActive: Boolean
        get() = status != DeliveryStatus.DELIVERED && status != DeliveryStatus.CANCELLED

    val needsLiveLocation: Boolean
        get() = status == DeliveryStatus.ACCEPTED || status == DeliveryStatus.PICKED_UP

    val navigationTarget: String?
        get() = if (
            deliveryLatitude != null &&
            deliveryLongitude != null &&
            deliveryLatitude in -90.0..90.0 &&
            deliveryLongitude in -180.0..180.0
        ) {
            "$deliveryLatitude,$deliveryLongitude"
        } else {
            deliveryAddress?.takeIf { it.isNotBlank() }
        }

    val displayBranch: String
        get() = when (branchId.lowercase()) {
            "thagarapuvalasa" -> "Thagarapuvalasa"
            "sangivalasa" -> "Sangivalasa"
            else -> branchId.replaceFirstChar { it.uppercase() }
        }

    val collectibleAmountInr: Double?
        get() = when {
            payableTotalInr != null && payableTotalInr > 0.0 -> payableTotalInr
            knownSubtotal != null && knownSubtotal > 0.0 -> knownSubtotal
            else -> null
        }

    val isCodPending: Boolean
        get() = paymentMethod != "pay_at_counter" &&
            paymentStatus != "paid" &&
            !hasUnlistedRates &&
            collectibleAmountInr != null

    val displayAmount: String
        get() = when {
            paymentCollectedAmountInr != null && paymentCollectedAmountInr > 0 ->
                formatInr(paymentCollectedAmountInr)
            payableTotalInr != null && payableTotalInr > 0 ->
                formatInr(payableTotalInr) + if (hasUnlistedRates) "+" else ""
            knownSubtotal != null && knownSubtotal > 0 ->
                formatInr(knownSubtotal) + if (hasUnlistedRates) "+" else ""
            else -> "In-store"
        }
}

fun formatInr(amount: Double): String {
    val rounded = amount.toLong()
    return if (amount == rounded.toDouble()) "₹$rounded" else "₹${"%.2f".format(amount)}"
}

fun RiderProfile.displayGender(): String? = when (gender?.trim()?.lowercase()) {
    "male" -> "Male"
    "female" -> "Female"
    "other" -> "Other"
    "prefer_not_to_say" -> "Prefer not to say"
    else -> null
}

fun RiderProfile.firstName(): String =
    name.trim().split(Regex("\\s+")).firstOrNull()?.takeIf { it.isNotBlank() } ?: "Rider"

fun RiderProfile.initials(): String {
    val parts = name.trim().split(Regex("\\s+")).filter { it.isNotBlank() }
    return when {
        parts.isEmpty() -> "M"
        parts.size == 1 -> parts[0].take(1).uppercase()
        else -> (parts.first().take(1) + parts.last().take(1)).uppercase()
    }
}

internal object RiderJson {
    fun parseProfile(obj: JSONObject): RiderProfile = RiderProfile(
        id = obj.optString("id"),
        riderCode = obj.optNullableString("riderCode"),
        name = obj.optString("name", "Rider"),
        email = obj.optString("email"),
        phone = obj.optString("phone"),
        gender = obj.optNullableString("gender"),
        avatarUrl = obj.optNullableString("avatarUrl"),
        status = obj.optString("status", "active"),
        available = obj.optBoolean("available", false),
    )

    fun parseStringList(arr: JSONArray?): List<String> {
        if (arr == null) return emptyList()
        return buildList(arr.length()) {
            for (i in 0 until arr.length()) {
                val v = arr.optString(i).trim()
                if (v.isNotEmpty()) add(v)
            }
        }
    }

    fun parseDeliveries(arr: JSONArray?): List<RiderDelivery> {
        if (arr == null) return emptyList()
        return buildList(arr.length()) {
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                add(parseDelivery(obj))
            }
        }
    }

    private fun parseDelivery(obj: JSONObject): RiderDelivery {
        val linesArr = obj.optJSONArray("lines")
        val lines = buildList {
            if (linesArr != null) {
                for (i in 0 until linesArr.length()) {
                    val l = linesArr.optJSONObject(i) ?: continue
                    add(
                        DeliveryLine(
                            productId = l.optString("productId"),
                            name = l.optString("name", "Item"),
                            quantity = l.optInt("quantity", 1),
                            unit = l.optString("unit"),
                            lineSubtotal = l.optNullableDouble("lineSubtotal"),
                        )
                    )
                }
            }
        }
        val stopsArr = obj.optJSONArray("stops")
        val stops = buildList {
            if (stopsArr != null) {
                for (i in 0 until stopsArr.length()) {
                    val s = stopsArr.optJSONObject(i) ?: continue
                    val stopItemsArr = s.optJSONArray("items")
                    val stopItems = buildList {
                        if (stopItemsArr != null) {
                            for (j in 0 until stopItemsArr.length()) {
                                val itObj = stopItemsArr.optJSONObject(j) ?: continue
                                add(
                                    DeliveryLine(
                                        productId = itObj.optString("productId"),
                                        name = itObj.optString("name", "Item"),
                                        quantity = itObj.optInt("quantity", 1),
                                        unit = itObj.optString("unit"),
                                        lineSubtotal = itObj.optNullableDouble("lineSubtotal"),
                                    )
                                )
                            }
                        }
                    }
                    add(
                        DeliveryStop(
                            id = s.optString("id"),
                            branchId = s.optString("branchId"),
                            branchName = s.optNullableString("branchName"),
                            branchPhone = s.optNullableString("branchPhone"),
                            branchAddress = s.optNullableString("branchAddress"),
                            stopSequence = s.optInt("stopSequence", i + 1),
                            status = s.optString("status", "PENDING"),
                            collectedAt = s.optNullableString("collectedAt"),
                            items = stopItems,
                        )
                    )
                }
            }
        }
        return RiderDelivery(
            id = obj.optString("id"),
            orderId = obj.optString("orderId", obj.optString("id")),
            branchId = obj.optString("branchId"),
            status = DeliveryStatus.fromWire(obj.optString("status")),
            isVerified = obj.optBoolean("isVerified", false),
            deliveryAddress = obj.optNullableString("deliveryAddress"),
            deliveryLatitude = obj.optNullableDouble("deliveryLatitude"),
            deliveryLongitude = obj.optNullableDouble("deliveryLongitude"),
            customerName = obj.optNullableString("customerName"),
            customerPhone = obj.optNullableString("customerPhone"),
            paymentMethod = obj.optString("paymentMethod", "cod"),
            paymentStatus = obj.optString("paymentStatus", "unpaid"),
            paymentCollectedAmountInr = obj.optNullableDouble("paymentCollectedAmountInr"),
            knownSubtotal = obj.optNullableDouble("knownSubtotal"),
            payableTotalInr = obj.optNullableDouble("payableTotalInr"),
            hasUnlistedRates = obj.optBoolean("hasUnlistedRates", false),
            instructions = obj.optNullableString("instructions"),
            lines = lines,
            stops = stops,
            acceptedAt = obj.optNullableString("acceptedAt"),
            pickedUpAt = obj.optNullableString("pickedUpAt"),
            deliveredAt = obj.optNullableString("deliveredAt"),
            createdAt = obj.optNullableString("createdAt"),
        )
    }

    fun parseBranches(arr: JSONArray?): List<BranchContact> {
        if (arr == null) return emptyList()
        return buildList(arr.length()) {
            for (i in 0 until arr.length()) {
                val b = arr.optJSONObject(i) ?: continue
                add(
                    BranchContact(
                        id = b.optString("id"),
                        shortName = b.optString("shortName", b.optString("name")),
                        phone = b.optString("primaryPhone"),
                        whatsappPhone = b.optString("whatsappPhone", b.optString("primaryPhone")),
                        latitude = b.optNullableDouble("latitude"),
                        longitude = b.optNullableDouble("longitude"),
                    )
                )
            }
        }
    }

    fun parsePaymentSummary(obj: JSONObject): RiderPaymentSummary {
        val pendingObj = obj.optJSONObject("pendingHandover")
        val pending = if (pendingObj != null) {
            parsePendingHandover(pendingObj)
        } else {
            PendingCashHandover("", null, null, 0.0, 0, emptyList())
        }
        val byBranchArr = obj.optJSONArray("pendingHandoversByBranch")
        val byBranch = buildList {
            if (byBranchArr != null) {
                for (i in 0 until byBranchArr.length()) {
                    val bObj = byBranchArr.optJSONObject(i) ?: continue
                    add(parsePendingHandover(bObj))
                }
            }
        }
        val allBranchesTotal = if (obj.has("pendingTotalAllBranchesInr") && !obj.isNull("pendingTotalAllBranchesInr")) {
            obj.optDouble("pendingTotalAllBranchesInr", pending.totalAmountInr)
        } else {
            byBranch.sumOf { it.totalAmountInr }.takeIf { byBranch.isNotEmpty() } ?: pending.totalAmountInr
        }
        val allBranchesCount = if (obj.has("pendingOrderCountAllBranches") && !obj.isNull("pendingOrderCountAllBranches")) {
            obj.optInt("pendingOrderCountAllBranches", pending.orderCount)
        } else {
            byBranch.sumOf { it.orderCount }.takeIf { byBranch.isNotEmpty() } ?: pending.orderCount
        }

        val dailyArr = obj.optJSONArray("dailyCollections")
        val daily = buildList {
            if (dailyArr != null) {
                for (i in 0 until dailyArr.length()) {
                    val d = dailyArr.optJSONObject(i) ?: continue
                    add(
                        DailyCodCollection(
                            date = d.optString("date"),
                            orderCount = d.optInt("orderCount", 0),
                            totalAmountInr = d.optDouble("totalAmountInr", 0.0),
                            handedOverCount = d.optInt("handedOverCount", 0),
                            allHandedOver = d.optBoolean("allHandedOver", false),
                        )
                    )
                }
            }
        }

        val handoversArr = obj.optJSONArray("handovers")
        val handovers = buildList {
            if (handoversArr != null) {
                for (i in 0 until handoversArr.length()) {
                    val h = handoversArr.optJSONObject(i) ?: continue
                    add(parseHandover(h))
                }
            }
        }

        return RiderPaymentSummary(
            pendingHandover = pending,
            pendingHandoversByBranch = byBranch,
            pendingTotalAllBranchesInr = allBranchesTotal,
            pendingOrderCountAllBranches = allBranchesCount,
            dailyCollections = daily,
            handovers = handovers,
        )
    }

    private fun parsePendingHandover(obj: JSONObject): PendingCashHandover = PendingCashHandover(
        handoverDate = obj.optString("handoverDate"),
        branchId = obj.optNullableString("branchId"),
        branchName = obj.optNullableString("branchName"),
        totalAmountInr = obj.optDouble("totalAmountInr", 0.0),
        orderCount = obj.optInt("orderCount", 0),
        orderIds = parseStringList(obj.optJSONArray("orderIds")),
    )

    fun parseHandover(h: JSONObject): CashHandoverRecord = CashHandoverRecord(
        id = h.optString("id"),
        branchId = h.optString("branchId"),
        branchName = h.optString("branchName", h.optString("branchId")),
        handoverDate = h.optString("handoverDate"),
        totalAmountInr = h.optDouble("totalAmountInr", 0.0),
        orderCount = h.optInt("orderCount", 0),
        status = h.optString("status", "submitted"),
        note = h.optNullableString("note"),
        confirmedAt = h.optNullableString("confirmedAt"),
        createdAt = h.optNullableString("createdAt"),
    )

    fun parseNotifications(obj: JSONObject): Pair<List<RiderNotification>, Int> {
        val arr = obj.optJSONArray("notifications")
        val list = buildList {
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    val n = arr.optJSONObject(i) ?: continue
                    add(
                        RiderNotification(
                            id = n.optString("id"),
                            category = n.optString("category", "orders"),
                            title = n.optString("title"),
                            body = n.optString("body"),
                            orderId = n.optNullableString("orderId"),
                            readAt = n.optNullableString("readAt"),
                            createdAt = n.optNullableString("createdAt"),
                        )
                    )
                }
            }
        }
        return list to obj.optInt("unreadCount", 0)
    }

    fun parseIssues(arr: JSONArray?): List<RiderIssueReport> {
        if (arr == null) return emptyList()
        return buildList(arr.length()) {
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                add(parseIssue(obj))
            }
        }
    }

    fun parseIssue(obj: JSONObject): RiderIssueReport = RiderIssueReport(
        id = obj.optString("id"),
        branchId = obj.optNullableString("branchId"),
        orderId = obj.optNullableString("orderId"),
        category = obj.optString("category", "other"),
        description = obj.optString("description"),
        status = obj.optString("status", "open"),
        createdAt = obj.optNullableString("createdAt"),
    )

    fun parseAppUpdateInfo(obj: JSONObject): RiderAppUpdateInfo = RiderAppUpdateInfo(
        latestVersionCode = obj.optInt("latestVersionCode", 1),
        latestVersionName = obj.optString("latestVersionName", "1.0.0"),
        minSupportedVersionCode = obj.optInt("minSupportedVersionCode", 1),
        downloadUrl = obj.optNullableString("downloadUrl"),
        releaseNotes = obj.optString(
            "releaseNotes",
            "Performance improvements and bug fixes."
        ),
    )

    private fun JSONObject.optNullableString(key: String): String? {
        if (!has(key) || isNull(key)) return null
        return optString(key).trim().takeIf { it.isNotEmpty() }
    }

    private fun JSONObject.optNullableDouble(key: String): Double? {
        if (!has(key) || isNull(key)) return null
        val v = optDouble(key, Double.NaN)
        return if (v.isFinite()) v else null
    }
}
