/**
 * brand.tsx — 健力宝字标模块（Kyle 指定：之后每一个 Scripting 脚本都带）
 *
 * 位置：抽屉（drawer）最下面；没有抽屉的脚本放设置页/首页最底部，
 * 且固定在滚动区之外，不随内容展开上下浮动。
 * 样式与排班日历抽屉同款：金线 + 菱形 + 鎏金宋体「健 力 宝」
 * + JIANLIBAO + EST. 2026，背后压水印「健」字。
 * 自包含模块：只依赖 scripting，复制到新脚本即可用。
 * 用法：<BrandMark dark={isDark} subColor={次要文字色} />
 */

import { HStack, Text, VStack, ZStack } from "scripting"

export function BrandMark({
  dark,
  subColor,
}: {
  dark: boolean
  subColor?: string
}) {
  const gold = dark ? "#D8B56A" : "#A9822F"
  const goldLine = dark ? "rgba(216,181,106,0.45)" : "rgba(169,130,47,0.45)"
  return (
    <ZStack frame={{ maxWidth: "infinity" }}>
      <Text font={112} fontWeight="bold" fontDesign="serif" foregroundStyle={gold} opacity={0.06} lineLimit={1}>
        健
      </Text>
      <VStack spacing={8} alignment="center" frame={{ maxWidth: "infinity" }} padding={{ top: 18, bottom: 4 }}>
        <HStack spacing={9} alignment="center" frame={{ width: 168 }}>
          <VStack frame={{ width: 66, height: 1 }} background={{ style: goldLine, shape: { type: "rect", cornerRadius: 1 } }} />
          <Text font={9} foregroundStyle={gold} lineLimit={1}>
            ◆
          </Text>
          <VStack frame={{ width: 66, height: 1 }} background={{ style: goldLine, shape: { type: "rect", cornerRadius: 1 } }} />
        </HStack>
        <Text font={40} fontWeight="bold" fontDesign="serif" foregroundStyle={gold} lineLimit={1}>
          健 力 宝
        </Text>
        <Text font={10} fontWeight="medium" foregroundStyle={gold} opacity={0.85} lineLimit={1}>
          J I A N L I B A O
        </Text>
        <Text font={9} foregroundStyle={subColor || (dark ? "rgba(255,255,255,0.55)" : "rgba(23,20,31,0.55)")} lineLimit={1}>
          E S T .  2 0 2 6
        </Text>
      </VStack>
    </ZStack>
  )
}
