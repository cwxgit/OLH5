const adminBaseUrl = 'https://oladmin.cc'

export const positionApiBaseUrl = adminBaseUrl
export const loginUrl = `${adminBaseUrl}/login`
export const registerUrl = `${adminBaseUrl}/register`

export function roundCoord(value, digits = 6) {
	return Number(value.toFixed(digits))
}

export function buildFormBody(data) {
	return Object.keys(data)
		.map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(data[key])}`)
		.join('&')
}

export function resolveAppUrl(path) {
	if (!path || /^https?:\/\//i.test(path)) {
		return path
	}

	if (typeof window === 'undefined') {
		return path
	}

	const normalizedPath = path.startsWith('/') ? path : `/${path}`
	return new URL(normalizedPath, window.location.origin).toString()
}

export function getSubmitPositionUrl() {
	return `${positionApiBaseUrl}/admin/position/insert`
}

export function getClientIpLocationUrl() {
	return `${positionApiBaseUrl}/admin/position/ip-location`
}

export function getPositionHistoryUrl(start, end) {
	return `${positionApiBaseUrl}/admin/position/history?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`
}

export function getPlaceSearchUrl(keyword) {
	const parameters = new URLSearchParams({ keyword })
	return `${positionApiBaseUrl}/admin/position/query?${parameters.toString()}`
}

export function getRoutePlannerUrl(from, to, mode) {
	const parameters = new URLSearchParams({ from, to, mode })
	if (mode === 'driving') {
		parameters.set('get_speed', '1')
	}
	return `${positionApiBaseUrl}/admin/position/route?${parameters.toString()}`
}

export function getReverseGeocodeUrl(latitude, longitude) {
	const parameters = new URLSearchParams({
		lat: String(latitude),
		lng: String(longitude)
	})
	return `${positionApiBaseUrl}/admin/position/reverse?${parameters.toString()}`
}

/**
 * 腾讯地图天气 WebService 使用 GCJ-02，传入右键菜单中的 GCJ-02 坐标。
 */
export function getCurrentWeatherUrl(latitude, longitude, type = 'now') {
	const parameters = new URLSearchParams({
		lat: String(latitude),
		lon: String(longitude),
		type
	})
	return `${positionApiBaseUrl}/admin/weather/current?${parameters.toString()}`
}

/**
 * WAQI 最近监测站接口使用 WGS-84（EPSG:4326），严禁传 GCJ-02。
 */
export function getAirQualityUrl(latitude, longitude) {
	const parameters = new URLSearchParams({
		lat: String(latitude),
		lng: String(longitude)
	})
	return `${positionApiBaseUrl}/admin/weather/aqi?${parameters.toString()}`
}

/**
 * Open-Meteo Flood API（GloFAS）使用 WGS-84（EPSG:4326），严禁传 GCJ-02。
 */
export function getFloodFlowUrl(latitude, longitude) {
	const parameters = new URLSearchParams({
		lat: String(latitude),
		lng: String(longitude)
	})
	return `${positionApiBaseUrl}/admin/weather/flood?${parameters.toString()}`
}

/**
 * Open-Meteo Satellite Radiation API 使用 WGS-84（EPSG:4326），严禁传 GCJ-02。
 */
export function getSolarRadiationUrl(latitude, longitude) {
	const parameters = new URLSearchParams({
		lat: String(latitude),
		lng: String(longitude)
	})
	return `${positionApiBaseUrl}/admin/weather/solar?${parameters.toString()}`
}

/**
 * Open-Meteo Historical Weather API uses WGS-84 (EPSG:4326), not GCJ-02.
 */
export function getHistoricalWeatherUrl(latitude, longitude, startDate, endDate) {
	const parameters = new URLSearchParams({
		lat: String(latitude),
		lng: String(longitude),
		start_date: startDate,
		end_date: endDate
	})
	return `${positionApiBaseUrl}/admin/weather/history?${parameters.toString()}`
}

export function request(options) {
	return new Promise((resolve, reject) => {
		uni.request({
			...options,
			url: resolveAppUrl(options.url),
			withCredentials: true,
			success: (response) => {
				if (response.statusCode < 200 || response.statusCode >= 300) {
					const data = response.data
					const message = data && typeof data === 'object' && data.message
						? data.message
						: `请求失败（HTTP ${response.statusCode}）`
					reject(new Error(message))
					return
				}
				resolve(response)
			},
			fail: reject
		})
	})
}
