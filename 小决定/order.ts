/**
 * order.ts — 首页卡片长按排序 / 置顶的纯逻辑
 * order 为完整显示顺序；pinned 为置顶 id 列表，恒为 order 的前缀。
 * 置顶：移到最前；取消置顶：落到置顶区之后第一位。
 * 移动时置顶卡只能在置顶区内动，未置顶卡不能挤进置顶区。
 */

export function normalizeOrder(saved: any, allIds: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  if (Array.isArray(saved)) {
    for (const id of saved) {
      if (typeof id === "string" && allIds.includes(id) && !seen.has(id)) {
        seen.add(id)
        out.push(id)
      }
    }
  }
  for (const id of allIds) if (!seen.has(id)) out.push(id)
  return out
}

export function normalizePinned(saved: any, order: string[]): string[] {
  if (!Array.isArray(saved)) return []
  const pinned = saved.filter((id) => typeof id === "string" && order.includes(id))
  // 只保留与 order 前缀一致的置顶，脏数据自动修复
  const out: string[] = []
  for (const id of order) {
    if (pinned.includes(id)) out.push(id)
    else break
  }
  return out
}

export function togglePin(
  order: string[],
  pinned: string[],
  id: string,
): { order: string[]; pinned: string[] } {
  if (pinned.includes(id)) {
    const nextPinned = pinned.filter((x) => x !== id)
    const rest = order.filter((x) => x !== id)
    const nextOrder = [...rest.slice(0, nextPinned.length), id, ...rest.slice(nextPinned.length)]
    return { order: nextOrder, pinned: nextPinned }
  }
  return { order: [id, ...order.filter((x) => x !== id)], pinned: [id, ...pinned] }
}

function clampTarget(pinned: string[], id: string, target: number, length: number): number {
  if (pinned.includes(id)) return Math.max(0, Math.min(pinned.length - 1, target))
  return Math.max(pinned.length, Math.min(length - 1, target))
}

export function moveTo(
  order: string[],
  pinned: string[],
  id: string,
  targetId: string,
): string[] {
  const from = order.indexOf(id)
  const rawTarget = order.indexOf(targetId)
  if (from < 0 || rawTarget < 0 || from === rawTarget) return order
  const target = clampTarget(pinned, id, rawTarget, order.length)
  const next = order.filter((x) => x !== id)
  next.splice(target, 0, id)
  return next
}

export function moveStep(
  order: string[],
  pinned: string[],
  id: string,
  delta: number,
): string[] {
  const from = order.indexOf(id)
  if (from < 0) return order
  const target = clampTarget(pinned, id, from + delta, order.length)
  if (target === from) return order
  const next = order.filter((x) => x !== id)
  next.splice(target, 0, id)
  return next
}
