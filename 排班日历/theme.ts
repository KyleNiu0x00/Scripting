/**
 * theme.ts — 排班日历配色
 *
 * 全部用 DynamicShapeStyle（{ light, dark }），系统切换深浅色时自动跟随，
 * 页面与小组件共用同一份配色。
 */

import type { Color, DynamicShapeStyle } from "scripting"

function dyn(light: Color, dark: Color): DynamicShapeStyle {
  return { light, dark }
}

export const C = {
  /** 页面背景：深色为近黑渐变（同参考图），浅色为浅灰蓝渐变 */
  pageBg: {
    light: { colors: ["#EEF1F7", "#E3E8F1"], startPoint: "top", endPoint: "bottom" },
    dark: { colors: ["#060608", "#191A20"], startPoint: "top", endPoint: "bottom" },
  } as DynamicShapeStyle,

  /** 卡片 / 面板底色 */
  card: dyn("#FFFFFF", "#1C1C1E"),
  /** 底部面板底色 */
  panel: dyn("#FFFFFF", "#161618"),

  /** 正文 / 标题 */
  text: dyn("#1C1C1E", "#F2F2F7"),
  /** 次要文字（农历、星期） */
  textSub: dyn("#8A8A8E", "#98989F"),
  /** 非本月日期 */
  textDim: dyn("#C2C2C7", "#55555B"),

  /** 周末表头（日 / 六） */
  weekend: dyn("#E8794F", "#FF8A62"),
  /** 节气 / 节日高亮 */
  lunarHi: dyn("#E0603C", "#FF7F5C"),

  /** 今日高亮 */
  todayBg: dyn("rgba(58,168,162,0.14)", "rgba(69,184,177,0.20)"),
  todayBorder: dyn("rgba(58,168,162,0.60)", "rgba(69,184,177,0.70)"),

  /** 编辑模式下选中的日期 */
  selectedBg: dyn("rgba(58,168,162,0.20)", "rgba(69,184,177,0.26)"),
  selectedBorder: dyn("#3AA8A2", "#4FC2BA"),

  /** 小组件月份水印 */
  watermark: dyn("rgba(0,0,0,0.055)", "rgba(255,255,255,0.065)"),

  /** 次要按钮（周期轮班 / 更多） */
  softBtnBg: dyn("rgba(232,121,79,0.14)", "rgba(255,138,98,0.18)"),
  softBtnText: dyn("#D06A3E", "#FF9A70"),
  plainBtnBg: dyn("rgba(0,0,0,0.05)", "rgba(255,255,255,0.08)"),
  plainBtnText: dyn("#3A3A3C", "#D1D1D6"),

  /** 顶部栏图标 */
  headerIcon: dyn("#1C1C1E", "#F2F2F7"),
  headerSub: dyn("rgba(28,28,30,0.62)", "rgba(242,242,247,0.62)"),

  /** 分隔线 */
  separator: dyn("rgba(0,0,0,0.06)", "rgba(255,255,255,0.08)"),

  /** 鎏金点缀（抽屉字标 / 年份 / 金线）：浅色深金保可读，深色亮金显奢华 */
  gold: dyn("#A9822F", "#D8B56A"),
  goldSoftBg: dyn("rgba(169,130,47,0.16)", "rgba(216,181,106,0.20)"),
  /** 抽屉月份格底色（实色，上一版半透明底几乎看不见） */
  drawerCell: dyn("#FFFFFF", "#232428"),
  goldLine: dyn("rgba(169,130,47,0.55)", "rgba(216,181,106,0.55)"),

  /** 月份抽屉底色：浅色暖象牙、深色近黑带一点暖意，与金字标成套 */
  drawerBg: {
    light: { colors: ["#FFFDF6", "#F6EFDD"], startPoint: "top", endPoint: "bottom" },
    dark: { colors: ["#171B1A", "#0A0C0D"], startPoint: "top", endPoint: "bottom" },
  } as DynamicShapeStyle,
}
