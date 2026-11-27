<template>
	<view v-if="visible" class="solar-panel" @click.stop>
		<view class="solar-panel-header">
			<view class="solar-panel-heading">
				<text class="solar-panel-source">数据来源：Open-Meteo Satellite Radiation API · 卫星反演</text>
				<text class="solar-panel-title">太阳净辐照</text>
				<text class="solar-panel-location">{{ coordinateLabel }}</text>
			</view>
			<view class="solar-panel-close" @click="emit('close')">×</view>
		</view>

		<view v-if="loading" class="solar-panel-message">正在加载卫星辐照数据…</view>
		<view v-else-if="error" class="solar-panel-message solar-panel-error">{{ error }}</view>
		<view v-else-if="solar">
			<view class="solar-hero">
				<view class="solar-hero-value">
					<text class="solar-hero-number">{{ formatValue(peakHour ? peakHour.shortwave : null) }}</text>
					<text class="solar-hero-unit">{{ unit }}</text>
				</view>
				<view class="solar-hero-meta">
					<text class="solar-hero-title">
						{{ peakHour ? `${peakHour.dateLabel} ${formatHour(peakHour.hourOfDay)} 峰值` : '暂无辐照数据' }}
					</text>
					<text class="solar-hero-sub">全球水平面短波辐照（卫星反演，本地时间）</text>
					<text class="solar-hero-note">
						覆盖过去 {{ backwardDays }} 天至当日，短波辐照越高代表太阳辐射越强
					</text>
				</view>
			</view>

			<view class="solar-stat-grid">
				<view v-for="stat in summaryStats" :key="stat.label" class="solar-stat-card">
					<text class="solar-stat-label">{{ stat.label }}</text>
					<text class="solar-stat-value">{{ stat.value }}</text>
				</view>
			</view>

			<view class="solar-section">
				<view class="solar-section-heading">
					<text class="solar-section-title">逐小时辐照曲线</text>
					<text class="solar-section-note">点击柱体查看详情</text>
				</view>
				<view v-for="group in dayGroups" :key="group.dateKey" class="solar-day">
					<view class="solar-day-head">
						<text class="solar-day-date">
							{{ group.dateLabel }}{{ group.hours.length < 24 ? '（部分时段）' : '' }}
						</text>
						<text class="solar-day-peak">峰值 {{ formatValue(group.peakShortwave) }} {{ unit }}</text>
					</view>
					<view class="solar-chart">
						<view
							v-for="hour in group.hours"
							:key="hour.time"
							class="solar-bar-slot"
							:class="{ 'solar-bar-slot-active': selectedHour && selectedHour.time === hour.time }"
							:title="barTitle(hour)"
							@click="selectHour(hour)"
						>
							<view class="solar-bar" :style="{ height: `${barHeight(hour.shortwave)}%` }"></view>
						</view>
					</view>
					<view class="solar-axis">
						<text>{{ formatHour(group.hours[0].hourOfDay) }}</text>
						<text>峰值时段 {{ formatHour(group.peakHourOfDay) }}</text>
						<text>{{ formatHour(group.hours[group.hours.length - 1].hourOfDay) }}</text>
					</view>
				</view>

				<view v-if="selectedHour" class="solar-selected">
					<text class="solar-selected-time">
						{{ selectedHour.dateLabel }} {{ formatHour(selectedHour.hourOfDay) }}
					</text>
					<text class="solar-selected-line">
						短波 {{ formatValue(selectedHour.shortwave) }} · 直射 {{ formatValue(selectedHour.direct) }} · 散射 {{ formatValue(selectedHour.diffuse) }} {{ unit }}
					</text>
					<text class="solar-selected-line">晴空参考值 {{ formatValue(selectedHour.clearSky) }} {{ unit }}</text>
				</view>
			</view>

			<view class="solar-footer">
				<text class="solar-footer-line">卫星坐标（WGS-84 / EPSG:4326）　{{ modelCoordinateLabel }}</text>
				<text class="solar-footer-line">时区　源数据为 {{ solar.timezone || 'GMT' }}，图表与时间已转换为本地时间</text>
				<text class="solar-footer-line">按本地日期分组，首尾日期可能仅包含部分时段</text>
				<text class="solar-footer-line">
					短波辐照为卫星反演产品，受云层与观测条件影响，仅供太阳能与气象参考。
				</text>
			</view>
		</view>
	</view>
</template>

<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({
	visible: { type: Boolean, default: false },
	loading: { type: Boolean, default: false },
	error: { type: String, default: '' },
	solar: { type: Object, default: null },
	coordinateLabel: { type: String, default: '' }
})
const emit = defineEmits(['close'])

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

const selectedHour = ref(null)

const unit = computed(() => (props.solar && props.solar.unit) || 'W/m²')
const backwardDays = computed(() => {
	const pastDays = props.solar && Number(props.solar.pastDays)
	return Number.isFinite(pastDays) ? pastDays : 2
})

// Open-Meteo 以 GMT 返回 "YYYY-MM-DDTHH:mm"，这里统一转换为本地时间展示
const localHours = computed(() => {
	if (!props.solar || !Array.isArray(props.solar.hours)) {
		return []
	}
	const hours = []
	for (const entry of props.solar.hours) {
		const date = parseUtcHour(entry.time)
		if (!date) {
			continue
		}
		hours.push({
			...entry,
			hourOfDay: date.getHours(),
			dateKey: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`,
			dateLabel: formatLocalDate(date)
		})
	}
	return hours
})

const dayGroups = computed(() => {
	const groups = []
	const groupIndexes = new Map()
	for (const hour of localHours.value) {
		let group = groupIndexes.get(hour.dateKey)
		if (!group) {
			group = {
				dateKey: hour.dateKey,
				dateLabel: hour.dateLabel,
				hours: [],
				peakShortwave: null,
				peakHourOfDay: null,
				peakDirect: null,
				peakDiffuse: null,
				peakClearSky: null
			}
			groupIndexes.set(hour.dateKey, group)
			groups.push(group)
		}
		group.hours.push(hour)
		if (typeof hour.shortwave === 'number'
			&& (group.peakShortwave === null || hour.shortwave > group.peakShortwave)) {
			group.peakShortwave = hour.shortwave
			group.peakHourOfDay = hour.hourOfDay
		}
		group.peakDirect = maxNumber(group.peakDirect, hour.direct)
		group.peakDiffuse = maxNumber(group.peakDiffuse, hour.diffuse)
		group.peakClearSky = maxNumber(group.peakClearSky, hour.clearSky)
	}
	return groups
})

const peakHour = computed(() => {
	let peak = null
	for (const hour of localHours.value) {
		if (typeof hour.shortwave !== 'number' || !Number.isFinite(hour.shortwave)) {
			continue
		}
		if (peak === null || hour.shortwave > peak.shortwave) {
			peak = hour
		}
	}
	return peak
})

const chartMax = computed(() => {
	let max = 0
	for (const hour of localHours.value) {
		if (typeof hour.shortwave === 'number' && Number.isFinite(hour.shortwave) && hour.shortwave > max) {
			max = hour.shortwave
		}
	}
	return max
})

const summaryStats = computed(() => [
	{ label: '直射峰值', value: formatValue(maxValue('direct')) },
	{ label: '散射峰值', value: formatValue(maxValue('diffuse')) },
	{ label: '晴空参考峰值', value: formatValue(maxValue('clearSky')) },
	{ label: '有效辐照时数', value: `${daylightHours.value} 小时` }
])

const daylightHours = computed(() => {
	let count = 0
	for (const hour of localHours.value) {
		if (typeof hour.shortwave === 'number' && hour.shortwave > 0) {
			count += 1
		}
	}
	return count
})

const modelCoordinateLabel = computed(() => {
	if (!props.solar) {
		return '—'
	}
	const latitude = props.solar.latitude
	const longitude = props.solar.longitude
	if (typeof latitude !== 'number' || typeof longitude !== 'number') {
		return '—'
	}
	return `${longitude.toFixed(4)}, ${latitude.toFixed(4)}`
})

// 数据变化后默认选中峰值小时，便于直接查看极值详情
watch(peakHour, (value) => {
	selectedHour.value = value
}, { immediate: true })

function parseUtcHour(timeText) {
	if (typeof timeText !== 'string' || timeText === '') {
		return null
	}
	let normalized = timeText
	if (/T\d{2}:\d{2}$/.test(normalized)) {
		normalized = `${normalized}:00`
	}
	if (!normalized.endsWith('Z')) {
		normalized = `${normalized}Z`
	}
	const date = new Date(normalized)
	return Number.isNaN(date.getTime()) ? null : date
}

function formatLocalDate(date) {
	const month = String(date.getMonth() + 1).padStart(2, '0')
	const day = String(date.getDate()).padStart(2, '0')
	return `${month}-${day} ${WEEKDAYS[date.getDay()]}`
}

function maxNumber(current, candidate) {
	if (typeof candidate !== 'number' || !Number.isFinite(candidate)) {
		return current
	}
	return current === null ? candidate : Math.max(current, candidate)
}

function maxValue(key) {
	let max = null
	for (const hour of localHours.value) {
		max = maxNumber(max, hour[key])
	}
	return max
}

function formatValue(value) {
	if (typeof value !== 'number' || !Number.isFinite(value)) {
		return '—'
	}
	if (Math.abs(value) >= 100) {
		return value.toFixed(0)
	}
	if (Math.abs(value) >= 10) {
		return value.toFixed(1)
	}
	return value.toFixed(2)
}

function formatHour(hourOfDay) {
	if (typeof hourOfDay !== 'number' || !Number.isFinite(hourOfDay)) {
		return '—'
	}
	return `${String(hourOfDay).padStart(2, '0')}:00`
}

function barHeight(value) {
	if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || chartMax.value <= 0) {
		return 0
	}
	return Math.max(2, Math.min(100, (value / chartMax.value) * 100))
}

function barTitle(hour) {
	return [
		`${hour.dateLabel} ${formatHour(hour.hourOfDay)}`,
		`短波 ${formatValue(hour.shortwave)} ${unit.value}`,
		`直射 ${formatValue(hour.direct)} ${unit.value}`,
		`散射 ${formatValue(hour.diffuse)} ${unit.value}`,
		`晴空参考 ${formatValue(hour.clearSky)} ${unit.value}`
	].join('\n')
}

function selectHour(hour) {
	selectedHour.value = hour
}
</script>

<style>
.solar-panel {
	position: absolute;
	z-index: 8;
	top: 12px;
	right: 12px;
	box-sizing: border-box;
	width: min(420px, calc(100% - 24px));
	max-height: calc(100% - 24px);
	overflow-y: auto;
	padding: 16px;
	border: 1px solid rgba(24, 49, 83, 0.14);
	border-radius: 16px;
	background: rgba(255, 255, 255, 0.98);
	box-shadow: 0 12px 32px rgba(24, 49, 83, 0.24);
	backdrop-filter: blur(12px);
}

.solar-panel-header {
	display: flex;
	align-items: flex-start;
	justify-content: space-between;
	gap: 12px;
	margin: -16px -16px 0;
	padding: 16px 16px 12px;
	border-bottom: 1px solid #e8edf2;
	background: rgba(255, 255, 255, 0.98);
}

.solar-panel-heading {
	display: flex;
	flex-direction: column;
	gap: 3px;
	min-width: 0;
}

.solar-panel-source {
	font-size: 11px;
	color: #829ab1;
}

.solar-panel-title {
	font-size: 16px;
	font-weight: 700;
	color: #243b53;
}

.solar-panel-location {
	overflow-wrap: anywhere;
	font-size: 12px;
	color: #627d98;
}

.solar-panel-close {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: center;
	width: 28px;
	height: 28px;
	border-radius: 8px;
	color: #52606d;
	font-size: 23px;
	line-height: 1;
	cursor: pointer;
}

.solar-panel-close:hover {
	background: #e8edf2;
	color: #243b53;
}

.solar-panel-message {
	padding: 24px 4px;
	font-size: 13px;
	color: #52606d;
}

.solar-panel-error {
	color: #b42318;
}

.solar-hero {
	display: flex;
	align-items: center;
	gap: 14px;
	margin-top: 14px;
	padding: 12px 14px;
	border-left: 4px solid #f59e0b;
	border-radius: 10px;
	background: #fffaf0;
}

.solar-hero-value {
	display: flex;
	flex: none;
	flex-direction: column;
	align-items: center;
	min-width: 84px;
}

.solar-hero-number {
	font-size: 34px;
	font-weight: 700;
	line-height: 1.05;
	color: #9a4a00;
	overflow-wrap: anywhere;
	text-align: center;
}

.solar-hero-unit {
	font-size: 11px;
	color: #b7791f;
}

.solar-hero-meta {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: 5px;
	min-width: 0;
}

.solar-hero-title {
	font-size: 13px;
	font-weight: 700;
	color: #243b53;
}

.solar-hero-sub {
	font-size: 11px;
	color: #627d98;
}

.solar-hero-note {
	font-size: 10px;
	line-height: 1.5;
	color: #829ab1;
}

.solar-stat-grid {
	display: grid;
	grid-template-columns: repeat(4, minmax(0, 1fr));
	gap: 8px;
	margin-top: 12px;
}

.solar-stat-card {
	display: flex;
	flex-direction: column;
	gap: 4px;
	min-width: 0;
	padding: 10px 10px;
	border-radius: 10px;
	background: #f7f9fb;
}

.solar-stat-label {
	font-size: 11px;
	color: #627d98;
}

.solar-stat-value {
	overflow-wrap: anywhere;
	font-size: 13px;
	font-weight: 700;
	color: #243b53;
}

.solar-section {
	margin-top: 14px;
	padding-top: 12px;
	border-top: 1px solid #e8edf2;
}

.solar-section-heading {
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	gap: 8px;
	margin-bottom: 9px;
}

.solar-section-title {
	font-size: 12px;
	font-weight: 700;
	letter-spacing: 0.02em;
	color: #52606d;
}

.solar-section-note {
	font-size: 10px;
	color: #829ab1;
}

.solar-day {
	margin-bottom: 12px;
}

.solar-day-head {
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	gap: 8px;
	margin-bottom: 5px;
}

.solar-day-date {
	font-size: 12px;
	font-weight: 600;
	color: #243b53;
}

.solar-day-peak {
	font-size: 10px;
	color: #b7791f;
}

.solar-chart {
	display: flex;
	align-items: flex-end;
	gap: 1px;
	box-sizing: border-box;
	height: 82px;
	padding: 4px 2px 0;
	border-bottom: 1px solid #e8edf2;
	background: linear-gradient(180deg, #fdfbf7, #ffffff);
}

.solar-bar-slot {
	display: flex;
	flex: 1 1 0;
	align-items: flex-end;
	justify-content: center;
	box-sizing: border-box;
	height: 100%;
	min-width: 0;
	border-radius: 3px 3px 0 0;
	cursor: pointer;
}

.solar-bar-slot:hover {
	background: rgba(245, 158, 11, 0.1);
}

.solar-bar-slot-active {
	background: rgba(245, 158, 11, 0.18);
}

.solar-bar {
	width: 100%;
	max-width: 9px;
	min-height: 0;
	border-radius: 2px 2px 0 0;
	background: linear-gradient(180deg, #fbbf24, #f59e0b);
	transition: height 0.2s ease;
}

.solar-bar-slot-active .solar-bar {
	background: linear-gradient(180deg, #f97316, #ea580c);
}

.solar-axis {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 6px;
	padding: 4px 2px 0;
	font-size: 9px;
	color: #829ab1;
}

.solar-selected {
	display: flex;
	flex-direction: column;
	gap: 4px;
	margin-top: 4px;
	padding: 9px 10px;
	border-radius: 8px;
	background: #fffaf0;
}

.solar-selected-time {
	font-size: 11px;
	font-weight: 700;
	color: #9a4a00;
}

.solar-selected-line {
	font-size: 10px;
	line-height: 1.5;
	color: #627d98;
	overflow-wrap: anywhere;
}

.solar-footer {
	display: flex;
	flex-direction: column;
	gap: 5px;
	margin-top: 6px;
	padding-top: 11px;
	border-top: 1px solid #e8edf2;
}

.solar-footer-line {
	font-size: 10px;
	line-height: 1.5;
	color: #829ab1;
	overflow-wrap: anywhere;
}

@media screen and (max-width: 560px) {
	.solar-panel {
		top: 8px;
		right: 8px;
		width: calc(100% - 16px);
		max-height: calc(100% - 16px);
		padding: 12px;
	}

	.solar-panel-header {
		margin: -12px -12px 0;
		padding: 12px 12px 10px;
	}

	.solar-stat-grid {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}

	.solar-hero-number {
		font-size: 30px;
	}
}
</style>