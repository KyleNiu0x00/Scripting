// widget.tsx（中国电信 / CT）
// 模块分类 · Widget 渲染入口（业务层）
// 模块分类 · 设计要点
// - 职责：拉数据 + 转成统一 CarrierData，然后交给 WidgetRoot 渲染
// - 缓存：本地“固定单文件”存业务数据（ct_data.json），Storage 仅存 meta（updatedAt/keyFp/fileName/baseDir）
// - 隔离：cacheScopeKey -> fingerprint 绑定（支持 allowStaleOnKeyMismatch 复用）
// - 模式：auto / cache_only / network_only / cache_disabled（对齐 cacheSection）
// - 日志：启动 1 行 + 配置消费 1 行 + 缓存策略/决策 1~2 行 + Logo 1 行 + 渲染完成 1 行
// - 稳定性：meta 解析容错、错误信息可读、网络失败可兜底旧缓存（由 telecomApi 注入 __cacheMeta）

import { Widget, Text, WidgetReloadPolicy } from "scripting"

import { WidgetRoot, type CarrierData } from "./shared/carrier/widgetRoot"
import { nowHHMM } from "./shared/carrier/utils/carrierUtils"
import { pickUiSettings } from "./shared/carrier/ui"

import {
  SETTINGS_KEY,
  DATA_CACHE_KEY,
  LOGO_URL,
  LOGO_CACHE_KEY,
  loadChinaTelecomSettings,
  resolveRefreshInterval,
  type ChinaTelecomSettings,
} from "./settings"

import { safeGetObject, safeSetObject } from "./shared/utils/storage"
import { readJsonFromSingleFile, writeJsonToSingleFileAtomic, getCachedImagePath } from "./shared/utils/fileCache"
import { kv, errToString, srcLabel } from "./shared/utils/widgetKit"

import { queryImportantData } from "./telecomApi"

// =====================================================================
// 模块分类 · 单文件缓存（业务聚合数据）
// =====================================================================
type TelecomBoxMeta = {
  balanceRevision?: number
  updatedAt: number
  keyFp: string
  dataFileName: string
  baseDir: "documents" | "library" | "temporary"
}

const CT_DATA_FILE = "ct_data.json"
const CT_DATA_BAK = "ct_data.bak.json"

function fingerprint(raw: string): string {
  const s = String(raw ?? "")
  let hash = 5381
  for (let i = 0; i < s.length; i++) hash = ((hash << 5) + hash) ^ s.charCodeAt(i)
  return `djb2:${(hash >>> 0).toString(36)}`
}

function toMin(ms: number) {
  return Math.round(ms / 60000)
}

function isWithin(ms: number, now: number, ts: number): boolean {
  return now - ts <= ms
}

function computeTtlMs(settings: ChinaTelecomSettings): number {
  const cfg = settings.cache
  const refreshMs = Math.max(5, settings.refreshInterval || 180) * 60 * 1000
  if (cfg.ttlPolicy === "fixed") return Math.max(1, Number(cfg.ttlMinutesFixed) || 0) * 60 * 1000
  return Math.max(4 * 60 * 60 * 1000, refreshMs)
}

function boundKeyFromSettings(settings: ChinaTelecomSettings): string {
  const k = String((settings as any)?.cacheScopeKey || "").trim()
  return k ? k : SETTINGS_KEY
}

function readTelecomCache(boundKey: string, allowKeyMismatch: boolean): { meta: TelecomBoxMeta; data: CarrierData; keyMatched: boolean } | null {
  const meta = safeGetObject<TelecomBoxMeta | null>(DATA_CACHE_KEY, null)
  if (!meta || meta.balanceRevision !== 2) return null

  if (typeof meta.updatedAt !== "number" || !Number.isFinite(meta.updatedAt)) return null
  if (typeof meta.dataFileName !== "string" || !meta.dataFileName) return null
  if (meta.baseDir !== "documents" && meta.baseDir !== "library" && meta.baseDir !== "temporary") return null
  if (typeof meta.keyFp !== "string" || !meta.keyFp) return null

  const wantFp = fingerprint(boundKey)
  const keyMatched = meta.keyFp === wantFp
  if (!keyMatched && !allowKeyMismatch) return null

  const hit = readJsonFromSingleFile<CarrierData>({
    dataFileName: meta.dataFileName,
    baseDir: meta.baseDir,
    backupFileName: CT_DATA_BAK,
  })

  if (!hit?.data) return null
  return { meta, data: hit.data, keyMatched }
}

function writeTelecomCache(boundKey: string, data: CarrierData): number {
  const ok = writeJsonToSingleFileAtomic({
    dataFileName: CT_DATA_FILE,
    backupFileName: CT_DATA_BAK,
    baseDir: "documents",
    data,
  })
  if (!ok) throw new Error("writeJsonToSingleFileAtomic failed")

  const now = Date.now()
  const meta: TelecomBoxMeta = {
    balanceRevision: 2,
    updatedAt: now,
    keyFp: fingerprint(boundKey),
    dataFileName: CT_DATA_FILE,
    baseDir: "documents",
  }
  safeSetObject(DATA_CACHE_KEY, meta)
  return now
}

// =====================================================================
// 模块分类 · 数值/格式工具
// =====================================================================
function safeN(v: any): number {
  const n = typeof v === "number" ? v : parseFloat(v ?? "0")
  return Number.isFinite(n) ? n : 0
}

function formatFlowMB(mb: number): { balance: string; unit: "MB" | "GB" } {
  if (!Number.isFinite(mb) || mb <= 0) return { balance: "0", unit: "MB" }
  if (mb >= 1024) return { balance: (mb / 1024).toFixed(2), unit: "GB" }
  return { balance: Math.floor(mb).toString(), unit: "MB" }
}

// =====================================================================
// 模块分类 · 转成统一 CarrierData
// =====================================================================
function convertToCarrierData(raw: any): CarrierData {
  // queryImportantData() 返回 data（并注入 __cacheMeta）；这里做一层兼容
  const d = raw?.responseData?.data ?? raw
  if (!d) throw new Error("电信：API 数据为空")

  // ===== 话费 =====
  const idx = d?.balanceInfo?.indexBalanceDataInfo
  let remainFee = safeN(idx?.balance)
  // 欠费时 indexBalanceDataInfo.balance 可能被接口钳为 0，
  // 在 balanceInfo 里递归找欠费/负数金额字段，余额是多少显示多少
  if (remainFee === 0 && d?.balanceInfo) {
    const found: number[] = []
    const walk = (v: any, key: string) => {
      if (v == null) return
      if (typeof v === "object") {
        for (const k of Object.keys(v)) walk(v[k], k)
        return
      }
      const n = typeof v === "number" ? v : parseFloat(String(v))
      if (!Number.isFinite(n) || n === 0) return
      const lk = key.toLowerCase()
      if (n < 0 || /arrear|owe|debt|欠/.test(lk)) found.push(n)
    }
    walk(d.balanceInfo, "")
    const neg = found.find((n) => n < 0)
    if (neg != null) remainFee = neg
    else if (found.length > 0) remainFee = -Math.abs(found[0])
  }

  // ===== 语音 =====
  const voiceInfo = d?.voiceInfo || {}
  
  // 排障日志：如果你发现语音还是没排除，可以在控制台看这句日志，把输出发给我
  console.log("🔍 [CT] voiceInfo raw =", JSON.stringify(voiceInfo))

  function parseVoiceStrToMin(str?: string | null): number {
    if (!str) return 0
    const s = String(str).trim()
    if (!s) return 0
    const match = s.match(/(\d+(?:\.\d+)?)/)
    if (match) {
      const num = parseFloat(match[1])
      return Number.isFinite(num) ? num : 0
    }
    return 0
  }

  let voiceRemain = 0
  let voiceUsed = 0
  let voiceTotal = 0

  // 动态寻找可能的语音明细列表 (不依赖具体的字段名，只要包含标题和分钟数的数组)
  let voiceList: any[] = []
  for (const key of Object.keys(voiceInfo)) {
    const val = voiceInfo[key]
    if (Array.isArray(val) && val.length > 0) {
      if (val.some((x: any) => x.title && (String(x.title).includes('分钟') || String(x.title).includes('语音') || String(x.title).includes('通话')))) {
        voiceList = val
        break
      }
    }
  }
  
  // 有些接口把列表直接挂在根节点
  if (voiceList.length === 0 && Array.isArray(d?.voiceList)) {
    voiceList = d.voiceList
  }

  // 过滤词：排除互拨、专用、省内
  const EXCLUDE_KEYWORDS = ["互拨", "专用", "省内"]

  if (voiceList.length > 0) {
    for (const item of voiceList) {
      const title = String(item?.title || "") + String(item?.subTitle || "")
      
      // 跳过互拨、专用语音等
      if (EXCLUDE_KEYWORDS.some((k) => title.includes(k))) continue

      const usedMin = parseVoiceStrToMin(item?.leftTitleHh)
      let remainMin = parseVoiceStrToMin(item?.rightTitleHh)
      
      // 尝试从 rightTitleEnd 获取总容量算剩余（预防缺少剩余字段）
      if (remainMin === 0) {
        const totalFromEnd = parseVoiceStrToMin(item?.rightTitleEnd)
        if (totalFromEnd > 0) {
          remainMin = Math.max(0, totalFromEnd - usedMin)
        }
      }

      voiceUsed += usedMin
      voiceRemain += remainMin
    }
    voiceTotal = voiceRemain + voiceUsed
  }

  // 如果通过明细列表没解析出数据（可能该接口不含明细），则回退到默认的汇总数据
  if (voiceTotal === 0 && voiceRemain === 0 && voiceUsed === 0) {
    const v = voiceInfo?.voiceDataInfo
    voiceRemain = safeN(v?.balance)
    voiceUsed = safeN(v?.used)
    const voiceTotalRaw = safeN(v?.total)
    voiceTotal = voiceTotalRaw > 0 ? voiceTotalRaw : voiceRemain + voiceUsed
  }

  // ===== 流量（通用/定向）=====
  const flowInfo = d?.flowInfo || {}
  const commonFlow = flowInfo?.commonFlow
  const specialAmount = flowInfo?.specialAmount
  const flowList: any[] = Array.isArray(flowInfo?.flowList) ? flowInfo.flowList : []

  function parseFlowStrToMB(str?: string | null): number {
    if (!str) return 0
    const s = String(str).trim()
    if (!s) return 0
    
    const match = s.match(/(\d+(?:\.\d+)?)\s*(GB|G|MB|M|KB|K)/i)
    if (match) {
      const num = parseFloat(match[1])
      if (!Number.isFinite(num)) return 0
      const unit = match[2].toUpperCase()
      if (unit.startsWith("G")) return num * 1024
      if (unit.startsWith("M")) return num
      if (unit.startsWith("K")) return num / 1024
    }
    const num = parseFloat(s)
    return Number.isFinite(num) ? num : 0
  }

  type FlowAgg = { remainMB: number; usedMB: number }
  const DIR_KEYWORDS = ["专用", "定向", "专属"]
  const listCommon: FlowAgg = { remainMB: 0, usedMB: 0 }
  const listDir: FlowAgg = { remainMB: 0, usedMB: 0 }

  for (const item of flowList) {
    const title = String(item?.title || "")
    const usedMB = parseFlowStrToMB(item?.leftTitleHh)
    let remainMB = parseFlowStrToMB(item?.rightTitleHh)
    
    if (remainMB === 0) {
      const totalFromEnd = parseFlowStrToMB(item?.rightTitleEnd)
      const totalFromRightTitle = parseFlowStrToMB(item?.rightTitle)
      const totalMB = Math.max(totalFromEnd, totalFromRightTitle)
      if (totalMB > 0) {
        remainMB = Math.max(0, totalMB - usedMB)
      }
    }

    if (usedMB <= 0 && remainMB <= 0) continue

    if (DIR_KEYWORDS.some((k) => title.includes(k))) {
      listDir.usedMB += usedMB
      listDir.remainMB += remainMB
    } else {
      listCommon.usedMB += usedMB
      listCommon.remainMB += remainMB
    }
  }

  const bytesCommon: FlowAgg = {
    remainMB: safeN(commonFlow?.balance) / 1024,
    usedMB: safeN(commonFlow?.used) / 1024,
  }
  const bytesDir: FlowAgg = {
    remainMB: safeN(specialAmount?.balance) / 1024,
    usedMB: safeN(specialAmount?.used) / 1024,
  }

  function pickFlow(list: FlowAgg, bytes: FlowAgg): FlowAgg {
    const listHas = list.remainMB > 0 || list.usedMB > 0
    const bytesHas = bytes.remainMB > 0 || bytes.usedMB > 0
    if (!listHas && !bytesHas) return { remainMB: 0, usedMB: 0 }
    if (!listHas) return bytes
    if (!bytesHas) return list
    if (bytes.remainMB > list.remainMB) return bytes
    return list
  }

  const commonAgg = pickFlow(listCommon, bytesCommon)
  const dirAgg = pickFlow(listDir, bytesDir)

  let commonRemainMB = commonAgg.remainMB
  let commonUsedMB = commonAgg.usedMB
  let dirRemainMB = dirAgg.remainMB
  let dirUsedMB = dirAgg.usedMB

  if (commonRemainMB === 0 && commonUsedMB === 0 && (dirRemainMB > 0 || dirUsedMB > 0)) {
    commonRemainMB = dirRemainMB
    commonUsedMB = dirUsedMB
    dirRemainMB = 0
    dirUsedMB = 0
  }

  const commonTotalMB = commonRemainMB + commonUsedMB
  const dirTotalMB = dirRemainMB + dirUsedMB
  const commonFmt = formatFlowMB(commonRemainMB)
  const dirFmt = formatFlowMB(dirRemainMB)

  return {
    fee: { title: "当前话费", balance: remainFee.toFixed(2), unit: "元" },
    flow: {
      title: "通用流量",
      balance: commonFmt.balance,
      unit: commonFmt.unit,
      used: commonUsedMB,
      total: commonTotalMB,
    },
    otherFlow:
      dirTotalMB > 0
        ? { title: "定向流量", balance: dirFmt.balance, unit: dirFmt.unit, used: dirUsedMB, total: dirTotalMB }
        : undefined,
    voice: {
      title: "剩余语音",
      balance: voiceRemain.toFixed(0),
      unit: "分钟",
      used: voiceUsed,
      total: voiceTotal,
    },
    updateTime: nowHHMM(),
  }
}

// =====================================================================
// 模块分类 · 主渲染入口
// =====================================================================
async function render() {
  const t0 = Date.now()

  const settings = loadChinaTelecomSettings()
  const ui = pickUiSettings(settings)

  const refreshInterval = resolveRefreshInterval((settings as any)?.refreshInterval, 180)
  const nextUpdate = new Date(Date.now() + refreshInterval * 60 * 1000)
  const reloadPolicy: WidgetReloadPolicy = { policy: "after", date: nextUpdate }

  const forceRefresh = settings.cache?.mode === "network_only"
  const ttlMs = computeTtlMs(settings)

  const boundKey = boundKeyFromSettings(settings)
  const boundKeyShort = fingerprint(boundKey).slice(0, 12)

  const allowKeyMismatch = settings.cache.allowStaleOnKeyMismatch !== false

  console.log(`🚀 组件启动 | carrier=CT | refresh=${refreshInterval}m`)
  console.log(
    `⚙️ 配置读取 | ${kv({
      cacheEnabled: settings.cache.enabled ? "Y" : "N",
      cacheMode: settings.cache.mode,
      ttlPolicy: settings.cache.ttlPolicy,
      ttlFixed: settings.cache.ttlMinutesFixed,
      allowStale: settings.cache.allowStaleOnError ? "Y" : "N",
      maxStale: settings.cache.maxStaleMinutes,
      allowKeyMismatch: allowKeyMismatch ? "Y" : "N",
      force: forceRefresh ? "Y" : "N",
      boundKey: boundKeyShort,
    })}`,
  )

  const hit = settings.cache.enabled ? readTelecomCache(boundKey, allowKeyMismatch) : null
  const meta = hit?.meta ?? null
  const cached = hit?.data ?? null

  const cacheAgeMin = meta?.updatedAt ? toMin(Date.now() - meta.updatedAt) : undefined
  const keyMatched = hit ? hit.keyMatched : undefined
  const fresh = !!meta?.updatedAt && isWithin(ttlMs, Date.now(), meta.updatedAt)

  console.log(
    `🧠 缓存策略：` +
    `启用=${settings.cache.enabled ? "Y" : "N"}` +
    `｜模式=${settings.cache.mode}` +
    `｜TTL=${toMin(ttlMs)}分钟` +
    `｜兜底=${settings.cache.allowStaleOnError ? "允许" : "禁止"}` +
    `｜最大陈旧=${Math.max(1, settings.cache.maxStaleMinutes)}分钟` +
    `｜刷新=${refreshInterval}分钟` +
    `｜强制刷新=${forceRefresh ? "是" : "否"}` +
    `｜当前缓存=${cacheAgeMin == null ? "-" : `${cacheAgeMin}分钟`}` +
    `｜keyMatched=${keyMatched === undefined ? "-" : keyMatched ? "Y" : "N"}` +
    `｜boundKey=${boundKeyShort}`,
  )

  let cachedData: CarrierData | null = null
  let decision = "none"

  if (settings.cache.enabled === false) {
    decision = "cache_disabled(read_off)"
  } else if (settings.cache.mode === "cache_only") {
    if (cached) {
      cachedData = cached
      decision = keyMatched ? "cache_only -> hit" : "cache_only -> hit(key_mismatch_reuse)"
    } else {
      decision = "cache_only -> miss"
    }
  } else if (settings.cache.mode !== "network_only") {
    if (cached && fresh && !forceRefresh) {
      cachedData = cached
      decision = keyMatched ? "auto -> cache_fresh" : "auto -> cache_fresh(key_mismatch_reuse)"
    } else {
      decision = forceRefresh ? "auto -> force_refresh" : "auto -> need_network"
    }
  } else {
    decision = "network_only -> need_network"
  }

  const logoPath = await getCachedImagePath({
    url: LOGO_URL,
    cacheKey: LOGO_CACHE_KEY,
    filePrefix: "ct_logo",
    fileExt: "png",
    baseDir: "documents",
  })

  console.log(
    logoPath
      ? `🖼️ Logo：local_ok · path=${logoPath}`
      : `🖼️ Logo：miss/timeout · continue_render`,
  )

  if (cachedData) {
    console.log(`🧠 缓存决策：${decision} | age=${cacheAgeMin ?? "-"}min`)
    const tag = fresh ? "缓存" : "缓存(旧)"
    const dataForRender: CarrierData = { ...cachedData, updateTime: `${nowHHMM()}·${tag}` }

    console.log(
      `✅ 渲染完成 | run=${nowHHMM()} | src=${srcLabel("local", true)} | cost=${Date.now() - t0}ms | decision=${decision}`,
    )

    Widget.present(<WidgetRoot data={dataForRender} ui={ui} logoPath={logoPath} />, reloadPolicy)
    return
  }

  if (settings.cache.enabled !== false && settings.cache.mode === "cache_only") {
    console.warn("⚠️ 缓存决策：cache_only -> miss（无可用缓存）")
    Widget.present(<Text>⚠️ 无可用缓存（cache_only）</Text>, reloadPolicy)
    return
  }

  try {
    const raw = await queryImportantData(forceRefresh)

    if (!raw) {
      if (settings.cache.enabled && settings.cache.allowStaleOnError && cached && meta?.updatedAt) {
        const maxStaleMs = Math.max(1, settings.cache.maxStaleMinutes) * 60 * 1000
        const within = isWithin(maxStaleMs, Date.now(), meta.updatedAt)

        console.warn(
          `🧠 缓存决策：网络失败 → ${within ? "启用兜底缓存" : "兜底失败(过期)"} | age=${cacheAgeMin ?? "-"}min | maxStale=${toMin(maxStaleMs)}min`,
        )

        if (within) {
          const dataForRender: CarrierData = { ...cached, updateTime: `${nowHHMM()}·兜底缓存` }
          console.log(
            `✅ 渲染完成 | run=${nowHHMM()} | src=${srcLabel("local", true)} | cost=${Date.now() - t0}ms | decision=stale_fallback`,
          )
          Widget.present(<WidgetRoot data={dataForRender} ui={ui} logoPath={logoPath} />, reloadPolicy)
          return
        }
      }

      Widget.present(<Text>获取数据失败，请检查账号/密码或网络。</Text>, reloadPolicy)
      return
    }

    const meta2 = (raw as any)?.__cacheMeta
    if (meta2) {
      console.log(
        `🧠 CT API meta：${kv({
          fromCache: meta2.fromCache ? "Y" : "N",
          mode: meta2.mode ?? "-",
          fetchedAt: typeof meta2.fetchedAt === "number" ? meta2.fetchedAt : "-",
          cacheUpdatedAt: typeof meta2.cacheUpdatedAt === "number" ? meta2.cacheUpdatedAt : "-",
          decision: meta2.decision ?? "-",
        })}`,
      )
    }

    const mergedData = convertToCarrierData(raw)

    try {
      const cacheUpdatedAt = writeTelecomCache(boundKey, mergedData)
      console.log(
        `💾 写缓存成功 | updatedAt=${cacheUpdatedAt} | boundKey=${fingerprint(boundKey).slice(0, 12)}`,
      )
    } catch (e) {
      console.warn(`⚠️ 写缓存异常 | ${errToString(e)}`)
    }

    console.log(
      `✅ 渲染完成 | run=${nowHHMM()} | src=${srcLabel(meta2?.fromCache ? "local" : "network", !!meta2?.fromCache)} | cost=${Date.now() - t0}ms | decision=network_ok`,
    )

    Widget.present(<WidgetRoot data={mergedData} ui={ui} logoPath={logoPath} />, reloadPolicy)
  } catch (e) {
    const msg = errToString(e)
    console.warn(`⛔️ 电信渲染异常 | ${msg}`)
    Widget.present(<Text>⚠️ {msg}</Text>, reloadPolicy)
  }
}

render()