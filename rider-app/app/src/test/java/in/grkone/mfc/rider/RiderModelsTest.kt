package `in`.grkone.mfc.rider

import `in`.grkone.mfc.rider.data.ApiException
import `in`.grkone.mfc.rider.data.DeliveryStatus
import `in`.grkone.mfc.rider.data.RiderJson
import `in`.grkone.mfc.rider.data.displayGender
import `in`.grkone.mfc.rider.data.firstName
import `in`.grkone.mfc.rider.data.initials
import `in`.grkone.mfc.rider.data.isAccountRevocationError
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RiderModelsTest {

    @Test
    fun parsesRiderProfileHelpersCorrectly() {
        val profile = RiderJson.parseProfile(
            JSONObject()
                .put("id", "rid_1")
                .put("riderCode", "MFC-THG-26-7K4M")
                .put("name", "Ganesh Katam")
                .put("email", "ganesh@mfc.grkone.in")
                .put("phone", "+919876543210")
                .put("gender", "male")
                .put("available", true)
        )
        assertEquals("Ganesh", profile.firstName())
        assertEquals("GK", profile.initials())
        assertEquals("MFC-THG-26-7K4M", profile.displayId)
        assertEquals("Male", profile.displayGender())
        assertTrue(profile.available)
    }

    @Test
    fun parsesDeliveriesAndCodEligibility() {
        val arr = JSONArray().put(
            JSONObject()
                .put("id", "del_1")
                .put("orderId", "MFC12984")
                .put("branchId", "sangivalasa")
                .put("status", "PICKED_UP")
                .put("paymentMethod", "cod")
                .put("paymentStatus", "unpaid")
                .put("knownSubtotal", 529.0)
                .put("hasUnlistedRates", false)
                .put("deliveryAddress", "Sangivalasa, Visakhapatnam")
                .put("customerName", "Ravi")
                .put(
                    "lines",
                    JSONArray().put(
                        JSONObject()
                            .put("productId", "biryani-1")
                            .put("name", "Chicken Biryani")
                            .put("quantity", 1)
                            .put("unit", "plate")
                            .put("lineSubtotal", 320.0)
                    )
                )
        )
        val list = RiderJson.parseDeliveries(arr)
        assertEquals(1, list.size)
        val d = list[0]
        assertEquals(DeliveryStatus.PICKED_UP, d.status)
        assertEquals("Sangivalasa", d.displayBranch)
        assertEquals("₹529", d.displayAmount)
        assertTrue(d.isActive)
        assertTrue(d.isCodPending)
        assertEquals(1, d.lines.size)
    }

    @Test
    fun excludesUnlistedOrPaidDeliveriesFromCodPending() {
        val arr = JSONArray().put(
            JSONObject()
                .put("id", "del_2")
                .put("orderId", "MFC12985")
                .put("branchId", "thagarapuvalasa")
                .put("status", "DELIVERED")
                .put("paymentMethod", "cod")
                .put("paymentStatus", "paid")
                .put("paymentCollectedAmountInr", 419.0)
                .put("knownSubtotal", 419.0)
        )
        val d = RiderJson.parseDeliveries(arr).first()
        assertFalse(d.isActive)
        assertFalse(d.isCodPending)
        assertEquals("Thagarapuvalasa", d.displayBranch)
        assertEquals("₹419", d.displayAmount)
    }

    @Test
    fun parsesMultiBranchStopsAndPendingHandoversByBranch() {
        val deliveryArr = JSONArray().put(
            JSONObject()
                .put("id", "del_mb")
                .put("orderId", "MFC2001")
                .put("branchId", "thagarapuvalasa")
                .put("status", "ACCEPTED")
                .put(
                    "stops",
                    JSONArray()
                        .put(
                            JSONObject()
                                .put("id", "stop_2")
                                .put("branchId", "sangivalasa")
                                .put("branchName", "Sangivalasa")
                                .put("stopSequence", 2)
                                .put("status", "PENDING")
                        )
                        .put(
                            JSONObject()
                                .put("id", "stop_1")
                                .put("branchId", "thagarapuvalasa")
                                .put("branchName", "Thagarapuvalasa")
                                .put("stopSequence", 1)
                                .put("status", "COLLECTED")
                        )
                )
        )
        val d = RiderJson.parseDeliveries(deliveryArr).first()
        assertTrue(d.isMultiBranch)
        assertEquals(2, d.activeStops.size)
        assertEquals("stop_1", d.activeStops[0].id)
        assertEquals(1, d.collectedStopCount)
        assertFalse(d.allStopsCollected)

        val summary = RiderJson.parsePaymentSummary(
            JSONObject()
                .put("pendingTotalAllBranchesInr", 1200.0)
                .put("pendingOrderCountAllBranches", 2)
                .put(
                    "pendingHandoversByBranch",
                    JSONArray()
                        .put(
                            JSONObject()
                                .put("handoverDate", "2026-12-30")
                                .put("branchId", "thagarapuvalasa")
                                .put("branchName", "Thagarapuvalasa")
                                .put("totalAmountInr", 500.0)
                                .put("orderCount", 1)
                                .put("orderIds", JSONArray().put("ORD1"))
                        )
                        .put(
                            JSONObject()
                                .put("handoverDate", "2026-12-30")
                                .put("branchId", "sangivalasa")
                                .put("branchName", "Sangivalasa")
                                .put("totalAmountInr", 700.0)
                                .put("orderCount", 1)
                                .put("orderIds", JSONArray().put("ORD2"))
                        )
                )
        )
        assertEquals(2, summary.effectivePendingByBranch.size)
        assertEquals(500.0, summary.effectivePendingByBranch[0].totalAmountInr, 0.01)
        assertEquals(700.0, summary.effectivePendingByBranch[1].totalAmountInr, 0.01)
    }

    @Test
    fun distinguishesRevocationErrorsFromOrdinaryForbiddenResponses() {
        assertTrue(isAccountRevocationError(ApiException(401, "Auth required")))
        assertTrue(isAccountRevocationError(ApiException(403, "Suspended", "RIDER_SUSPENDED")))
        assertTrue(isAccountRevocationError(ApiException(403, "Revoked", "ACCOUNT_REVOKED")))
        assertFalse(isAccountRevocationError(ApiException(403, "Not assigned", "DELIVERY_NOT_ASSIGNED_TO_RIDER")))
        assertFalse(isAccountRevocationError(ApiException(403, "Invalid code", "INVALID_VERIFICATION_CODE")))
        assertFalse(isAccountRevocationError(ApiException(409, "Conflict", "COD_PAYMENT_REQUIRED")))
    }
}
