package com.youths.vpn.vpn

import android.content.Context
import android.net.VpnService
import android.util.Log
import com.wireguard.android.backend.BackendException
import com.wireguard.android.backend.GoBackend
import com.wireguard.android.backend.Tunnel
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit

/**
 * Status strings delivered to the JavaScript layer. They mirror the
 * `VPNStatus` union in `src/lib/vpn/types.ts`.
 */
object VpnStatuses {
    const val DISCONNECTED = "disconnected"
    const val CONNECTING = "connecting"
    const val CONNECTED = "connected"
    const val DISCONNECTING = "disconnecting"
    const val ERROR = "error"
}

/** Error codes delivered to the JavaScript layer (see `VPNErrorCode`). */
object VpnErrorCodes {
    const val PERMISSION_DENIED = "vpn_permission_denied"
    const val PERMISSION_UNAVAILABLE = "vpn_permission_unavailable"
    const val SERVER_UNREACHABLE = "server_unreachable"
    const val INVALID_CONFIG = "invalid_configuration"
    const val AUTH_FAILURE = "authentication_failure"
    const val TUNNEL_FAILURE = "tunnel_failure"
    const val NETWORK_UNAVAILABLE = "network_unavailable"
    const val DNS_FAILURE = "dns_failure"
    const val SERVICE_STOPPED = "service_stopped"
    const val ANDROID_VPN_FAILURE = "android_vpn_failure"
    const val UNSUPPORTED = "unsupported"
    const val UNKNOWN = "unknown"
}

data class StatsSnapshot(
    val downloadBytes: Long,
    val uploadBytes: Long,
    val lastHandshakeMsAgo: Long?,
    val totalDownloadBytes: Long,
    val totalUploadBytes: Long
)

interface VpnEventListener {
    fun onStateChanged(status: String, serverId: String?, serverName: String?, connectedAt: Long?)
    fun onStatisticsChanged(snapshot: StatsSnapshot)
    fun onError(code: String, message: String)
}

/**
 * Owns the WireGuard tunnel lifecycle.
 *
 * Delegates the actual tunnel work to the official WireGuard `GoBackend`
 * (userspace wireguard-go via `com.wireguard.android:tunnel`), which:
 *  - creates the TUN interface through `VpnService.Builder`,
 *  - runs the WireGuard protocol (the tunnel library's wg-go engine),
 *  - protects the WireGuard sockets from being routed through the tunnel.
 *
 * The [VpnEventListener] pushes real state/statistics/errors to the UI layer.
 */
class VpnController(context: Context) {
    private val appContext = context.applicationContext
    private val keyStore = WireGuardKeyStore(appContext)
    private val backend = GoBackend(appContext)
    private val executor = Executors.newSingleThreadScheduledExecutor()

    @Volatile private var state = VpnStatuses.DISCONNECTED
    @Volatile var currentServerId: String? = null
        private set
    @Volatile var currentServerName: String? = null
        private set
    @Volatile var connectedAt: Long? = null
        private set
    @Volatile var lastStats: StatsSnapshot = StatsSnapshot(0, 0, null, 0, 0)
        private set

    var listener: VpnEventListener? = null

    private var statsTask: ScheduledFuture<*>? = null

    private val tunnel = object : Tunnel {
        override fun getName(): String = "youthsvpn"

        override fun onStateChange(newState: Tunnel.State) {
            // React to unexpected teardown (e.g. the system destroyed the
            // VpnService) — not to intentional disconnects/switches, which we
            // drive ourselves.
            if (newState == Tunnel.State.DOWN && state == VpnStatuses.CONNECTED) {
                stopStats()
                connectedAt = null
                setState(VpnStatuses.DISCONNECTED)
                listener?.onError(VpnErrorCodes.SERVICE_STOPPED, "The VPN service stopped unexpectedly.")
            }
        }
    }

    val isSupported: Boolean get() = true

    val version: String?
        get() = try {
            backend.getVersion()
        } catch (e: Exception) {
            null
        }

    val status: String get() = state

    fun isPermissionGranted(): Boolean = VpnService.prepare(appContext) == null

    fun clientPublicKey(serverId: String): String? = keyStore.getPublicKey(serverId)

    fun connect(profile: ServerProfile) {
        if (state == VpnStatuses.CONNECTED) {
            // Switching servers: bring the current tunnel down first so the
            // reported state stays accurate.
            try {
                backend.setState(tunnel, Tunnel.State.DOWN, null)
            } catch (e: Exception) {
                Log.w(TAG, "teardown during server switch failed", e)
            }
            stopStats()
            connectedAt = null
        }

        currentServerId = profile.id
        currentServerName = profile.name
        setState(VpnStatuses.CONNECTING)

        if (!isPermissionGranted()) {
            emitError(VpnErrorCodes.PERMISSION_DENIED, "Android VPN permission has not been granted.")
            setState(VpnStatuses.ERROR)
            return
        }

        executor.execute {
            try {
                val keyPair = keyStore.getOrCreateKeyPair(profile.id)
                val config = VpnConfigBuilder.build(profile, keyPair.privateKey)
                val newState = backend.setState(tunnel, Tunnel.State.UP, config)
                if (newState == Tunnel.State.UP) {
                    connectedAt = System.currentTimeMillis()
                    setState(VpnStatuses.CONNECTED)
                    startStats()
                } else {
                    emitError(VpnErrorCodes.TUNNEL_FAILURE, "The tunnel did not come up.")
                    setState(VpnStatuses.ERROR)
                }
            } catch (e: BackendException) {
                Log.w(TAG, "backend connect failed: ${e.reason}", e)
                emitError(mapBackendReason(e.reason), backendUserMessage(e.reason))
                setState(VpnStatuses.ERROR)
            } catch (e: InvalidVpnConfigException) {
                emitError(VpnErrorCodes.INVALID_CONFIG, e.message ?: "Invalid configuration.")
                setState(VpnStatuses.ERROR)
            } catch (e: Exception) {
                Log.e(TAG, "connect failed", e)
                emitError(VpnErrorCodes.UNKNOWN, "Unexpected VPN error.")
                setState(VpnStatuses.ERROR)
            }
        }
    }

    fun disconnect() {
        if (state != VpnStatuses.CONNECTED && state != VpnStatuses.CONNECTING) {
            setState(VpnStatuses.DISCONNECTED)
            return
        }
        setState(VpnStatuses.DISCONNECTING)
        executor.execute {
            try {
                backend.setState(tunnel, Tunnel.State.DOWN, null)
            } catch (e: Exception) {
                Log.e(TAG, "disconnect failed", e)
            } finally {
                stopStats()
                connectedAt = null
                setState(VpnStatuses.DISCONNECTED)
            }
        }
    }

    private fun startStats() {
        stopStats()
        statsTask = executor.scheduleAtFixedRate({
            try {
                val stats = backend.getStatistics(tunnel)
                var handshakeMsAgo: Long? = null
                for (peer in stats.peers()) {
                    val peerStats = stats.peer(peer)
                    if (peerStats != null && peerStats.latestHandshakeEpochMillis > 0) {
                        handshakeMsAgo = System.currentTimeMillis() - peerStats.latestHandshakeEpochMillis
                        break
                    }
                }
                lastStats = StatsSnapshot(
                    downloadBytes = stats.totalRx(),
                    uploadBytes = stats.totalTx(),
                    lastHandshakeMsAgo = handshakeMsAgo,
                    totalDownloadBytes = stats.totalRx(),
                    totalUploadBytes = stats.totalTx()
                )
                listener?.onStatisticsChanged(lastStats)
            } catch (e: Exception) {
                Log.d(TAG, "statistics poll failed", e)
            }
        }, 1, 1, TimeUnit.SECONDS)
    }

    private fun stopStats() {
        statsTask?.cancel(false)
        statsTask = null
        lastStats = StatsSnapshot(0, 0, null, 0, 0)
    }

    private fun setState(newState: String) {
        state = newState
        listener?.onStateChanged(state, currentServerId, currentServerName, connectedAt)
    }

    private fun emitError(code: String, message: String) {
        listener?.onError(code, message)
    }

    private fun mapBackendReason(reason: BackendException.Reason): String {
        return when (reason) {
            BackendException.Reason.VPN_NOT_AUTHORIZED -> VpnErrorCodes.PERMISSION_DENIED
            BackendException.Reason.DNS_RESOLUTION_FAILURE -> VpnErrorCodes.DNS_FAILURE
            BackendException.Reason.GO_ACTIVATION_ERROR_CODE -> VpnErrorCodes.TUNNEL_FAILURE
            BackendException.Reason.TUN_CREATION_ERROR -> VpnErrorCodes.ANDROID_VPN_FAILURE
            BackendException.Reason.UNABLE_TO_START_VPN -> VpnErrorCodes.ANDROID_VPN_FAILURE
            BackendException.Reason.TUNNEL_MISSING_CONFIG -> VpnErrorCodes.INVALID_CONFIG
            BackendException.Reason.UNKNOWN_KERNEL_MODULE_NAME,
            BackendException.Reason.WG_QUICK_CONFIG_ERROR_CODE -> VpnErrorCodes.UNKNOWN
        }
    }

    private fun backendUserMessage(reason: BackendException.Reason): String {
        return when (reason) {
            BackendException.Reason.VPN_NOT_AUTHORIZED -> "Android VPN permission has not been granted."
            BackendException.Reason.DNS_RESOLUTION_FAILURE -> "Could not resolve the VPN server hostname."
            BackendException.Reason.GO_ACTIVATION_ERROR_CODE -> "The VPN server is unreachable or rejected the handshake."
            BackendException.Reason.TUN_CREATION_ERROR -> "Android could not create the VPN interface."
            BackendException.Reason.UNABLE_TO_START_VPN -> "Android could not start the VPN service."
            BackendException.Reason.TUNNEL_MISSING_CONFIG -> "The VPN configuration is incomplete."
            else -> "The VPN connection failed."
        }
    }

    private companion object {
        const val TAG = "Youths/VpnController"
    }
}