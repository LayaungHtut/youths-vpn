package com.youths.vpn.vpn

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import com.wireguard.crypto.Key
import com.wireguard.crypto.KeyPair
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Securely stores the per-server WireGuard private keys.
 *
 * Each WireGuard private key is generated on-device, encrypted with an AES-GCM
 * key that lives in the Android Keystore (hardware-backed where available) and
 * the ciphertext is persisted in private SharedPreferences. The private key
 * never crosses the JavaScript bridge and is never logged.
 */
class WireGuardKeyStore(context: Context) {
    private val prefs = context.getSharedPreferences("wg-keys", Context.MODE_PRIVATE)
    private val keystoreAlias = "youths-vpn-wg-aes"

    private val secretKey: SecretKey by lazy { getOrCreateSecretKey() }

    /** Returns the existing key pair for [serverId], or generates and stores a new one. */
    fun getOrCreateKeyPair(serverId: String): KeyPair {
        loadKeyPair(serverId)?.let { return it }
        val pair = KeyPair()
        storePrivateKey(serverId, pair.privateKey.toBase64())
        return pair
    }

    /** Public key for [serverId] if a key pair already exists, otherwise null. */
    fun getPublicKey(serverId: String): String? = loadKeyPair(serverId)?.publicKey?.toBase64()

    private fun loadKeyPair(serverId: String): KeyPair? {
        val cipherText = prefs.getString("priv_$serverId", null) ?: return null
        return runCatching {
            KeyPair(Key.fromBase64(decrypt(cipherText)))
        }.getOrNull()
    }

    private fun storePrivateKey(serverId: String, privateKeyBase64: String) {
        prefs.edit().putString("priv_$serverId", encrypt(privateKeyBase64)).apply()
    }

    private fun getOrCreateSecretKey(): SecretKey {
        val ks = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        (ks.getKey(keystoreAlias, null) as? SecretKey)?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        generator.init(
            KeyGenParameterSpec.Builder(
                keystoreAlias,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .build()
        )
        return generator.generateKey()
    }

    private fun encrypt(plain: String): String {
        val cipher = Cipher.getInstance(AES_GCM)
        cipher.init(Cipher.ENCRYPT_MODE, secretKey)
        val iv = cipher.iv
        val encrypted = cipher.doFinal(plain.toByteArray(Charsets.UTF_8))
        return Base64.encodeToString(iv + encrypted, Base64.NO_WRAP)
    }

    private fun decrypt(payload: String): String {
        val bytes = Base64.decode(payload, Base64.NO_WRAP)
        val iv = bytes.copyOfRange(0, 12)
        val encrypted = bytes.copyOfRange(12, bytes.size)
        val cipher = Cipher.getInstance(AES_GCM)
        cipher.init(Cipher.DECRYPT_MODE, secretKey, GCMParameterSpec(128, iv))
        return String(cipher.doFinal(encrypted), Charsets.UTF_8)
    }

    private companion object {
        const val ANDROID_KEYSTORE = "AndroidKeyStore"
        const val AES_GCM = "AES/GCM/NoPadding"
    }
}