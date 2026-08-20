package com.youths.vpn.vpn

import org.json.JSONObject

/**
 * Public, non-secret server profile delivered from the SvelteKit layer.
 * WireGuard private keys never travel through here — they are generated and
 * stored natively (see [WireGuardKeyStore]).
 */
data class ServerProfile(
    val id: String,
    val name: String,
    val address: String,
    val port: Int,
    val publicKey: String,
    val clientAddress: String,
    val allowedIps: List<String>,
    val dns: List<String>,
    val mtu: Int,
    val keepalive: Int,
    val preSharedKey: String?
) {
    companion object {
        fun fromJson(json: JSONObject): ServerProfile {
            return ServerProfile(
                id = json.optString("id", "").ifEmpty { "default" },
                name = json.optString("name", "Server"),
                address = json.optString("address", "").trim(),
                port = json.optInt("port", 51820),
                publicKey = json.optString("publicKey", "").trim(),
                clientAddress = json.optString("clientAddress", "10.0.0.2/32").trim(),
                allowedIps = json.optJSONArray("allowedIps")?.let { arr ->
                    (0 until arr.length()).map { arr.optString(it) }.filter { it.isNotBlank() }
                } ?: listOf("0.0.0.0/0", "::/0"),
                dns = json.optJSONArray("dns")?.let { arr ->
                    (0 until arr.length()).map { arr.optString(it) }.filter { it.isNotBlank() }
                } ?: listOf("1.1.1.1"),
                mtu = json.optInt("mtu", 1280),
                keepalive = json.optInt("keepalive", 25),
                preSharedKey = json.optString("preSharedKey", "").trim().ifEmpty { null }
            )
        }
    }
}

class InvalidVpnConfigException(message: String) : Exception(message)