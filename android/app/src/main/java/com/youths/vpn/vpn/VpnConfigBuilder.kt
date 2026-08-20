package com.youths.vpn.vpn

import com.wireguard.config.Config
import com.wireguard.config.Interface
import com.wireguard.config.InetEndpoint
import com.wireguard.config.InetNetwork
import com.wireguard.config.Peer
import com.wireguard.crypto.Key
import com.wireguard.crypto.KeyPair
import java.net.InetAddress

/**
 * Builds the immutable WireGuard [Config] used by the `GoBackend` tunnel
 * backend from a [ServerProfile] and the device-local private key.
 *
 * All parsing/validation failures are surfaced as [InvalidVpnConfigException]
 * with user-safe messages (no secrets).
 */
object VpnConfigBuilder {

    fun build(profile: ServerProfile, privateKey: Key): Config {
        if (profile.address.isBlank()) throw InvalidVpnConfigException("Server host is required.")
        if (profile.port !in 1..65535) throw InvalidVpnConfigException("Server port is invalid.")
        if (profile.publicKey.isBlank()) throw InvalidVpnConfigException("Server public key is required.")
        if (profile.clientAddress.isBlank()) throw InvalidVpnConfigException("Client address is required.")
        if (profile.allowedIps.isEmpty()) throw InvalidVpnConfigException("At least one allowed IP is required.")

        val interfaceBuilder = Interface.Builder()
            .setKeyPair(KeyPair(privateKey))
            .setMtu(profile.mtu.coerceIn(576, 65535))

        interfaceBuilder.addAddress(parseNetwork(profile.clientAddress, "Client address"))

        for (dns in profile.dns) {
            val address = try {
                InetAddress.getByName(dns)
            } catch (e: Exception) {
                throw InvalidVpnConfigException("Invalid DNS server: $dns")
            }
            interfaceBuilder.addDnsServer(address)
        }

        val peerBuilder = Peer.Builder()
            .setPersistentKeepalive(profile.keepalive.coerceIn(0, 65535))

        try {
            peerBuilder.parsePublicKey(profile.publicKey)
            peerBuilder.setEndpoint(InetEndpoint.parse("${profile.address}:${profile.port}"))
        } catch (e: Exception) {
            throw InvalidVpnConfigException("Invalid server public key or endpoint.")
        }

        for (ip in profile.allowedIps) {
            peerBuilder.addAllowedIp(parseNetwork(ip, "Allowed IP"))
        }

        profile.preSharedKey?.let { psk ->
            try {
                peerBuilder.parsePreSharedKey(psk)
            } catch (e: Exception) {
                throw InvalidVpnConfigException("Invalid pre-shared key.")
            }
        }

        return Config.Builder()
            .setInterface(interfaceBuilder.build())
            .addPeer(peerBuilder.build())
            .build()
    }

    private fun parseNetwork(value: String, label: String): InetNetwork {
        return try {
            InetNetwork.parse(value)
        } catch (e: Exception) {
            throw InvalidVpnConfigException("Invalid $label: $value")
        }
    }
}