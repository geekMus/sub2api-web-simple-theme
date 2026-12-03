/**
 * overlayscrollbars 主题实例工厂 —— 全站滚动条统一入口。
 *
 * 视觉颜色由 src/styles/scrollbar.css 的 .os-scrollbar CSS 变量控制（跟随暗色主题），
 * 这里只负责行为参数（可见性、自动隐藏、拖拽）。注意：对象必须保持引用稳定，
 * overlayscrollbars-vue 会对 options 做深度 watch，不要在模板里写对象字面量。
 */
import type { PartialOptions } from 'overlayscrollbars'

export const osScrollbarOptions: PartialOptions = {
  scrollbars: {
    theme: 'os-theme-custom',
    visibility: 'auto',
    /* 常亮：只要内容溢出就一直显示滚动条，不随鼠标移动消失，便于发现与拖拽 */
    autoHide: 'never',
    autoHideDelay: 600,
    dragScroll: true,
    clickScroll: true,
    pointers: ['mouse', 'pen', 'touch'],
  },
  overflow: {
    x: 'scroll',
    y: 'scroll',
  },
}
