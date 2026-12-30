package `in`.grkone.mfc.rider.data

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONObject
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

data class PendingCodRequest(
    val deliveryId: String,
    val amountInr: Double,
    val idempotencyKey: String,
    val note: String,
)

/**
 * Encrypts the rider bearer session token, push token, and pending COD idempotency
 * records at rest using Android Keystore (AES-256-GCM).
 */
class SessionStore(context: Context) {
    private val prefs = context.getSharedPreferences("mfc_rider_secure_prefs", Context.MODE_PRIVATE)
    private val uiPrefs = context.getSharedPreferences("mfc_rider_ui_prefs", Context.MODE_PRIVATE)

    fun getThemeMode(): String? = uiPrefs.getString(KEY_THEME_MODE, null)

    fun saveThemeMode(mode: String) {
        uiPrefs.edit().putString(KEY_THEME_MODE, mode).apply()
    }

    fun getToken(): String? = decrypt(prefs.getString(KEY_TOKEN, null))

    fun saveToken(token: String?) {
        val editor = prefs.edit()
        if (token.isNullOrBlank()) {
            editor.remove(KEY_TOKEN)
        } else {
            editor.putString(KEY_TOKEN, encrypt(token))
        }
        editor.apply()
    }

    fun getPushToken(): String? = decrypt(prefs.getString(KEY_PUSH_TOKEN, null))

    fun savePushToken(token: String?) {
        val editor = prefs.edit()
        if (token.isNullOrBlank()) {
            editor.remove(KEY_PUSH_TOKEN)
        } else {
            editor.putString(KEY_PUSH_TOKEN, encrypt(token))
        }
        editor.apply()
    }

    fun getPendingCodRequest(deliveryId: String): PendingCodRequest? {
        val raw = decrypt(prefs.getString("$KEY_PENDING_COD_PREFIX$deliveryId", null)) ?: return null
        return runCatching {
            val obj = JSONObject(raw)
            val key = obj.optString("idempotencyKey").takeIf { it.isNotBlank() } ?: return null
            val amount = obj.optDouble("amountInr", Double.NaN).takeIf { it.isFinite() && it > 0.0 } ?: return null
            val note = obj.optString("note").ifBlank { DEFAULT_COD_NOTE }
            PendingCodRequest(
                deliveryId = deliveryId,
                amountInr = amount,
                idempotencyKey = key,
                note = note,
            )
        }.getOrNull()
    }

    fun savePendingCodRequest(request: PendingCodRequest) {
        val payload = JSONObject()
            .put("deliveryId", request.deliveryId)
            .put("amountInr", request.amountInr)
            .put("idempotencyKey", request.idempotencyKey)
            .put("note", request.note)
            .toString()
        prefs.edit().putString("$KEY_PENDING_COD_PREFIX${request.deliveryId}", encrypt(payload)).apply()
    }

    fun clearPendingCodRequest(deliveryId: String) {
        prefs.edit().remove("$KEY_PENDING_COD_PREFIX$deliveryId").apply()
    }

    fun clearAll() {
        prefs.edit().clear().apply()
    }

    private fun getOrCreateKey(): SecretKey {
        val ks = KeyStore.getInstance(KEYSTORE_PROVIDER).apply { load(null) }
        val existing = ks.getKey(KEY_ALIAS, null) as? SecretKey
        if (existing != null) return existing

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER)
        val spec = KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        generator.init(spec)
        return generator.generateKey()
    }

    private fun encrypt(plain: String): String {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
        val iv = cipher.iv
        val ciphertext = cipher.doFinal(plain.toByteArray(Charsets.UTF_8))
        val combined = ByteArray(iv.size + ciphertext.size)
        System.arraycopy(iv, 0, combined, 0, iv.size)
        System.arraycopy(ciphertext, 0, combined, iv.size, ciphertext.size)
        return Base64.encodeToString(combined, Base64.NO_WRAP)
    }

    private fun decrypt(encoded: String?): String? {
        if (encoded.isNullOrBlank()) return null
        return try {
            val combined = Base64.decode(encoded, Base64.NO_WRAP)
            if (combined.size <= IV_SIZE_BYTES) return null
            val iv = combined.copyOfRange(0, IV_SIZE_BYTES)
            val ciphertext = combined.copyOfRange(IV_SIZE_BYTES, combined.size)
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(128, iv))
            String(cipher.doFinal(ciphertext), Charsets.UTF_8)
        } catch (_: Exception) {
            null
        }
    }

    companion object {
        private const val KEYSTORE_PROVIDER = "AndroidKeyStore"
        private const val KEY_ALIAS = "mfc_rider_session_key_v1"
        private const val TRANSFORMATION = "AES/GCM/NoPadding"
        private const val IV_SIZE_BYTES = 12
        private const val KEY_TOKEN = "token_enc"
        private const val KEY_PUSH_TOKEN = "push_token_enc"
        private const val KEY_PENDING_COD_PREFIX = "pending_cod_enc_"
        private const val KEY_THEME_MODE = "theme_mode"
        const val DEFAULT_COD_NOTE = "Collected by rider via MFC Rider app"
    }
}
