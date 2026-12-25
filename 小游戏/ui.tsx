/**
 * ui.tsx — 共享玻璃 UI：背景光晕、顶栏、玻璃卡、主按钮、步进器、选项编辑
 * 玻璃效果用官方 Liquid Glass（glassEffect + UIGlass），卡片再叠一层半透明底保证可读性。
 */

import { HStack, Image, ScrollView, Spacer, Text, TextField, VStack, ZStack } from "scripting"
import { L, Palette } from "./theme"

/**
 * 整面点击层：透明填充铺满父视图，点任何位置都触发。
 * 真机实测 onTapGesture+contentShape 只有文字区域能点，必须靠填充层接点击。
 * 用法：overlay={<HitLayer action={...} radius={26} />}
 */
export function HitLayer({
  action,
  radius = 12,
  width,
  height,
}: {
  action: () => void
  radius?: number
  width?: number
  height?: number
}) {
  // 真机实测：overlay 点击层只撑到父视图子内容大小，子内容只有中间文字/图标时
  // 整块点不动、为空时为零。点击层必须有透明子视图撑满，固定尺寸处再传定死宽高。
  const frame: any =
    width && height
      ? { width, height }
      : height
        ? { maxWidth: "infinity", height }
        : width
          ? { width, maxHeight: "infinity" }
          : { maxWidth: "infinity", maxHeight: "infinity" }
  return (
    <VStack
      frame={frame}
      background={{ style: "rgba(0,0,0,0.001)", shape: { type: "rect", cornerRadius: radius } }}
      onTapGesture={action}
    >
      <Text font={1} foregroundStyle="rgba(0,0,0,0)" lineLimit={1} frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
        ·
      </Text>
    </VStack>
  )
}

/** 全屏背景：底色 + 三团彩色光晕（玻璃折射的来源） */
export function Backdrop({ pal }: { pal: Palette }) {
  return (
    <ZStack frame={{ maxWidth: "infinity", maxHeight: "infinity" }} ignoresSafeArea={true}>
      <VStack
        frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
        background={{
          style: {
            gradient: [
              { color: pal.bgTop, location: 0 },
              { color: pal.bg, location: 0.30 },
            ],
            startPoint: { x: 0.5, y: 0 },
            endPoint: { x: 0.5, y: 1 },
          } as any,
          shape: { type: "rect", cornerRadius: 0 },
        }}
      />
      <VStack frame={{ maxWidth: "infinity", maxHeight: "infinity" }} padding={{ top: -70, leading: -90 }}>
        <HStack frame={{ maxWidth: "infinity" }}>
          <VStack frame={{ width: 260, height: 260 }} background={{ style: pal.glowA, shape: "circle" }} blur={70} />
          <Spacer />
        </HStack>
        <Spacer />
      </VStack>
      <VStack frame={{ maxWidth: "infinity", maxHeight: "infinity" }} padding={{ bottom: -90, trailing: -80 }}>
        <Spacer />
        <HStack frame={{ maxWidth: "infinity" }}>
          <Spacer />
          <VStack frame={{ width: 280, height: 280 }} background={{ style: pal.glowB, shape: "circle" }} blur={80} />
        </HStack>
      </VStack>
      <VStack frame={{ maxWidth: "infinity", maxHeight: "infinity" }} padding={{ top: 320, trailing: -120 }}>
        <HStack frame={{ maxWidth: "infinity" }}>
          <Spacer />
          <VStack frame={{ width: 220, height: 220 }} background={{ style: pal.glowC, shape: "circle" }} blur={75} />
        </HStack>
        <Spacer />
      </VStack>
    </ZStack>
  )
}

/** 顶栏：左玻璃圆钮（齿轮/返回）+ 居中标题 */
export function TopBar({
  pal,
  title,
  leftIcon,
  onLeft,
  rightIcon,
  onRight,
}: {
  pal: Palette
  title: string
  leftIcon: string
  onLeft: () => void
  rightIcon?: string
  onRight?: () => void
}) {
  return (
    <ZStack frame={{ maxWidth: "infinity" }} padding={{ horizontal: 16, top: 6, bottom: 12 }}>
      <Text
        font={21}
        fontWeight="semibold"
        foregroundStyle={pal.text}
        lineLimit={1}
        minScaleFactor={0.75}
        frame={{ maxWidth: "infinity" }}
        multilineTextAlignment="center"
      >
        {title}
      </Text>
      <HStack frame={{ maxWidth: "infinity" }}>
        <VStack
          frame={{ width: 46, height: 46 }}
          background={{ style: pal.card, shape: "circle" }}
          glassEffect={{ glass: UIGlass.regular().interactive(), shape: { type: "rect", cornerRadius: 23 } } as any}
          overlay={<HitLayer action={onLeft} radius={23} width={46} height={46} />}
        >
          <VStack frame={{ width: 46, height: 46 }}><Image systemName={leftIcon} font={20} fontWeight="semibold" foregroundStyle={pal.accent} /></VStack>
        </VStack>
        <Spacer />
        {rightIcon && onRight ? (
          <VStack
            frame={{ width: 46, height: 46 }}
            background={{ style: pal.card, shape: "circle" }}
            glassEffect={{ glass: UIGlass.regular().interactive(), shape: { type: "rect", cornerRadius: 23 } } as any}
            overlay={<HitLayer action={onRight} radius={23} width={46} height={46} />}
          >
            <VStack frame={{ width: 46, height: 46 }}><Image systemName={rightIcon} font={18} fontWeight="semibold" foregroundStyle={pal.accent} /></VStack>
          </VStack>
        ) : null}
      </HStack>
    </ZStack>
  )
}

/** 玩法页外壳：背景 + 顶栏 + 可滚动内容 */
export function Screen({
  pal,
  title,
  onBack,
  children,
}: {
  pal: Palette
  title: string
  onBack: () => void
  children: any
}) {
  return (
    <ZStack frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
      <Backdrop pal={pal} />
      <VStack spacing={0} frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
        <TopBar pal={pal} title={title} leftIcon="chevron.left" onLeft={onBack} />
        <ScrollView scrollIndicator="never" scrollBounceBehavior="basedOnSize">
          <VStack spacing={16} padding={{ horizontal: 18, top: 4, bottom: 28 }} frame={{ maxWidth: "infinity" }}>
            {children}
          </VStack>
        </ScrollView>
      </VStack>
    </ZStack>
  )
}

/** 玻璃卡片 */
export function GlassCard({
  pal,
  children,
  padding = 18,
}: {
  pal: Palette
  children: any
  padding?: number
}) {
  return (
    <VStack
      spacing={12}
      padding={padding}
      frame={{ maxWidth: "infinity" }}
      background={{ style: pal.card, shape: { type: "rect", cornerRadius: 26 } }}
      glassEffect={{ glass: UIGlass.regular(), shape: { type: "rect", cornerRadius: 26 } } as any}
    >
      {children}
    </VStack>
  )
}

/** 主行动按钮（玻璃胶囊 + 强调色） */
export function PrimaryButton({
  pal,
  title,
  action,
  disabled,
}: {
  pal: Palette
  title: string
  action: () => void
  disabled?: boolean
}) {
  // 注意：Text 不能用 frame={{maxWidth:"infinity", height:54}}，真机上按钮会缩成圆（2026-12-26 实测）；
  // 用 padding vertical 撑高、maxWidth 撑宽，胶囊整条宽且整面可点。
  return (
    <VStack
      frame={{ maxWidth: "infinity" }}
      overlay={<HitLayer action={disabled ? () => {} : action} radius={999} />}
        background={{
          style: disabled ? pal.chip : pal.accent,
          shape: { type: "rect", cornerRadius: 999 },
        }}
        glassEffect={
          disabled
            ? undefined
            : ({ glass: UIGlass.regular().interactive().tint(pal.accent), shape: { type: "rect", cornerRadius: 999 } } as any)
        }
        shadow={disabled ? undefined : { color: "rgba(240,123,63,0.35)", radius: 14, x: 0, y: 6 }}
      >
        <Text
          font={17}
          fontWeight="bold"
          foregroundStyle={disabled ? pal.faint : pal.accentText}
          lineLimit={1}
          minScaleFactor={0.8}
          padding={{ vertical: 16 }}
          frame={{ maxWidth: "infinity" }}
          multilineTextAlignment="center"
        >
          {title}
        </Text>
    </VStack>
  )
}

/** 次级小胶囊按钮 */
export function Chip({
  pal,
  title,
  selected,
  action,
}: {
  pal: Palette
  title: string
  selected?: boolean
  action: () => void
}) {
  return (
    <VStack
      padding={{ horizontal: 14 }}
      frame={{ height: 33 }}
      background={{
        style: selected ? pal.accent : pal.chip,
        shape: { type: "rect", cornerRadius: 999 },
      }}
      overlay={<HitLayer action={action} radius={999} height={33} />}
    >
      <Text
        font={14}
        fontWeight="semibold"
        foregroundStyle={selected ? pal.accentText : pal.text}
        lineLimit={1}
        minScaleFactor={0.8}
        frame={{ height: 33 }}
        multilineTextAlignment="center"
      >
        {title}
      </Text>
    </VStack>
  )
}

/** 数字步进器行：标签 − 值 + */
export function StepperRow({
  pal,
  label,
  value,
  min,
  max,
  onChange,
}: {
  pal: Palette
  label: string
  value: number
  min: number
  max: number
  onChange: (v: number) => void
}) {
  const btn = (icon: string, delta: number, enabled: boolean) => (
    <VStack
      frame={{ width: 38, height: 38 }}
      background={{ style: pal.chip, shape: "circle" }}
      overlay={
        <HitLayer
          radius={19}
          width={38}
          height={38}
          action={() => enabled && onChange(Math.max(min, Math.min(max, value + delta)))}
        />
      }
    >
      <VStack frame={{ width: 38, height: 38 }}><Image systemName={icon} font={15} fontWeight="bold" foregroundStyle={enabled ? pal.text : pal.faint} /></VStack>
    </VStack>
  )
  return (
    <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
      <Text font={16} foregroundStyle={pal.text} lineLimit={1}>
        {label}
      </Text>
      <Spacer />
      {btn("minus", -1, value > min)}
      <Text
        font={17}
        fontWeight="bold"
        foregroundStyle={pal.text}
        lineLimit={1}
        frame={{ width: 52 }}
        multilineTextAlignment="center"
      >
        {String(value)}
      </Text>
      {btn("plus", 1, value < max)}
    </HStack>
  )
}

/** 多行选项编辑（每行一个） */
export function OptionsEditor({
  pal,
  label,
  value,
  onChanged,
  prompt,
}: {
  pal: Palette
  label: string
  value: string
  onChanged: (v: string) => void
  prompt: string
}) {
  return (
    <VStack spacing={8} frame={{ maxWidth: "infinity" }} alignment="leading">
      <Text font={14} fontWeight="semibold" foregroundStyle={pal.sub} lineLimit={1}>
        {label}
      </Text>
      <VStack
        padding={{ horizontal: 14, vertical: 10 }}
        frame={{ maxWidth: "infinity" }}
        background={{ style: pal.inputBg, shape: { type: "rect", cornerRadius: 16 } }}
      >
        <TextField title="" value={value} onChanged={onChanged} prompt={prompt} axis="vertical" lineLimit={{ min: 3, max: 7 }} />
      </VStack>
    </VStack>
  )
}

/** 结果横幅 */
export function ResultBanner({ pal, text, sub }: { pal: Palette; text: string; sub?: string }) {
  if (!text) return null
  return (
    <VStack spacing={4} padding={{ horizontal: 16, vertical: 14 }} frame={{ maxWidth: "infinity" }}
      background={{ style: pal.chip, shape: { type: "rect", cornerRadius: 18 } }}>
      <Text font={24} fontWeight="bold" foregroundStyle={pal.text} multilineTextAlignment="center" frame={{ maxWidth: "infinity" }}>
        {text}
      </Text>
      {sub ? (
        <Text font={13} foregroundStyle={pal.sub} multilineTextAlignment="center" frame={{ maxWidth: "infinity" }}>
          {sub}
        </Text>
      ) : null}
    </VStack>
  )
}

export function Hint({ pal, text }: { pal: Palette; text: string }) {
  if (!text) return null
  return (
    <Text font={13} foregroundStyle={pal.sub} multilineTextAlignment="center" frame={{ maxWidth: "infinity" }}>
      {text}
    </Text>
  )
}

export type { L }
