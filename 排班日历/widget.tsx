/**
 * widget.tsx — 小组件入口
 * 每天 00:05 自动刷新一次（跨天 / 跨月都会更新）；页面里改排班时也会主动 reloadAll。
 */

import { Widget } from "scripting"
import { ShiftCalendarWidget } from "./widget_view"

const now = new Date()
const next = new Date(now.getTime() + 24 * 3600 * 1000)
const refreshAfter = new Date(next.getFullYear(), next.getMonth(), next.getDate(), 0, 5)

Widget.present(<ShiftCalendarWidget />, {
  reloadPolicy: { policy: "after", date: refreshAfter },
})
