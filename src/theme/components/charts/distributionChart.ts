/**
 * 分布图共用的 ECharts 环形图配置
 * -------------------------------------------------------------
 * 端点 / 模型 / 分组三张图的环形图只差「tooltip 外观」：
 *   · plain：端点图用，透明底 + 自定义 HTML 样式；
 *   · boxed：模型 / 分组图用，深色浮层 + 边框。
 * 其余（半径、禁用标签、hover 强调、模糊、扇区颜色）逐字相同，收成一份。
 */
import { escapeHtml, formatCost, formatTokens } from './distributionFormat'
import { sideTooltipPosition } from './positionTooltip'
import type { ChartTokens } from './useChartTokens'

export type DonutTooltipVariant = 'plain' | 'boxed'

export interface DonutOptionInput {
  labels: string[]
  values: number[]
  colors: string[]
  asCost: boolean
  tokens: ChartTokens
  variant: DonutTooltipVariant
  animated: boolean
}

function tooltipHtml(title: string, color: string, value: number, total: number, asCost: boolean, variant: DonutTooltipVariant): string {
  const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : '0.0'
  const formatted = asCost ? `$${formatCost(value)}` : formatTokens(value)
  const container = variant === 'boxed' ? 'chart-echarts-body' : 'chart-echarts-tip'
  return [
    `<div class="${container}">`,
    `<p class="chart-echarts-tip__title">${escapeHtml(title)}</p>`,
    '<div class="chart-echarts-tip__row">',
    `<span class="chart-echarts-tip__dot" style="background:${color}"></span>`,
    `<span>${escapeHtml(formatted)} (${percentage}%)</span>`,
    '</div>',
    '</div>',
  ].join('')
}

export function buildDonutOption(input: DonutOptionInput) {
  const { labels, values, colors, asCost, tokens, variant, animated } = input
  const total = values.reduce((sum, value) => sum + value, 0)
  const formatter = (params: any) =>
    tooltipHtml(String(params.name ?? ''), String(params.color ?? tokens.brand), Number(params.value) || 0, total, asCost, variant)

  const tooltip = variant === 'boxed'
    ? {
        trigger: 'item',
        triggerOn: 'mousemove|click',
        appendToBody: false,
        confine: false,
        position: sideTooltipPosition,
        className: 'chart-echarts-tooltip',
        backgroundColor: tokens.ink,
        borderColor: tokens.border,
        borderWidth: 1,
        padding: 9,
        borderRadius: 8,
        textStyle: { color: tokens.bg, fontSize: 12 },
        extraCssText: 'box-shadow:var(--st-shadow-2);max-width:calc(100vw - 40px);white-space:normal;',
        formatter,
      }
    : {
        trigger: 'item',
        triggerOn: 'mousemove|click',
        appendToBody: false,
        position: sideTooltipPosition,
        className: 'chart-echarts-tooltip',
        backgroundColor: 'transparent',
        borderWidth: 0,
        padding: 0,
        extraCssText: 'box-shadow:none;padding:0;background:transparent;max-width:calc(100vw - 40px);white-space:normal;',
        formatter,
      }

  return {
    animation: animated,
    color: colors,
    tooltip,
    series: [
      {
        type: 'pie',
        radius: ['54%', '82%'],
        center: ['50%', '50%'],
        avoidLabelOverlap: false,
        label: { show: false },
        labelLine: { show: false },
        emphasis: { scale: true, scaleSize: 8, focus: 'self' },
        blur: { itemStyle: { opacity: 0.45 } },
        data: labels.map((name, index) => ({ name, value: values[index], itemStyle: { color: colors[index] } })),
      },
    ],
  }
}
