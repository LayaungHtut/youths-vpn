package com.youths.vpn.plugin

import android.app.Activity
import android.content.Intent
import android.net.VpnService
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.youths.vpn.vpn.ServerProfile
import com.youths.vpn.vpn.StatsSnapshot
import com.youths.vpn.vpn.VpnController
import com.youths.vpn.vpn.VpnEventListener
import com.youths.vpn.vpn.VpnErrorCodes

/**
 * Custom Capacitor plugin that exposes the native VPN layer to the SvelteKit UI.
 *
 * The actual tunnel is implemented in Kotlin (see [VpnController] / the
 * WireGuard `GoBackend`). This class only marshals requests/results between the
 * WebView and the native layer. Private keys never cross this boundary.
 */
@CapacitorPlugin(name = "YouthsVpn")
class YouthsVpnPlugin : Plugin(), VpnEventListener {

    private lateinit var controller: VpnController

    override fun load() {
        controller = VpnController(context.applicationContext)
        controller.listener = this
    }

    @PluginMethod
    fun isSupported(call: PluginCall) {
        call.resolve(JSObject().put("supported", controller.isSupported))
    }

    @PluginMethod
    fun getBackendVersion(call: PluginCall) {
        call.resolve(JSObject().put("version", controller.version))
    }

    @PluginMethod
    fun getStatus(call: PluginCall) {
        call.resolve(JSObject().put("status", controller.status))
    }

    @PluginMethod
    fun getState(call: PluginCall) {
        call.resolve(buildStateObject())
    }

    @PluginMethod
    fun getStatistics(call: PluginCall) {
        call.resolve(statisticsObject(controller.lastStats))
    }

    @PluginMethod
    fun connect(call: PluginCall) {
        val serverObj = call.getObject("server")
        if (serverObj == null) {
            call.reject("server is required", VpnErrorCodes.INVALID_CONFIG)
            return
        }
        val profile = ServerProfile.fromJson(serverObj)
        controller.connect(profile)
        // Actual outcome is reported asynchronously via vpnStateChanged/vpnError.
        call.resolve()
    }

    @PluginMethod
    fun disconnect(call: PluginCall) {
        controller.disconnect()
        call.resolve()
    }

    @PluginMethod
    override fun checkPermissions(call: PluginCall) {
        call.resolve(
            JSObject().put("vpn", if (controller.isPermissionGranted()) "granted" else "prompt")
        )
    }

    @PluginMethod
    override fun requestPermissions(call: PluginCall) {
        val intent = VpnService.prepare(context)
        if (intent == null) {
            call.resolve(JSObject().put("vpn", "granted"))
            return
        }
        startActivityForResult(call, intent, "onVpnPermissionResult")
    }

    @ActivityCallback
    private fun onVpnPermissionResult(call: PluginCall, result: ActivityResult) {
        if (result.resultCode == Activity.RESULT_OK) {
            call.resolve(JSObject().put("vpn", "granted"))
        } else {
            call.reject("VPN permission was denied.", VpnErrorCodes.PERMISSION_DENIED)
        }
    }

    @PluginMethod
    fun getClientPublicKey(call: PluginCall) {
        val serverId = call.getString("serverId") ?: ""
        call.resolve(JSObject().put("publicKey", controller.clientPublicKey(serverId)))
    }

    override fun onStateChanged(status: String, serverId: String?, serverName: String?, connectedAt: Long?) {
        notifyListeners(
            "vpnStateChanged",
            JSObject()
                .put("status", status)
                .put("serverId", serverId)
                .put("serverName", serverName)
                .put("connectedAt", connectedAt)
        )
    }

    override fun onStatisticsChanged(snapshot: StatsSnapshot) {
        notifyListeners("vpnStatisticsChanged", statisticsObject(snapshot))
    }

    override fun onError(code: String, message: String) {
        notifyListeners("vpnError", JSObject().put("code", code).put("message", message))
    }

    private fun buildStateObject(): JSObject {
        val state = JSObject()
        state.put("status", controller.status)
        state.put("server", serverObject())
        state.put("connectedAt", controller.connectedAt)
        state.put("error", JSObject.NULL)
        state.put("statistics", statisticsObject(controller.lastStats))
        state.put("backendVersion", controller.version)
        state.put("clientPublicKey", controller.currentServerId?.let { controller.clientPublicKey(it) })
        state.put("isNative", true)
        state.put("isSupported", controller.isSupported)
        state.put("permission", if (controller.isPermissionGranted()) "granted" else "prompt")
        return state
    }

    private fun serverObject(): JSObject {
        return JSObject()
            .put("id", controller.currentServerId)
            .put("name", controller.currentServerName)
    }

    private fun statisticsObject(snapshot: StatsSnapshot): JSObject {
        return JSObject()
            .put("downloadBytes", snapshot.downloadBytes)
            .put("uploadBytes", snapshot.uploadBytes)
            .put("lastHandshakeMsAgo", snapshot.lastHandshakeMsAgo)
            .put("totalDownloadBytes", snapshot.totalDownloadBytes)
            .put("totalUploadBytes", snapshot.totalUploadBytes)
    }
}