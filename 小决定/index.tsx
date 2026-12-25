/**
 * index.tsx — 小决定入口：全屏呈现
 */

import { Navigation, Script } from "scripting"
import App from "./app"

async function run() {
  // 打开时申请文件权限：自定义选项保存到文稿目录要用（Kyle 指定）
  try {
    await Script.requestAccess(["fileSystem"])
  } catch {}
  await Navigation.present({ element: <App />, modalPresentationStyle: "fullScreen" })
  Script.exit()
}

run()
