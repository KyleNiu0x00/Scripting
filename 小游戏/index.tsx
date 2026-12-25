/**
 * index.tsx — 小游戏入口：全屏呈现
 */

import { Navigation, Script } from "scripting"
import App from "./app"

async function run() {
  // 打开时申请文件权限：最高分/纪录保存到文稿目录要用
  try {
    await Script.requestAccess(["fileSystem"])
  } catch {}
  await Navigation.present(<App />)
  Script.exit()
}

run()
