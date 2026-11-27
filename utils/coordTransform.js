/**
 * 坐标系约定（务必区分，二者不可混用）：
 * - WGS-84：GPS 原始坐标，地理坐标系 EPSG:4326。
 *   注意正确写法是 WGS84（常被误写为 “WGS85”）。
 *   Open-Meteo（Flood API / GloFAS、卫星辐射）、NOAA、WAQI、OSM / Google / ArcGIS /
 *   NASA GIBS 等国际数据源均使用 WGS-84，请求时必须传 WGS-84，不能传 GCJ-02。
 * - GCJ-02：中国大陆加密坐标（火星坐标系）。
 *   腾讯地图、高德地图的底图与 WebService（逆地理、路线、天气）使用 GCJ-02。
 *
 * 在使用 Open-Meteo / NOAA 等 WGS-84 数据源之前，必须先用 gcj02ToWgs84 转换。
 */
const PI = Math.PI
const AXIS = 6378245.0
const OFFSET = 0.00669342162296594323

function outOfChina(lng, lat) {
  return lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271
}

function transformLat(lng, lat) {
  let ret = -100.0 + 2.0 * lng + 3.0 * lat + 0.2 * lat * lat + 0.1 * lng * lat + 0.2 * Math.sqrt(Math.abs(lng))
  ret += (20.0 * Math.sin(6.0 * lng * PI) + 20.0 * Math.sin(2.0 * lng * PI)) * 2.0 / 3.0
  ret += (20.0 * Math.sin(lat * PI) + 40.0 * Math.sin(lat / 3.0 * PI)) * 2.0 / 3.0
  ret += (160.0 * Math.sin(lat / 12.0 * PI) + 320 * Math.sin(lat * PI / 30.0)) * 2.0 / 3.0
  return ret
}

function transformLng(lng, lat) {
  let ret = 300.0 + lng + 2.0 * lat + 0.1 * lng * lng + 0.1 * lng * lat + 0.1 * Math.sqrt(Math.abs(lng))
  ret += (20.0 * Math.sin(6.0 * lng * PI) + 20.0 * Math.sin(2.0 * lng * PI)) * 2.0 / 3.0
  ret += (20.0 * Math.sin(lng * PI) + 40.0 * Math.sin(lng / 3.0 * PI)) * 2.0 / 3.0
  ret += (150.0 * Math.sin(lng / 12.0 * PI) + 300.0 * Math.sin(lng / 30.0 * PI)) * 2.0 / 3.0
  return ret
}

function delta(lng, lat) {
  const dLat = transformLat(lng - 105.0, lat - 35.0)
  const dLng = transformLng(lng - 105.0, lat - 35.0)
  const radLat = lat / 180.0 * PI
  let magic = Math.sin(radLat)
  magic = 1 - OFFSET * magic * magic
  const sqrtMagic = Math.sqrt(magic)

  return {
    lng: dLng * 180.0 / (AXIS / sqrtMagic * Math.cos(radLat) * PI),
    lat: dLat * 180.0 / ((AXIS * (1 - OFFSET)) / (magic * sqrtMagic) * PI)
  }
}

export function wgs84ToGcj02(lng, lat) {
  if (outOfChina(lng, lat)) {
    return [lng, lat]
  }

  const diff = delta(lng, lat)
  return [lng + diff.lng, lat + diff.lat]
}

export function gcj02ToWgs84(lng, lat) {
  if (outOfChina(lng, lat)) {
    return [lng, lat]
  }

  const diff = delta(lng, lat)
  return [lng - diff.lng, lat - diff.lat]
}
