/**
 * drawer.tsx — 左侧月份抽屉（1–12 月）
 *
 * 1.2.0 重做：上一版按钮被压缩成一小团、底色几乎看不见。
 * 这版全部用固定宽度排版（抽屉 276 / 内容 236 / 月份格 113），
 * 月份格是「月名 + 已排天数」的横排小卡，当前月鎏金描边；
 * 下半部留白内嵌「健力宝」鎏金宋体字标。点遮罩或选月份即关闭。
 */

import { Button, HStack, Image, RoundedRectangle, Spacer, Text, VStack, ZStack } from "scripting"

import { C } from "./theme"

const MONTH_CN = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二"]
const INNER_W = 236
const CELL_W = 113

function MonthButton({
  month,
  count,
  current,
  onPick,
}: {
  month: number
  count: number
  current: boolean
  onPick: (month: number) => void
}) {
  return (
    <Button action={() => onPick(month)}>
      <HStack
        spacing={4}
        alignment="center"
        frame={{ width: CELL_W, height: 48 }}
        padding={{ horizontal: 13 }}
        background={{
          style: current ? C.goldSoftBg : C.drawerCell,
          shape: { type: "rect", cornerRadius: 13 },
        }}
        overlay={
          current
            ? <RoundedRectangle cornerRadius={13} stroke={{ shapeStyle: C.gold, strokeStyle: { lineWidth: 1.3 } }} />
            : undefined
        }
      >
        <Text
          font={17}
          fontWeight="semibold"
          fontDesign="serif"
          foregroundStyle={current ? C.gold : C.text}
          lineLimit={1}
        >
          {`${MONTH_CN[month]}月`}
        </Text>
        <Spacer minLength={2} />
        <Text font={11} foregroundStyle={current ? C.gold : C.textSub} lineLimit={1}>
          {count > 0 ? `${count}天` : "—"}
        </Text>
      </HStack>
    </Button>
  )
}

/** 抽屉底部字标：金线 + 菱形 + 健力宝 + 英文小字，背后压水印字 */
function BrandMark() {
  return (
    <ZStack frame={{ width: INNER_W }}>
      <Text font={112} fontWeight="bold" fontDesign="serif" foregroundStyle={C.gold} opacity={0.06} lineLimit={1}>
        健
      </Text>

      <VStack spacing={8} alignment="center" frame={{ width: INNER_W }} padding={{ top: 18, bottom: 4 }}>
        <HStack spacing={9} alignment="center" frame={{ width: 168 }}>
          <VStack frame={{ width: 66, height: 1 }} background={{ style: C.goldLine, shape: { type: "rect", cornerRadius: 1 } }} />
          <Text font={9} foregroundStyle={C.gold} lineLimit={1}>◆</Text>
          <VStack frame={{ width: 66, height: 1 }} background={{ style: C.goldLine, shape: { type: "rect", cornerRadius: 1 } }} />
        </HStack>

        <Text font={40} fontWeight="bold" fontDesign="serif" foregroundStyle={C.gold} lineLimit={1}>
          健 力 宝
        </Text>

        <Text font={10} fontWeight="medium" foregroundStyle={C.gold} opacity={0.85} lineLimit={1}>
          J I A N L I B A O
        </Text>
        <Text font={9} foregroundStyle={C.textSub} lineLimit={1}>
          E S T .  2 0 2 6
        </Text>
      </VStack>
    </ZStack>
  )
}

function BackupButton({ icon, label, danger, action }: { icon: string; label: string; danger?: boolean; action: () => void }) {
  return (
    <Button action={action}>
      <HStack
        spacing={5}
        alignment="center"
        frame={{ width: CELL_W, height: 40 }}
        background={{ style: danger ? C.goldSoftBg : C.drawerCell, shape: { type: "rect", cornerRadius: 12 } }}
        overlay={danger ? <RoundedRectangle cornerRadius={12} stroke={{ shapeStyle: C.gold, strokeStyle: { lineWidth: 1.2 } }} /> : undefined}
      >
        <Spacer minLength={0} />
        <Image systemName={icon} font={13} fontWeight="semibold" foregroundStyle={C.gold} />
        <Text font={13} fontWeight="semibold" foregroundStyle={C.text} lineLimit={1}>{label}</Text>
        <Spacer minLength={0} />
      </HStack>
    </Button>
  )
}

export function MonthDrawer({
  year, month, counts, onPick, onClose, onBackup, onRestore, backupStatus, confirmRestore,
}: {
  year: number
  month: number
  counts: number[]
  onPick: (month: number) => void
  onClose: () => void
  onBackup: () => void
  onRestore: () => void
  backupStatus: string
  confirmRestore: boolean
}) {
  const rows: number[][] = []
  for (let i = 0; i < 12; i += 2) rows.push([i, i + 1])

  return (
    <ZStack frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
      {/* 遮罩：点任意空白关闭 */}
      <VStack
        frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
        background={{ style: "rgba(0,0,0,0.45)", shape: { type: "rect", cornerRadius: 0 } }}
        ignoresSafeArea={true}
        onTapGesture={onClose}
      />

      <HStack spacing={0} frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
        <VStack
          spacing={0}
          alignment="center"
          frame={{ width: 276, maxHeight: "infinity" }}
          padding={{ horizontal: 20, top: 16, bottom: 24 }}
          background={{ style: C.drawerBg, shape: { type: "rect", cornerRadius: 0 } }}
        >
          <VStack spacing={6} alignment="leading" frame={{ width: INNER_W }}>
            <Text font={11} fontWeight="bold" foregroundStyle={C.gold} lineLimit={1}>
              {`${year} · SHIFT CALENDAR`}
            </Text>
            <Text font={27} fontWeight="bold" fontDesign="serif" foregroundStyle={C.text} lineLimit={1}>
              选择月份
            </Text>
            <VStack
              frame={{ width: 44, height: 2 }}
              background={{ style: C.gold, shape: { type: "rect", cornerRadius: 1 } }}
            />
          </VStack>

          <VStack spacing={10} frame={{ width: INNER_W }} padding={{ top: 20 }}>
            {rows.map((row) => (
              <HStack key={row[0]} spacing={10} frame={{ width: INNER_W }}>
                {row.map((m) => (
                  <MonthButton key={m} month={m} count={counts[m] ?? 0} current={m === month} onPick={onPick} />
                ))}
              </HStack>
            ))}
          </VStack>

          {/* 备份 / 还原 JSON 文件 */}
          <VStack spacing={8} frame={{ width: INNER_W }} padding={{ top: 18 }}>
            <HStack spacing={10} frame={{ width: INNER_W }}>
              <BackupButton icon="square.and.arrow.up" label="备份排班" action={onBackup} />
              <BackupButton icon="square.and.arrow.down" label={confirmRestore ? "确认还原" : "还原排班"} danger={confirmRestore} action={onRestore} />
            </HStack>
            {backupStatus ? (
              <Text font={11} foregroundStyle={C.textSub} multilineTextAlignment="center" lineLimit={2}>{backupStatus}</Text>
            ) : null}
          </VStack>

          {/* 下方留白 → 内嵌字标 */}
          <Spacer minLength={16} />
          <BrandMark />
        </VStack>

        <Spacer minLength={0} />
      </HStack>
    </ZStack>
  )
}
