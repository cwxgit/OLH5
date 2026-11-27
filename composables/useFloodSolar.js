import { reactive } from 'vue'
import { gcj02ToWgs84 } from '../utils/coordTransform'
import { getFloodFlowUrl, getSolarRadiationUrl, request } from '../utils/positionApi'

/**
 * Open-Meteo Flood API（GloFAS 河流流量）与 Satellite Radiation API 的坐标基准是
 * WGS-84（地理坐标系 EPSG:4326），不是 GCJ-02；
 * 请求前必须把右键菜单中的 GCJ-02 坐标转换成 WGS-84。
 */
function formatWgs84CoordinateLabel(longitude, latitude) {
	return `WGS-84 ${longitude.toFixed(6)}, ${latitude.toFixed(6)}`
}

/**
 * 河流洪水流量与太阳净辐照面板：从右键菜单读取目标坐标，
 * 与天气 / 空气质量面板互斥显示，通过 requestId 取消过期请求。
 *
 * @param routeContextMenu 共享的右键菜单状态（含 GCJ-02 的 lat/lng/coordinateLabel）
 * @param closeRouteContextMenu 打开面板时关闭菜单的回调
 * @param closeOtherPanels 打开面板时关闭天气 / 空气质量面板的回调
 */
export function useFloodSolar({
	routeContextMenu,
	closeRouteContextMenu,
	closeOtherPanels
}) {
	const floodPanel = reactive({
		visible: false,
		loading: false,
		error: '',
		coordinateLabel: '',
		flood: null
	})
	const solarPanel = reactive({
		visible: false,
		loading: false,
		error: '',
		coordinateLabel: '',
		solar: null
	})
	let floodRequestId = 0
	let solarRequestId = 0

	function dismissOtherPanels() {
		if (typeof closeOtherPanels === 'function') {
			closeOtherPanels()
		}
	}

	async function loadFlood() {
		const requestId = ++floodRequestId
		// routeContextMenu 保存的是 GCJ-02 坐标；Open-Meteo Flood API（GloFAS）的坐标基准是
		// WGS-84（EPSG:4326），必须先转换，不能直接传 GCJ-02
		const [wgsLng, wgsLat] = gcj02ToWgs84(routeContextMenu.lng, routeContextMenu.lat)
		floodPanel.visible = true
		floodPanel.loading = true
		floodPanel.error = ''
		floodPanel.coordinateLabel = formatWgs84CoordinateLabel(wgsLng, wgsLat)
		floodPanel.flood = null
		closeRouteContextMenu()
		// 河流洪水流量与太阳辐照面板互斥，并与天气 / 空气质量面板互斥
		closeSolarPanel()
		dismissOtherPanels()

		try {
			const response = await request({
				url: getFloodFlowUrl(wgsLat, wgsLng),
				method: 'GET'
			})
			if (requestId !== floodRequestId) {
				return
			}

			const payload = response.data
			if (!payload || payload.success !== true || !payload.flood || !Array.isArray(payload.flood.days)) {
				throw new Error(payload && payload.message ? payload.message : '河流洪水流量数据格式无效')
			}
			floodPanel.flood = payload.flood
		} catch (error) {
			if (requestId === floodRequestId) {
				floodPanel.error = error instanceof Error ? error.message : '河流洪水流量加载失败'
			}
		} finally {
			if (requestId === floodRequestId) {
				floodPanel.loading = false
			}
		}
	}

	function showFloodFlow() {
		return loadFlood()
	}

	function closeFloodPanel() {
		floodRequestId += 1
		floodPanel.visible = false
		floodPanel.loading = false
	}

	async function loadSolarRadiation() {
		const requestId = ++solarRequestId
		// routeContextMenu 保存的是 GCJ-02 坐标；Open-Meteo Satellite Radiation API 的坐标基准是
		// WGS-84（EPSG:4326），必须先转换，不能直接传 GCJ-02
		const [wgsLng, wgsLat] = gcj02ToWgs84(routeContextMenu.lng, routeContextMenu.lat)
		solarPanel.visible = true
		solarPanel.loading = true
		solarPanel.error = ''
		solarPanel.coordinateLabel = formatWgs84CoordinateLabel(wgsLng, wgsLat)
		solarPanel.solar = null
		closeRouteContextMenu()
		// 太阳辐照与洪水流量面板互斥，并与天气 / 空气质量面板互斥
		closeFloodPanel()
		dismissOtherPanels()

		try {
			const response = await request({
				url: getSolarRadiationUrl(wgsLat, wgsLng),
				method: 'GET'
			})
			if (requestId !== solarRequestId) {
				return
			}

			const payload = response.data
			if (!payload || payload.success !== true || !payload.solar || !Array.isArray(payload.solar.hours)) {
				throw new Error(payload && payload.message ? payload.message : '太阳辐照数据格式无效')
			}
			solarPanel.solar = payload.solar
		} catch (error) {
			if (requestId === solarRequestId) {
				solarPanel.error = error instanceof Error ? error.message : '太阳辐照数据加载失败'
			}
		} finally {
			if (requestId === solarRequestId) {
				solarPanel.loading = false
			}
		}
	}

	function showSolarRadiation() {
		return loadSolarRadiation()
	}

	function closeSolarPanel() {
		solarRequestId += 1
		solarPanel.visible = false
		solarPanel.loading = false
	}

	// 供 onBeforeUnmount 调用，作废所有进行中的请求
	function cancelPendingFloodSolarRequests() {
		floodRequestId += 1
		solarRequestId += 1
	}

	return {
		floodPanel,
		solarPanel,
		showFloodFlow,
		showSolarRadiation,
		closeFloodPanel,
		closeSolarPanel,
		cancelPendingFloodSolarRequests
	}
}