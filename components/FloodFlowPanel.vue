<template>
	<view v-if="visible" class="flood-panel" @click.stop>
		<view class="flood-panel-header">
			<view class="flood-panel-heading">
				<text class="flood-panel-source">数据来源：Open-Meteo Flood API · GloFAS 河流流量模型</text>
				<text class="flood-panel-title">河流洪水流量</text>
				<text class="flood-panel-location">{{ coordinateLabel }}</text>
			</view>
			<view class="flood-panel-close" @click="emit('close')">×</view>
		</view>

		<view v-if="loading" class="flood-panel-message">正在加载河流流量预报…</view>
		<view v-else-if="error" class="flood-panel-message flood-panel-error">{{ error }}</view>
		<view v-else-if="flood">
			<view class="flood-hero">
				<view class="flood-hero-value">
					<text class="flood-hero-number">{{ heroValue }}</text>
					<text class="flood-hero-unit">{{ unit }}</text>
				</view>
				<view class="flood-hero-meta">
					<text class="flood-hero-title">
						{{ heroDay ? `${formatDate(heroDay.date)} 预报流量` : '暂无预报数据' }}
					</text>
					<text class="flood-hero-sub">{{ heroRangeLabel }}</text>
					<text class="flood-hero-note">数值为 GloFAS 河流流量模型日均流量，并非实测水文站数据</text>
				</view>
			</view>

			<view class="flood-stat-grid">
				<view v-for="stat in summaryStats" :key="stat.label" class="flood-stat-card">
					<text class="flood-stat-label">{{ stat.label }}</text>
					<text class="flood-stat-value">{{ stat.value }}</text>
				</view>
			</view>

			<view class="flood-section">
				<view class="flood-section-heading">
					<text class="flood-section-title">逐日流量预报</text>
					<text class="flood-section-note">单位 {{ unit }}</text>
				</view>
				<view class="flood-day-list">
					<view v-for="(day, index) in days" :key="day.date" class="flood-day">
						<view class="flood-day-head">
							<text class="flood-day-date">
								{{ index === 0 ? '今日 · ' : '' }}{{ formatDate(day.date) }}
							</text>
							<text class="flood-day-value">{{ formatValue(day.discharge) }}</text>
						</view>
						<view class="flood-day-track">
							<view class="flood-day-bar" :style="{ width: `${barWidth(day.discharge)}%` }"></view>
						</view>
						<text class="flood-day-detail">
							平均 {{ formatValue(day.mean) }} · 最低 {{ formatValue(day.min) }} · 最高 {{ formatValue(day.max) }}
						</text>
					</view>
				</view>
			</view>

			<view class="flood-footer">
				<text class="flood-footer-line">模型坐标（WGS-84 / EPSG:4326）　{{ modelCoordinateLabel }}</text>
				<text class="flood-footer-line">
					时区　{{ flood.timezone || 'GMT' }} · 未来 {{ days.length }} 天预报
				</text>
				<text class="flood-footer-line">
					河流流量由全球水文模型反演与预报，仅供防汛参考；实际水情请以当地水文部门发布为准。
				</text>
			</view>
		</view>
	</view>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
	visible: { type: Boolean, default: false },
	loading: { type: Boolean, default: false },
	error: { type: String, default: '' },
	flood: { type: Object, default: null },
	coordinateLabel: { type: String, default: '' }
})
const emit = defineEmits(['close'])

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

const days = computed(() => (props.flood && Array.isArray(props.flood.days) ? props.flood.days : []))
const unit = computed(() => (props.flood && props.flood.unit) || 'm³/s')
const heroDay = computed(() => days.value[0] || null)
const heroValue = computed(() => formatValue(heroDay.value ? heroDay.value.discharge : null))
const heroRangeLabel = computed(() => {
	if (!days.value.length) {
		return '暂无预报日期'
	}
	const first = days.value[0]
	const last = days.value[days.value.length - 1]
	if (!first || !last || first.date === last.date) {
		return `预报日期 ${first ? first.date : '—'}`
	}
	return `预报日期 ${first.date} ~ ${last.date}`
})

const maxDischarge = computed(() => {
	let max = null
	for (const day of days.value) {
		const value = day.discharge
		if (typeof value === 'number' && Number.isFinite(value)) {
			max = max === null ? value : Math.max(max, value)
		}
	}
	return max
})

const summaryStats = computed(() => [
	{ label: '最高流量', value: formatValue(extremeValue('max')) },
	{ label: '平均流量', value: formatValue(averageValue('mean')) },
	{ label: '最低流量', value: formatValue(extremeValue('min')) }
])

const modelCoordinateLabel = computed(() => {
	if (!props.flood) {
		return '—'
	}
	const latitude = props.flood.latitude
	const longitude = props.flood.longitude
	if (typeof latitude !== 'number' || typeof longitude !== 'number') {
		return '—'
	}
	return `${longitude.toFixed(4)}, ${latitude.toFixed(4)}`
})

function collectValues(key) {
	const values = []
	for (const day of days.value) {
		const value = day[key]
		if (typeof value === 'number' && Number.isFinite(value)) {
			values.push(value)
		}
	}
	return values
}

function extremeValue(key) {
	const values = collectValues(key)
	if (!values.length) {
		return null
	}
	return key === 'min' ? Math.min(...values) : Math.max(...values)
}

function averageValue(key) {
	const values = collectValues(key)
	if (!values.length) {
		return null
	}
	return values.reduce((sum, value) => sum + value, 0) / values.length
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

function formatDate(dateText) {
	if (typeof dateText !== 'string' || dateText === '') {
		return '—'
	}
	const date = new Date(`${dateText}T00:00:00Z`)
	if (Number.isNaN(date.getTime())) {
		return dateText
	}
	const month = String(date.getUTCMonth() + 1).padStart(2, '0')
	const day = String(date.getUTCDate()).padStart(2, '0')
	return `${month}-${day} ${WEEKDAYS[date.getUTCDay()]}`
}

function barWidth(value) {
	if (typeof value !== 'number' || !Number.isFinite(value) || maxDischarge.value === null || maxDischarge.value <= 0) {
		return 2
	}
	return Math.max(2, Math.min(100, (value / maxDischarge.value) * 100))
}
</script>

<style>
.flood-panel {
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

.flood-panel-header {
	display: flex;
	align-items: flex-start;
	justify-content: space-between;
	gap: 12px;
	margin: -16px -16px 0;
	padding: 16px 16px 12px;
	border-bottom: 1px solid #e8edf2;
	background: rgba(255, 255, 255, 0.98);
}

.flood-panel-heading {
	display: flex;
	flex-direction: column;
	gap: 3px;
	min-width: 0;
}

.flood-panel-source {
	font-size: 11px;
	color: #829ab1;
}

.flood-panel-title {
	font-size: 16px;
	font-weight: 700;
	color: #243b53;
}

.flood-panel-location {
	overflow-wrap: anywhere;
	font-size: 12px;
	color: #627d98;
}

.flood-panel-close {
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

.flood-panel-close:hover {
	background: #e8edf2;
	color: #243b53;
}

.flood-panel-message {
	padding: 24px 4px;
	font-size: 13px;
	color: #52606d;
}

.flood-panel-error {
	color: #b42318;
}

.flood-hero {
	display: flex;
	align-items: center;
	gap: 14px;
	margin-top: 14px;
	padding: 12px 14px;
	border-left: 4px solid #1677ff;
	border-radius: 10px;
	background: #f7f9fb;
}

.flood-hero-value {
	display: flex;
	flex: none;
	flex-direction: column;
	align-items: center;
	min-width: 84px;
}

.flood-hero-number {
	font-size: 34px;
	font-weight: 700;
	line-height: 1.05;
	color: #124a9e;
	overflow-wrap: anywhere;
	text-align: center;
}

.flood-hero-unit {
	font-size: 11px;
	color: #829ab1;
}

.flood-hero-meta {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: 5px;
	min-width: 0;
}

.flood-hero-title {
	font-size: 13px;
	font-weight: 700;
	color: #243b53;
}

.flood-hero-sub {
	font-size: 11px;
	color: #627d98;
}

.flood-hero-note {
	font-size: 10px;
	line-height: 1.5;
	color: #829ab1;
}

.flood-stat-grid {
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	gap: 8px;
	margin-top: 12px;
}

.flood-stat-card {
	display: flex;
	flex-direction: column;
	gap: 4px;
	min-width: 0;
	padding: 10px 11px;
	border-radius: 10px;
	background: #f7f9fb;
}

.flood-stat-label {
	font-size: 11px;
	color: #627d98;
}

.flood-stat-value {
	overflow-wrap: anywhere;
	font-size: 14px;
	font-weight: 700;
	color: #243b53;
}

.flood-section {
	margin-top: 14px;
	padding-top: 12px;
	border-top: 1px solid #e8edf2;
}

.flood-section-heading {
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	gap: 8px;
	margin-bottom: 9px;
}

.flood-section-title {
	font-size: 12px;
	font-weight: 700;
	letter-spacing: 0.02em;
	color: #52606d;
}

.flood-section-note {
	font-size: 10px;
	color: #829ab1;
}

.flood-day-list {
	display: flex;
	flex-direction: column;
	gap: 9px;
}

.flood-day {
	display: flex;
	flex-direction: column;
	gap: 4px;
}

.flood-day-head {
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	gap: 8px;
}

.flood-day-date {
	font-size: 12px;
	font-weight: 600;
	color: #243b53;
}

.flood-day-value {
	font-size: 13px;
	font-weight: 700;
	color: #124a9e;
}

.flood-day-track {
	height: 6px;
	border-radius: 999px;
	background: #eef2f6;
	overflow: hidden;
}

.flood-day-bar {
	height: 100%;
	border-radius: 999px;
	background: linear-gradient(90deg, #69a8ff, #1677ff);
	transition: width 0.2s ease;
}

.flood-day-detail {
	font-size: 10px;
	color: #829ab1;
}

.flood-footer {
	display: flex;
	flex-direction: column;
	gap: 5px;
	margin-top: 14px;
	padding-top: 11px;
	border-top: 1px solid #e8edf2;
}

.flood-footer-line {
	font-size: 10px;
	line-height: 1.5;
	color: #829ab1;
	overflow-wrap: anywhere;
}

@media screen and (max-width: 560px) {
	.flood-panel {
		top: 8px;
		right: 8px;
		width: calc(100% - 16px);
		max-height: calc(100% - 16px);
		padding: 12px;
	}

	.flood-panel-header {
		margin: -12px -12px 0;
		padding: 12px 12px 10px;
	}

	.flood-hero-number {
		font-size: 30px;
	}
}
</style>