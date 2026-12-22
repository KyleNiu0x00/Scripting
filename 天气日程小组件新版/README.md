# 天气日程小组件新版

把天气、日程、农历和空气质量塞进一张中号桌面小组件的 Scripting 脚本（彩云版最终版）。白天纯白、夜间深蓝，跟随系统外观，和桌面其他白色小组件成套。

![版本](https://img.shields.io/badge/version-1.3.4-blue) ![平台](https://img.shields.io/badge/platform-iOS%20Scripting-black)

## 预览图

<!-- 预览图待补 -->

## 导入

[点击安装 Scripting 脚本](https://scripting.fun/import_scripts?urls=%5B%22https%3A%2F%2Fgithub.com%2FKyleNiu0x00%2FScripting%2Freleases%2Fdownload%2Flatest%2Fweather-calendar-new.scripting%22%5D)

## 特色

- **最终版 UI**：布局经多轮真机截图迭代定版，平衡透气、底部不裁切，日程标题在前、时间在后
- **日夜双色**：白天纯白底近黑字、夜间深蓝底白字，跟随系统外观；天气图标彩色化
- **数据不造假**：缓存标注过期、缺失显示缺失，不拿旧数据冒充实时
- **Key 只存本地**：彩云/百度 Key 在脚本设置里本地填写，不内置、不上传
- 需要多数据源（中国天气/和风/Open-Meteo）请用同仓库的「天气日程小组件数据版」

## 主要功能

- 实时天气：天气现象、体感温度、湿度、降水提示
- 逐小时预报：现在 + 未来 4 个整点
- 未来三天预报：图标 + 高低温
- 空气质量：AQI 徽标（数值 + 等级）
- 日程：近期日历事件（标题在前、时间在后），无日程时显示一言
- 日期：公历 + 农历 + 第几周
- 天气预警 / 降水提醒：底部通栏显示
- 定位：区县 + 精确地址（百度逆地理编码）

## 设置

在 Scripting 里打开脚本进入设置页：

| 设置项 | 说明 |
| --- | --- |
| 彩云天气 Key | 必填，本地保存 |
| 百度 AK | 精确地址逆地理编码，本地保存 |
| 锁定坐标 | 可选，固定显示某地天气 |

## 说明

- 本版为彩云单数据源定版，不再迭代新功能；新功能在「天气日程小组件数据版」
- 首次运行需授权定位与日历权限

## 开源许可

本脚本采用 [PolyForm Noncommercial License 1.0.0](LICENSE)：任何人可复制、修改和分发，但**不能商用**。

## 作者

KyleNiu · https://github.com/KyleNiu0x00
