/**
 * index.tsx — 小游戏入口：全屏呈现（Kyle 指定）
 * Navigation.present 默认是 pageSheet 卡片，必须显式 modalPresentationStyle: "fullScreen"；
 * 关闭只能点主界面右上角 ✕（Kyle 指定），不配边缘滑动退出。
 */

import { Navigation, Script } from "scripting"
import App from "./app"

async function run() {
  // 打开时申请文件权限：最高分/纪录保存到文稿目录要用
  try {
    await Script.requestAccess(["fileSystem"])
  } catch {}
  try {
    await Navigation.present({
      element: <App />,
      modalPresentationStyle: "fullScreen",
    })
  } finally {
    Script.exit()
  }
}

run()
