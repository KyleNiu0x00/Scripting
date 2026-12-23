/**
 * index.tsx — 脚本入口：全屏呈现排班日历页面
 */

import { Navigation, Script } from "scripting"
import CalendarPage from "./page"

async function run() {
  // 打开脚本前先申请文件读写权限（备份导出 / 还原选文件要用），
  // 已授权或已拒绝过的不再重复弹窗；申请失败也不挡页面打开
  try {
    await Script.requestAccess(["fileSystem"])
  } catch {}
  await Navigation.present(<CalendarPage />)
  Script.exit()
}

run()
