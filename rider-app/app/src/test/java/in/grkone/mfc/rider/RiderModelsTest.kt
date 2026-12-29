package `in`.grkone.mfc.rider

import `in`.grkone.mfc.rider.data.DeliveryStatus
import `in`.grkone.mfc.rider.data.RiderJson
import `in`.grkone.mfc.rider.data.displayGender
import `in`.grkone.mfc.rider.data.firstName
import `in`.grkone.mfc.rider.data.initials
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
}
