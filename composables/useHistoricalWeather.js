import { reactive } from 'vue'
import { gcj02ToWgs84 } from '../utils/coordTransform'
import { getHistoricalWeatherUrl, request } from '../utils/positionApi'

function formatLocalDate(date) {
	const year = date.getFullYear()
	const month = String(date.getMonth() + 1).padStart(2, '0')
	const day = String(date.getDate()).padStart(2, '0')
	return `${year}-${month}-${day}`
}

function shiftDate(date, days) {
	const shifted = new Date(date)
	shifted.setDate(shifted.getDate() + days)
	return formatLocalDate(shifted)
}

function formatWgs84CoordinateLabel(longitude, latitude) {
	return `WGS-84 ${longitude.toFixed(6)}, ${latitude.toFixed(6)}`
}

export function useHistoricalWeather({
	routeContextMenu,
	closeRouteContextMenu,
	closeOtherPanels
}) {
	const today = new Date()
	const historicalPanel = reactive({
		visible: false,
		loading: false,
		error: '',
		coordinateLabel: '',
		startDate: shiftDate(today, -12),
		endDate: shiftDate(today, -6),
		weather: null
	})
	let latitude = null
	let longitude = null
	let requestId = 0

	async function loadHistoricalWeather() {
		const currentRequestId = ++requestId
		historicalPanel.visible = true
		historicalPanel.loading = true
		historicalPanel.error = ''
		historicalPanel.weather = null
		closeRouteContextMenu()

		try {
			const response = await request({
				url: getHistoricalWeatherUrl(
					latitude,
					longitude,
					historicalPanel.startDate,
					historicalPanel.endDate
				),
				method: 'GET'
			})
			if (currentRequestId !== requestId) {
				return
			}

			const payload = response.data
			if (!payload || payload.success !== true || !payload.weather
				|| !Array.isArray(payload.weather.days) || !Array.isArray(payload.weather.hours)) {
				throw new Error(payload && payload.message ? payload.message : '历史天气数据格式无效')
			}
			historicalPanel.weather = payload.weather
		} catch (error) {
			if (currentRequestId === requestId) {
				historicalPanel.error = error instanceof Error ? error.message : '历史天气数据加载失败'
			}
		} finally {
			if (currentRequestId === requestId) {
				historicalPanel.loading = false
			}
		}
	}

	function showHistoricalWeather() {
		const [wgsLongitude, wgsLatitude] = gcj02ToWgs84(routeContextMenu.lng, routeContextMenu.lat)
		latitude = wgsLatitude
		longitude = wgsLongitude
		historicalPanel.coordinateLabel = formatWgs84CoordinateLabel(wgsLongitude, wgsLatitude)
		if (typeof closeOtherPanels === 'function') {
			closeOtherPanels()
		}
		return loadHistoricalWeather()
	}

	function updateHistoricalDate({ field, value }) {
		if (field !== 'startDate' && field !== 'endDate') {
			return
		}
		historicalPanel[field] = value
		requestId += 1
		historicalPanel.loading = false
		historicalPanel.error = ''
		historicalPanel.weather = null
	}

	function closeHistoricalWeatherPanel() {
		requestId += 1
		historicalPanel.visible = false
		historicalPanel.loading = false
	}

	return {
		historicalPanel,
		showHistoricalWeather,
		updateHistoricalDate,
		loadHistoricalWeather,
		closeHistoricalWeatherPanel,
		cancelPendingHistoricalWeatherRequest: () => {
			requestId += 1
		}
	}
}
