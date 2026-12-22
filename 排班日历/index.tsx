/**
 * index.tsx — 脚本入口：全屏呈现排班日历页面
 */

import { Navigation, Script } from "scripting"
import CalendarPage from "./page"

async function run() {
  await Navigation.present(<CalendarPage />)
  Script.exit()
}

run()
