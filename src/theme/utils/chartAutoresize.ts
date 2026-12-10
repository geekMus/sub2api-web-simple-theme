/**
 * ECharts 的 autoresize 配置（所有图表共用）。
 *
 * 背景：侧栏收起/展开有 360ms 的宽度过渡，期间内容区宽度每帧都在变。
 * ECharts 的 autoresize 内部用 ResizeObserver + 默认 100ms 节流，
 * 一次过渡会重算 4 次以上；使用记录页有 4 个图表，实测单次切换产生
 * 50~70ms 长任务（表现为掉帧）。
 *
 * 把节流放宽到超过过渡时长后：
 *   - 过渡期间只触发一次（节流的前导执行）；
 *   - 过渡结束后补一次（echarts 的 throttle 保证尾部执行）——
 *     所以图表最终尺寸仍然是准的，只是延后到动画结束。
 *
 * 若将来 --cc-rail-duration 变了，这个值要一起调整（取「过渡时长 + 余量」）。
 */
export const CHART_AUTORESIZE = { throttle: 340 } as const
