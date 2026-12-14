<template>
	<view v-if="visible" class="historical-weather-panel" @click.stop>
		<view class="historical-panel-header">
			<view class="historical-panel-heading">
				<text class="historical-panel-source">数据来源：Open-Meteo Historical Weather API · IFS 9 km</text>
				<text class="historical-panel-title">点位历史天气</text>
				<text class="historical-panel-location">{{ coordinateLabel }}</text>
			</view>
			<view class="historical-panel-close" @click="emit('close')">×</view>
		</view>

		<view class="historical-date-controls">
			<view class="historical-date-field">
				<text class="historical-date-label">开始日期</text>
				<picker
					mode="date"
					:value="startDate"
					:start="minDate"
					:end="today"
					@change="emitDateChange('startDate', $event)"
				>
					<view class="historical-date-picker">{{ startDate }}</view>
				</picker>
			</view>
			<view class="historical-date-field">
				<text class="historical-date-label">结束日期</text>
				<picker
					mode="date"
					:value="endDate"
					:start="minDate"
					:end="today"
					@change="emitDateChange('endDate', $event)"
				>
					<view class="historical-date-picker">{{ endDate }}</view>
				</picker>
			</view>
			<button
				class="historical-query-button"
				:disabled="loading || Boolean(rangeError)"
				@click="emit('query')"
			>
				{{ loading ? '查询中…' : '查询' }}
			</button>
		</view>
		<text v-if="rangeError" class="historical-range-error">{{ rangeError }}</text>

		<view v-if="loading" class="historical-panel-message">正在查询历史天气…</view>
		<view v-else-if="error" class="historical-panel-message historical-panel-error">{{ error }}</view>
		<view v-else-if="weather">
			<text class="historical-data-note">
				IFS 模型历史数据，并非地面站实测 · 约每 6 小时更新 · 时区 {{ weather.timezone || '—' }} · 日期范围最多 31 天
			</text>

			<view v-if="days.length" class="historical-section">
				<view class="historical-section-heading">
					<text class="historical-section-title">逐日摘要</text>
					<text class="historical-section-note">选择日期查看该日逐小时变化</text>
				</view>
				<view class="historical-day-list">
					<view
						v-for="day in days"
						:key="day.date"
						class="historical-day"
						:class="{ active: selectedDate === day.date }"
						@click="selectedDate = day.date"
					>
						<view class="historical-day-date">{{ day.date }}</view>
						<view class="historical-day-stats">
							<text>气温 {{ formatValue(day.temperatureMin, '°C') }} ~ {{ formatValue(day.temperatureMax, '°C') }}</text>
							<text>均温 {{ formatValue(day.temperatureMean, '°C') }}</text>
							<text>降水 {{ formatValue(day.precipitation, ' mm') }} · 雨 {{ formatValue(day.rain, ' mm') }} · 雪 {{ formatValue(day.snowfall, ' cm') }}</text>
							<text>最大风速 {{ formatValue(day.windSpeedMax, ' km/h') }} · 阵风 {{ formatValue(day.windGustsMax, ' km/h') }}</text>
							<text>日照 {{ formatDuration(day.sunshineDuration) }} · 降水 {{ formatValue(day.precipitationHours, ' 小时') }}</text>
						</view>
					</view>
				</view>
			</view>

			<view v-if="selectedDayHours.length" class="historical-section">
				<view class="historical-section-heading">
					<text class="historical-section-title">{{ selectedDate }} 逐小时变化</text>
					<text class="historical-section-note">IFS 9 km · {{ hourlyUnit }}</text>
				</view>
				<view class="historical-chart-metrics">
					<button
						v-for="metric in chartMetrics"
						:key="metric.key"
						class="historical-metric-button"
						:class="{ active: selectedMetric === metric.key }"
						@click="selectedMetric = metric.key"
					>
						{{ metric.label }}
					</button>
				</view>
				<view class="historical-chart">
					<view
						v-for="(point, index) in chartPoints"
						:key="point.time"
						class="historical-chart-column"
						:title="formatChartTitle(point)"
					>
						<text class="historical-chart-value">{{ formatValue(point.value, '') }}</text>
						<view class="historical-chart-track">
							<view
								class="historical-chart-bar"
								:class="{ temperature: selectedMetric === 'temperature' }"
								:style="{ height: `${point.height}%` }"
							></view>
						</view>
						<text class="historical-chart-time">{{ index % 6 === 0 ? point.time.slice(11, 16) : '' }}</text>
					</view>
				</view>
				<view class="historical-hourly-list">
					<view v-for="hour in selectedDayHours" :key="hour.time" class="historical-hour-row">
						<text>{{ hour.time.slice(11, 16) }}</text>
						<text>气温 {{ formatValue(hour.temperature, '°C') }}</text>
						<text>降水 {{ formatValue(hour.precipitation, ' mm') }}</text>
						<text>风速 {{ formatValue(hour.windSpeed, ' km/h') }}</text>
					</view>
				</view>
			</view>
			<text v-else class="historical-panel-message">所选日期暂无逐小时数据</text>
		</view>
	</view>
</template>

<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({
	visible: { type: Boolean, default: false },
	loading: { type: Boolean, default: false },
	error: { type: String, default: '' },
	weather: { type: Object, default: null },
	coordinateLabel: { type: String, default: '' },
	startDate: { type: String, required: true },
	endDate: { type: String, required: true }
})
const emit = defineEmits(['close', 'query', 'update-date'])

const MAX_RANGE_DAYS = 31
const minDate = '2017-01-01'
const today = formatDate(new Date())
const selectedDate = ref('')
const selectedMetric = ref('temperature')
const chartMetrics = [
	{ key: 'temperature', label: '气温', unit: '°C' },
	{ key: 'precipitation', label: '降水', unit: 'mm' },
	{ key: 'windSpeed', label: '风速', unit: 'km/h' }
]

const days = computed(() => (props.weather && Array.isArray(props.weather.days) ? props.weather.days : []))
const hours = computed(() => (props.weather && Array.isArray(props.weather.hours) ? props.weather.hours : []))
const rangeError = computed(() => {
	if (!props.startDate || !props.endDate) {
		return '请选择开始和结束日期'
	}
	if (props.startDate < minDate || props.endDate > today) {
		return 'IFS 历史数据日期须在 2017 年至今'
	}
	if (props.startDate > props.endDate) {
		return '开始日期不能晚于结束日期'
	}
	const start = new Date(`${props.startDate}T00:00:00Z`)
	const end = new Date(`${props.endDate}T00:00:00Z`)
	const dayCount = Math.round((end - start) / 86400000) + 1
	return dayCount > MAX_RANGE_DAYS ? '单次最多查询 31 天' : ''
})

watch(days, (value) => {
	if (!value.some((day) => day.date === selectedDate.value)) {
		selectedDate.value = value.length ? value[0].date : ''
	}
}, { immediate: true })

const selectedDayHours = computed(() => (
	hours.value.filter((hour) => typeof hour.time === 'string' && hour.time.startsWith(selectedDate.value))
))
const activeMetric = computed(() => chartMetrics.find((metric) => metric.key === selectedMetric.value) || chartMetrics[0])
const hourlyUnit = computed(() => activeMetric.value.unit)
const chartPoints = computed(() => {
	const values = selectedDayHours.value.map((hour) => hour[selectedMetric.value])
	const validValues = values.filter((value) => typeof value === 'number' && Number.isFinite(value))
	const minimum = selectedMetric.value === 'temperature' && validValues.length ? Math.min(...validValues) : 0
	const maximum = validValues.length ? Math.max(...validValues) : 0
	const span = maximum - minimum
	return selectedDayHours.value.map((hour) => {
		const value = hour[selectedMetric.value]
		const height = typeof value !== 'number' || !Number.isFinite(value)
			? 0
			: span === 0
				? (selectedMetric === 'temperature' ? 55 : 0)
				: Math.max(4, 12 + ((value - minimum) / span) * 78)
		return { time: hour.time, value, height }
	})
})

function emitDateChange(field, event) {
	emit('update-date', { field, value: event.detail.value })
}

function formatValue(value, unit = '') {
	if (typeof value !== 'number' || !Number.isFinite(value)) {
		return '—'
	}
	const formatted = Number.isInteger(value) ? String(value) : value.toFixed(1)
	return `${formatted}${unit}`
}

function formatDuration(seconds) {
	if (typeof seconds !== 'number' || !Number.isFinite(seconds)) {
		return '—'
	}
	const hoursValue = seconds / 3600
	return `${Number.isInteger(hoursValue) ? hoursValue : hoursValue.toFixed(1)} 小时`
}

function formatChartTitle(point) {
	return `${point.time} · ${formatValue(point.value, ` ${hourlyUnit.value}`)}`
}

function formatDate(date) {
	const year = date.getFullYear()
	const month = String(date.getMonth() + 1).padStart(2, '0')
	const day = String(date.getDate()).padStart(2, '0')
	return `${year}-${month}-${day}`
}
</script>

<style>
.historical-weather-panel {
	position: absolute;
	z-index: 9;
	top: 12px;
	right: 12px;
	box-sizing: border-box;
	width: min(660px, calc(100% - 24px));
	max-height: calc(100% - 24px);
	overflow-y: auto;
	padding: 14px;
	border: 1px solid rgba(24, 49, 83, 0.14);
	border-radius: 14px;
	background: rgba(255, 255, 255, 0.98);
	box-shadow: 0 12px 32px rgba(24, 49, 83, 0.24);
}

.historical-panel-header {
	position: sticky;
	top: -14px;
	z-index: 2;
	display: flex;
	align-items: flex-start;
	justify-content: space-between;
	gap: 12px;
	margin: -14px -14px 0;
	padding: 14px;
	border-bottom: 1px solid #e8edf2;
	background: rgba(255, 255, 255, 0.98);
}

.historical-panel-heading {
	display: flex;
	flex-direction: column;
	gap: 3px;
	min-width: 0;
}

.historical-panel-source,
.historical-panel-location,
.historical-section-note,
.historical-date-label {
	font-size: 10px;
	color: #829ab1;
}

.historical-panel-title {
	font-size: 16px;
	font-weight: 700;
	color: #243b53;
}

.historical-panel-location {
	overflow-wrap: anywhere;
}

.historical-panel-close {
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

.historical-date-controls {
	display: flex;
	align-items: flex-end;
	gap: 8px;
	margin-top: 12px;
}

.historical-date-field {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: 5px;
	min-width: 0;
}

.historical-date-picker {
	padding: 8px;
	border: 1px solid #d9e2ec;
	border-radius: 7px;
	color: #243b53;
	font-size: 12px;
}

.historical-query-button {
	flex: none;
	min-width: 66px;
	height: 34px;
	margin: 0;
	padding: 0 12px;
	border-radius: 7px;
	background: #1677ff;
	color: white;
	font-size: 12px;
	line-height: 34px;
}

.historical-query-button[disabled] {
	opacity: 0.5;
}

.historical-range-error,
.historical-panel-error {
	color: #b42318;
}

.historical-range-error {
	display: block;
	margin-top: 6px;
	font-size: 11px;
}

.historical-panel-message {
	display: block;
	padding: 24px 4px;
	font-size: 12px;
	color: #52606d;
}

.historical-data-note {
	display: block;
	margin-top: 12px;
	padding: 8px;
	border-radius: 7px;
	background: #f2f6fa;
	color: #627d98;
	font-size: 10px;
	line-height: 1.5;
}

.historical-section {
	margin-top: 14px;
}

.historical-section-heading {
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	gap: 8px;
	margin-bottom: 8px;
}

.historical-section-title {
	font-size: 12px;
	font-weight: 700;
	color: #243b53;
}

.historical-day-list {
	display: flex;
	flex-direction: column;
	gap: 6px;
}

.historical-day {
	display: grid;
	grid-template-columns: 76px minmax(0, 1fr);
	gap: 8px;
	padding: 9px;
	border: 1px solid #e8edf2;
	border-radius: 8px;
	background: #fff;
	cursor: pointer;
}

.historical-day.active {
	border-color: #1677ff;
	background: #f5f9ff;
}

.historical-day-date {
	font-size: 11px;
	font-weight: 700;
	color: #243b53;
}

.historical-day-stats {
	display: flex;
	flex-direction: column;
	gap: 4px;
	color: #52606d;
	font-size: 10px;
	line-height: 1.4;
}

.historical-chart-metrics {
	display: flex;
	gap: 6px;
	margin: 7px 0;
}

.historical-metric-button {
	min-width: 0;
	height: 28px;
	margin: 0;
	padding: 0 10px;
	border: 1px solid #d9e2ec;
	border-radius: 14px;
	background: #fff;
	color: #52606d;
	font-size: 10px;
	line-height: 26px;
}

.historical-metric-button.active {
	border-color: #1677ff;
	background: #eff6ff;
	color: #1677ff;
}

.historical-chart {
	display: flex;
	align-items: stretch;
	gap: 2px;
	height: 142px;
	padding: 8px 4px 0;
	border-bottom: 1px solid #d9e2ec;
	background: repeating-linear-gradient(to bottom, #fff 0, #fff 34px, #edf1f5 35px);
}

.historical-chart-column {
	display: flex;
	flex: 1;
	flex-direction: column;
	align-items: center;
	justify-content: flex-end;
	min-width: 0;
}

.historical-chart-value {
	height: 13px;
	overflow: hidden;
	color: #627d98;
	font-size: 8px;
	line-height: 12px;
	white-space: nowrap;
}

.historical-chart-track {
	display: flex;
	align-items: flex-end;
	justify-content: center;
	width: 100%;
	height: 98px;
}

.historical-chart-bar {
	width: min(12px, 72%);
	min-height: 2px;
	border-radius: 3px 3px 0 0;
	background: #36a3eb;
}

.historical-chart-bar.temperature {
	background: #f28c45;
}

.historical-chart-time {
	height: 17px;
	color: #829ab1;
	font-size: 8px;
	line-height: 15px;
}

.historical-hourly-list {
	max-height: 180px;
	overflow-y: auto;
	margin-top: 8px;
	border: 1px solid #e8edf2;
	border-radius: 7px;
}

.historical-hour-row {
	display: grid;
	grid-template-columns: 48px repeat(3, minmax(0, 1fr));
	gap: 4px;
	padding: 6px;
	border-bottom: 1px solid #edf1f5;
	color: #52606d;
	font-size: 9px;
}

.historical-hour-row:last-child {
	border-bottom: 0;
}

@media screen and (max-width: 560px) {
	.historical-weather-panel {
		top: 8px;
		right: 8px;
		width: calc(100% - 16px);
		max-height: calc(100% - 16px);
		padding: 11px;
	}

	.historical-panel-header {
		top: -11px;
		margin: -11px -11px 0;
		padding: 11px;
	}

	.historical-day {
		grid-template-columns: 66px minmax(0, 1fr);
	}
}
</style>
