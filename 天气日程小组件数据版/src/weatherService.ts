import { cacheEntry, cacheGet, cacheSet, type WidgetConfig } from "./config"

export interface HourlyTempItem {
  datetime: string
  value: number
}

export interface HourlyRainItem {
  datetime: string
  value: number
}

export interface DailyTempItem {
  date: string
  max: number
  min: number
}

export interface DailySkyconItem {
  date: string
  value: string
}

export interface AstroItem {
  date: string
  sunrise: { time: string }
  sunset: { time: string }
}

export interface CaiyunAlertItem {
  title: string
  description?: string
}

export interface CaiyunResponse {
  status?: string
  server_time?: number
  _fetchedAt?: number
  _stale?: boolean
  _attribution?: string
  result?: {
    alert?: {
      content?: CaiyunAlertItem[]
    }
    realtime?: {
      temperature: number
      apparent_temperature?: number
      humidity?: number
      skycon: string
      precipitation?: {
        local?: { intensity?: number }
        nearest?: { distance?: number; intensity?: number }
      }
      life_index?: {
        comfort?: {
          index: number
          desc: string
        }
      }
      air_quality?: {
        aqi?: {
          chn: number
          usa: number
        }
        description?: {
          chn: string
          usa?: string
        }
      }
    }
    minutely?: {
      probability?: number[]
    }
    hourly?: {
      temperature?: HourlyTempItem[]
      precipitation?: HourlyRainItem[]
      skycon?: { datetime: string; value: string }[]
    }
    daily?: {
      temperature?: DailyTempItem[]
      skycon?: DailySkyconItem[]
      astro?: AstroItem[]
    }
    forecast_keypoint?: string
  }
}

export interface LunarInfo {
  infoLunarText: string
  holidayText: string
}

export interface HitokotoData {
  hitokoto: string
  from: string
  from_who: string | null
}

export interface CalendarItemModel {
  id: string
  title: string
  timeText: string
  isSoon: boolean
  color: string
}

export interface LocationAreaModel {
  city: string
  district: string
  street: string
  detail: string
}

export interface HourlyDisplayItem {
  label: string
  temp: number
  ratio: number
  isRain: boolean
  symbol: string
}

export interface DailyDisplayItem {
  weekday: string
  symbol: string
  min: number
  max: number
  isToday: boolean
}

export interface WidgetModel {
  isNight: boolean
  locationArea: LocationAreaModel | null
  dateTitle: string
  weekDayText: string
  lunarText: string
  realtimeSymbol: string
  conditionText: string
  precipText: string
  apparentTemp: number | null
  humidityPercent: number | null
  dateLine: string
  currentTemp: number
  todayMin: number
  todayMax: number
  tempProgress: number
  aqiValue: number
  aqiDesc: string
  aqiColor: string
  showYY: boolean
  events: CalendarItemModel[]
  hitokoto: HitokotoData | null
  hourly: HourlyDisplayItem[]
  daily: DailyDisplayItem[]
  bottomText: string
  isAlert: boolean
  updatedAt: string
  errorMessage?: string
}

export function provideSymbol(cond: string, night = false): string {
  const symbols: Record<string, string> = {
    CLEAR_DAY: "sun.max.fill",
    CLEAR_NIGHT: "moon.stars.fill",
    PARTLY_CLOUDY_DAY: "cloud.sun.fill",
    PARTLY_CLOUDY_NIGHT: "cloud.moon.fill",
    CLOUDY: "cloud.fill",
    LIGHT_HAZE: "cloud.fog.fill",
    MODERATE_HAZE: "cloud.fog.fill",
    HEAVY_HAZE: "cloud.fog.fill",
    LIGHT_RAIN: "cloud.drizzle.fill",
    MODERATE_RAIN: "cloud.rain.fill",
    HEAVY_RAIN: "cloud.rain.fill",
    STORM_RAIN: "cloud.heavyrain.fill",
    FOG: "cloud.fog.fill",
    LIGHT_SNOW: "cloud.sleet.fill",
    MODERATE_SNOW: "cloud.snow.fill",
    HEAVY_SNOW: "cloud.snow.fill",
    STORM_SNOW: "snowflake",
    DUST: night ? "cloud.fog.fill" : "sun.dust.fill",
    SAND: night ? "cloud.fog.fill" : "sun.dust.fill",
    WIND: "wind",
  }
  return symbols[cond] ?? "cloud.fill"
}

export function skyconText(cond: string): string {
  const texts: Record<string, string> = {
    CLEAR_DAY: "晴", CLEAR_NIGHT: "晴",
    PARTLY_CLOUDY_DAY: "多云", PARTLY_CLOUDY_NIGHT: "多云",
    CLOUDY: "阴",
    LIGHT_HAZE: "轻雾霾", MODERATE_HAZE: "中雾霾", HEAVY_HAZE: "重雾霾",
    LIGHT_RAIN: "小雨", MODERATE_RAIN: "中雨", HEAVY_RAIN: "大雨", STORM_RAIN: "暴雨",
    FOG: "雾",
    LIGHT_SNOW: "小雪", MODERATE_SNOW: "中雪", HEAVY_SNOW: "大雪", STORM_SNOW: "暴雪",
    DUST: "浮尘", SAND: "沙尘", WIND: "大风",
  }
  return texts[cond] ?? "多云"
}

export function getAqiColor(aqi: number): string {
  if (aqi <= 50) return "#00E400"
  if (aqi <= 100) return "#F8C50A"
  if (aqi <= 150) return "#FF7E00"
  if (aqi <= 200) return "#FF0000"
  if (aqi <= 300) return "#BA0033"
  return "#7E0023"
}

function formatMonthDayKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

function getWeekOfYear(date: Date): number {
  const beginDate = new Date(date.getFullYear(), 0, 1)
  const days = Math.floor((date.getTime() - beginDate.getTime()) / (24 * 60 * 60 * 1000))
  return Math.ceil((days + 1 + beginDate.getDay()) / 7)
}

function parseLocation(locationStr: string): { lon: number; lat: number } | null {
  const parts = locationStr.split(",").map(v => Number(v.trim()))
  if (parts.length !== 2 || parts.some(v => !Number.isFinite(v))) return null
  const [lon, lat] = parts
  if (lon < -180 || lon > 180 || lat < -90 || lat > 90) return null
  return { lon, lat }
}

function locationCacheKey(prefix: string, locationStr: string): string {
  const loc = parseLocation(locationStr)
  if (!loc) return prefix + "_invalid"
  // 约 1km 网格：换城市/明显移动后不会误用旧地点缓存
  return `${prefix}_${loc.lon.toFixed(2)}_${loc.lat.toFixed(2)}`
}

function getLocalChineseLunar(date: Date): LunarInfo {
  try {
    const df = new DateFormatter()
    df.calendar = "chinese"
    df.locale = "zh_CN"
    df.dateFormat = "MMMd"
    const raw = df.string(date).trim()
    return {
      infoLunarText: raw || "农历",
      holidayText: "",
    }
  } catch {
    return { infoLunarText: "", holidayText: "" }
  }
}

export async function getLocationString(config: WidgetConfig): Promise<string | null> {
  const cached = cacheGet<string>("mylocation", 120)
  if (config.lockLocation) {
    const locked = config.lockLocationData.trim()
    if (locked && parseLocation(locked)) return locked
    if (locked) console.error("锁定坐标格式无效，应为 经度,纬度:", locked)
    const fallback = cacheGet<string>("mylocation")
    if (fallback && parseLocation(fallback)) return fallback
  }
  if (cached && parseLocation(cached)) return cached

  try {
    const loc = await Location.requestCurrent()
    if (loc) {
      const str = `${loc.longitude},${loc.latitude}`
      cacheSet("mylocation", str)
      return str
    }
  } catch (e) {
    console.error("获取定位失败:", e)
  }

  const stale = cacheGet<string>("mylocation")
  return stale && parseLocation(stale) ? stale : null
}

export async function getLocationArea(
  locationStr: string,
  config: WidgetConfig
): Promise<LocationAreaModel | null> {
  if (!config.isShowLocation) return null

  const areaKey = locationCacheKey("areaCache2", locationStr)
  const cached = cacheGet<LocationAreaModel>(areaKey, 3600)
  if (cached) return cached

  const loc = parseLocation(locationStr)
  if (!loc) return null
  const lon = String(loc.lon)
  const lat = String(loc.lat)

  try {
    const url = `https://api.map.baidu.com/reverse_geocoding/v3/?ak=${encodeURIComponent(
      config.baiduApiKey.trim()
    )}&output=json&coordtype=wgs84ll&extensions_poi=1&radius=300&location=${encodeURIComponent(lat)},${encodeURIComponent(lon)}`
    const resp = await fetch(url, { signal: AbortSignal.timeout(8000) })
    if (resp.ok) {
      const json = await resp.json()
      const comp = json?.result?.addressComponent
      if (comp) {
        const poi = json?.result?.pois?.[0]
        const streetPart = [comp.town, comp.street, comp.street_number]
          .filter(Boolean)
          .join("")
        const semantic = String(json?.result?.sematic_description || "")
          .replace(comp.province || "", "")
          .replace(comp.city || "", "")
          .replace(comp.district || "", "")
          .trim()
        const detail =
          poi?.name && streetPart
            ? `${streetPart} · ${poi.name}`
            : poi?.name || streetPart || semantic
        const area: LocationAreaModel = {
          city: comp.city || "",
          district: comp.district || comp.city || "",
          street: comp.street || comp.town || "",
          detail,
        }
        cacheSet(areaKey, area)
        return area
      }
    }
  } catch (e) {
    console.error("百度逆地理编码失败，尝试系统地理编码:", e)
  }

  try {
    const placemarks = await Location.reverseGeocode({
      latitude: Number(lat),
      longitude: Number(lon),
      locale: "zh_CN",
    })
    const first = placemarks?.[0]
    if (first) {
      const area: LocationAreaModel = {
        city: first.locality || first.administrativeArea || "",
        district: first.subLocality || first.locality || "",
        street: first.thoroughfare || first.name || "",
        detail: [first.thoroughfare, first.subThoroughfare, first.name]
          .filter((v, i, arr) => v && arr.indexOf(v) === i)
          .join(" "),
      }
      cacheSet(areaKey, area)
      return area
    }
  } catch (e) {
    console.error("系统逆地理编码失败:", e)
  }

  return cacheGet<LocationAreaModel>(areaKey)
}

export async function getCaiyunData(
  locationStr: string,
  config: WidgetConfig
): Promise<CaiyunResponse | null> {
  const cacheKey = locationCacheKey("CaiyunCache", locationStr)
  const entry = cacheEntry<CaiyunResponse>(cacheKey)
  if (entry?.value?.result && Date.now() - entry.time <= 120 * 1000) {
    return { ...entry.value, _fetchedAt: entry.time, _stale: false }
  }
  if (!config.caiyunApiKey.trim()) {
    console.error("未配置彩云天气 API Key")
    return null
  }

  try {
    const url = `https://api.caiyunapp.com/v2.5/${encodeURIComponent(
      config.caiyunApiKey.trim()
    )}/${encodeURIComponent(locationStr)}/weather.json?alert=true&dailysteps=7&hourlysteps=24&unit=metric:v2&lang=zh_CN`
    const resp = await fetch(url, { signal: AbortSignal.timeout(10000) })
    if (resp.ok) {
      const data = (await resp.json()) as CaiyunResponse
      if (data?.result && data.status === "ok") {
        const fetchedAt = Date.now()
        cacheSet(cacheKey, data)
        return { ...data, _fetchedAt: fetchedAt, _stale: false }
      }
      console.error("彩云天气返回异常状态:", data?.status)
    } else {
      console.error("彩云天气 HTTP 错误:", resp.status)
    }
  } catch (e) {
    console.error("彩云天气请求失败:", e)
  }

  // 失败时只回退 3 小时内的同地点缓存，并明确标记过期，避免拿旧数据冒充实时
  if (entry?.value?.result && Date.now() - entry.time <= 3 * 3600 * 1000) {
    return { ...entry.value, _fetchedAt: entry.time, _stale: true }
  }
  return null
}


// ---------- 中国天气网数据源 ----------
// 接口为 d1.weather.com.cn 的 JS 变量文件，必须带 Referer，否则 403。
const CHINA_HEADERS = {
  Referer: "https://www.weather.com.cn/",
  "User-Agent":
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
}

function extractVarJson<T>(text: string, name: string): T | null {
  const idx = text.indexOf(`var ${name}`)
  const start = text.indexOf("{", idx >= 0 ? idx : 0)
  if (start < 0) return null
  let depth = 0
  let inStr = false
  let esc = false
  for (let i = start; i < text.length; i++) {
    const ch = text[i]
    if (inStr) {
      if (esc) esc = false
      else if (ch === "\\") esc = true
      else if (ch === '"') inStr = false
      continue
    }
    if (ch === '"') inStr = true
    else if (ch === "{") depth++
    else if (ch === "}") {
      depth--
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(start, i + 1)) as T
        } catch {
          return null
        }
      }
    }
  }
  return null
}

async function fetchChinaText(url: string): Promise<string | null> {
  try {
    const resp = await fetch(url, {
      headers: CHINA_HEADERS,
      signal: AbortSignal.timeout(10000),
    })
    if (!resp.ok) {
      console.error("中国天气 HTTP 错误:", url, resp.status)
      return null
    }
    return await resp.text()
  } catch (e) {
    console.error("中国天气请求失败:", url, e)
    return null
  }
}

// 中国天气图标码 -> 彩云 skycon 枚举（复用现有图标/文字映射，界面不动）
function chinaCodeToSkycon(code: string, night = false): string {
  const n = parseInt(String(code || "").replace(/^[dn]/, ""), 10)
  const clear = night ? "CLEAR_NIGHT" : "CLEAR_DAY"
  const partly = night ? "PARTLY_CLOUDY_NIGHT" : "PARTLY_CLOUDY_DAY"
  if (n === 0) return clear
  if (n === 1) return partly
  if (n === 2) return "CLOUDY"
  if (n === 3 || n === 7 || n === 19 || n === 21) return "LIGHT_RAIN"
  if (n === 4 || n === 5 || n === 8 || n === 22) return "MODERATE_RAIN"
  if (n === 9 || n === 23) return "HEAVY_RAIN"
  if (n >= 10 && n <= 12) return "STORM_RAIN"
  if (n >= 24 && n <= 25) return "STORM_RAIN"
  if (n === 6 || n === 13 || n === 14 || n === 26) return "LIGHT_SNOW"
  if (n === 15 || n === 27) return "MODERATE_SNOW"
  if (n === 16 || n === 28) return "HEAVY_SNOW"
  if (n === 17) return "STORM_SNOW"
  if (n === 18) return "FOG"
  if (n === 20 || n === 31) return "SAND"
  if (n === 29) return "DUST"
  if (n === 30) return "SAND"
  if (n === 32 || n === 53) return "MODERATE_HAZE"
  return "CLOUDY"
}

function chinaAqiDesc(aqi: number): string {
  if (aqi <= 50) return "优"
  if (aqi <= 100) return "良"
  if (aqi <= 150) return "轻度污染"
  if (aqi <= 200) return "中度污染"
  if (aqi <= 300) return "重度污染"
  return "严重污染"
}

export async function getChinaWeatherData(
  config: WidgetConfig
): Promise<CaiyunResponse | null> {
  const code = (config.chinaCityCode || "101010100").trim()
  if (!/^\d{9}$/.test(code)) {
    console.error("中国天气城市代码无效:", code)
    return null
  }
  const cacheKey = `ChinaCache3_${code}`
  const entry = cacheEntry<CaiyunResponse>(cacheKey)
  if (entry?.value?.result && Date.now() - entry.time <= 600 * 1000) {
    return { ...entry.value, _fetchedAt: entry.time, _stale: false }
  }

  const [skText, dzText, hourText, indexText] = await Promise.all([
    fetchChinaText(`https://d1.weather.com.cn/sk_2d/${code}.html`),
    fetchChinaText(`https://d1.weather.com.cn/dingzhi/${code}.html`),
    fetchChinaText(`https://d1.weather.com.cn/weather1d/${code}.html`),
    fetchChinaText(`https://d1.weather.com.cn/weather_index/${code}.html`),
  ])

  const sk = skText ? extractVarJson<any>(skText, "dataSK") : null
  if (!sk || sk.temp == null) {
    if (entry?.value?.result && Date.now() - entry.time <= 3 * 3600 * 1000) {
      return { ...entry.value, _fetchedAt: entry.time, _stale: true }
    }
    return null
  }

  const now = new Date()
  const isNight = now.getHours() >= 19 || now.getHours() < 6
  const temp = parseFloat(sk.temp)
  const humidity = parseFloat(String(sk.SD || "").replace("%", ""))
  const aqi = parseInt(sk.aqi, 10)
  const windLevel = parseInt(String(sk.WS || "").replace(/[^\d]/g, ""), 10) || 0
  const rain = parseFloat(sk.rain) || 0

  // 当日高低温 + 预警
  const dz = dzText ? extractVarJson<any>(dzText, `cityDZ${code}`) : null
  const alarm = dzText ? extractVarJson<any>(dzText, `alarmDZ${code}`) : null
  const info = dz?.weatherinfo ?? {}
  const todayMax = parseFloat(info.temp)
  const todayMin = parseFloat(info.tempn)
  const alerts = (alarm?.w ?? [])
    .filter((w: any) => w?.w4)
    .map((w: any) => ({ title: `${w.w4}${w.w5 || ""}预警` }))

  // 逐 3 小时：hour3data，首项用实况标“现在”
  let hourData = hourText ? extractVarJson<any>(hourText, "hour3data") : null
  if (!hourData) {
    const pageText = await fetchChinaText(
      `https://www.weather.com.cn/weather/${code}.shtml`
    )
    if (pageText) hourData = extractVarJson<any>(pageText, "hour3data")
  }
  const hourItems: string[] = hourData
    ? (Object.values(hourData).flat() as string[])
    : []
  const hourlyTemp: HourlyTempItem[] = []
  const hourlySkycon: { datetime: string; value: string }[] = []
  const hourlyRain: HourlyRainItem[] = []
  const hourStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours())
  hourlyTemp.push({ datetime: hourStart.toISOString(), value: temp })
  hourlySkycon.push({
    datetime: hourStart.toISOString(),
    value: chinaCodeToSkycon(sk.weathercode, isNight),
  })
  hourlyRain.push({ datetime: hourStart.toISOString(), value: rain })
  for (const item of hourItems) {
    const parts = String(item).split(",")
    const m = parts[0]?.match(/(\d+)日(\d+)时/)
    if (!m) continue
    const day = parseInt(m[1], 10)
    const hour = parseInt(m[2], 10)
    const d = new Date(now.getFullYear(), now.getMonth(), day, hour)
    if (d.getTime() < hourStart.getTime() - 12 * 3600 * 1000) d.setMonth(d.getMonth() + 1)
    if (d.getTime() <= hourStart.getTime()) continue
    const t = parseFloat(String(parts[3] || "").replace("℃", ""))
    if (!Number.isFinite(t)) continue
    hourlyTemp.push({ datetime: d.toISOString(), value: t })
    hourlySkycon.push({
      datetime: d.toISOString(),
      value: chinaCodeToSkycon(parts[1], hour >= 19 || hour < 6),
    })
    hourlyRain.push({ datetime: d.toISOString(), value: parseFloat(parts[6]) || 0 })
    if (hourlyTemp.length >= 6) break
  }

  // 多日：weather_index 的 fc.f（fa/fb 图标码，fc/fd 高低温）
  const fc = indexText ? extractVarJson<any>(indexText, "fc") : null
  const dailyTemp: DailyTempItem[] = []
  const dailySkycon: DailySkyconItem[] = []
  const fList: any[] = Array.isArray(fc?.f) ? fc.f : []
  fList.slice(0, 7).forEach((f: any, i: number) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)
    const dateKey = formatMonthDayKey(d)
    const max = parseFloat(f.fc)
    const min = parseFloat(f.fd)
    if (!Number.isFinite(max) || !Number.isFinite(min)) return
    dailyTemp.push({ date: dateKey, max, min })
    dailySkycon.push({ date: dateKey, value: chinaCodeToSkycon(f.fa || f.fb) })
  })
  if (dailyTemp.length === 0 && Number.isFinite(todayMax) && Number.isFinite(todayMin)) {
    const dateKey = formatMonthDayKey(now)
    dailyTemp.push({ date: dateKey, max: todayMax, min: todayMin })
    dailySkycon.push({
      date: dateKey,
      value: chinaCodeToSkycon(info.weathercode || sk.weathercode),
    })
  }

  // 中国天气只有 3 小时步长，线性插值成 1 小时显示（锚点温度不变）
  if (hourlyTemp.length >= 2) {
    const anchors = hourlyTemp.map((t, i) => ({
      time: new Date(t.datetime).getTime(),
      temp: t.value,
      skycon: hourlySkycon[i]?.value ?? "CLOUDY",
      rain: hourlyRain[i]?.value ?? 0,
    }))
    const tTemp: HourlyTempItem[] = []
    const tSky: { datetime: string; value: string }[] = []
    const tRain: HourlyRainItem[] = []
    for (let h = 0; h < 8; h++) {
      const ts = hourStart.getTime() + h * 3600 * 1000
      let a = anchors[0]
      let b = anchors[anchors.length - 1]
      for (let i = 0; i < anchors.length - 1; i++) {
        if (ts >= anchors[i].time && ts <= anchors[i + 1].time) {
          a = anchors[i]
          b = anchors[i + 1]
          break
        }
      }
      const ratio = b.time > a.time ? (ts - a.time) / (b.time - a.time) : 0
      const iso = new Date(ts).toISOString()
      tTemp.push({ datetime: iso, value: a.temp + (b.temp - a.temp) * ratio })
      tSky.push({ datetime: iso, value: ratio < 0.5 ? a.skycon : b.skycon })
      tRain.push({ datetime: iso, value: a.rain + (b.rain - a.rain) * ratio })
    }
    hourlyTemp.length = 0
    hourlyTemp.push(...tTemp)
    hourlySkycon.length = 0
    hourlySkycon.push(...tSky)
    hourlyRain.length = 0
    hourlyRain.push(...tRain)
  }

  const data: CaiyunResponse = {
    status: "ok",
    result: {
      alert: { content: alerts },
      realtime: {
        temperature: temp,
        // 中国天气无体感字段，按风力粗估，仅作界面展示
        apparent_temperature: temp - windLevel * 1.2,
        humidity: Number.isFinite(humidity) ? humidity / 100 : undefined,
        skycon: chinaCodeToSkycon(sk.weathercode, isNight),
        precipitation: { local: { intensity: rain } },
        air_quality: Number.isFinite(aqi)
          ? {
              aqi: { chn: aqi, usa: aqi },
              description: { chn: chinaAqiDesc(aqi), usa: chinaAqiDesc(aqi) },
            }
          : undefined,
      },
      hourly: {
        temperature: hourlyTemp,
        precipitation: hourlyRain,
        skycon: hourlySkycon,
      },
      daily: { temperature: dailyTemp, skycon: dailySkycon, astro: [] },
      forecast_keypoint: `${sk.WD || ""}${sk.WS || ""} · 湿度${sk.SD || "--"} · 中国天气 ${sk.time || ""}更新`,
    },
  }
  const fetchedAt = Date.now()
  cacheSet(cacheKey, data)
  return { ...data, _fetchedAt: fetchedAt, _stale: false }
}


// ---------- 和风天气数据源（v1 接口，API KEY 认证） ----------
// 2026-12 迁移：预报 /weather/v1/current|hourly|daily、预警 /weatheralert/v1/current、
// 空气质量 /airquality/v1/current；旧 v7 接口将陆续停服。认证仍用 ?key= + 专属 API Host。
function qweatherCodeToSkycon(code: string, night = false): string {
  const n = parseInt(code, 10)
  // v1 无夜间码 150-153，按本地时间判昼夜；旧码保留兼容
  if (n === 100 || n === 900) return night ? "CLEAR_NIGHT" : "CLEAR_DAY"
  if (n === 150) return "CLEAR_NIGHT"
  if (n === 101 || n === 102 || n === 103) return night ? "PARTLY_CLOUDY_NIGHT" : "PARTLY_CLOUDY_DAY"
  if (n === 151 || n === 152 || n === 153) return "PARTLY_CLOUDY_NIGHT"
  if (n === 104 || n === 901 || n === 999) return "CLOUDY"
  if (n === 300 || n === 305 || n === 309 || n === 314 || n === 399) return "LIGHT_RAIN"
  if (n === 301 || n === 302 || n === 303 || n === 304 || n === 306 || n === 315) return "MODERATE_RAIN"
  if (n === 307 || n === 308 || n === 316) return "HEAVY_RAIN"
  if (n >= 310 && n <= 313) return n === 313 ? "LIGHT_RAIN" : "STORM_RAIN"
  if (n === 317 || n === 318) return "STORM_RAIN"
  if (n === 400 || n === 404 || n === 405 || n === 406 || n === 407 || n === 408 || n === 499) return "LIGHT_SNOW"
  if (n === 401 || n === 409) return "MODERATE_SNOW"
  if (n === 402 || n === 410) return "HEAVY_SNOW"
  if (n === 403) return "STORM_SNOW"
  if (n === 500 || n === 501 || n === 507 || n === 508 || n === 509 || n === 514 || n === 515) return "FOG"
  if (n === 502 || n === 511) return "LIGHT_HAZE"
  if (n === 510 || n === 512) return "MODERATE_HAZE"
  if (n === 513) return "HEAVY_HAZE"
  if (n === 503 || n === 504) return "DUST"
  if (n === 505 || n === 506) return "SAND"
  return "CLOUDY"
}

function qweatherCompassText(compass: string): string {
  const texts: Record<string, string> = {
    n: "北风", nne: "东北风", ne: "东北风", ene: "东北风",
    e: "东风", ese: "东南风", se: "东南风", sse: "东南风",
    s: "南风", ssw: "西南风", sw: "西南风", wsw: "西南风",
    w: "西风", wnw: "西北风", nw: "西北风", nnw: "西北风",
    none: "无持续风向", vrb: "旋转风",
  }
  return texts[String(compass || "").toLowerCase()] ?? ""
}

function isNightHour(hour: number): boolean {
  return hour >= 19 || hour < 6
}

export async function getQWeatherData(
  locationStr: string,
  config: WidgetConfig
): Promise<CaiyunResponse | null> {
  const key = config.qweatherKey.trim()
  const host = config.qweatherHost.trim().replace(/^https?:\/\//, "").replace(/\/$/, "")
  if (!key || !host) {
    console.error("未配置和风天气 API Host / Key")
    return null
  }
  const locObj = parseLocation(locationStr)
  if (!locObj) return null
  // v1 路径参数经纬度最多小数点后两位
  const lat = locObj.lat.toFixed(2)
  const lon = locObj.lon.toFixed(2)
  const cacheKey = locationCacheKey("QWeatherCache3", locationStr)
  const entry = cacheEntry<CaiyunResponse>(cacheKey)
  if (entry?.value?.result && Date.now() - entry.time <= 600 * 1000) {
    return { ...entry.value, _fetchedAt: entry.time, _stale: false }
  }
  // v1 无 code 字段，成功看 HTTP ok + 关键字段；localTime=true 返回查询地本地时间
  const get = async (path: string) => {
    try {
      const resp = await fetch(
        `https://${host}${path}?key=${encodeURIComponent(key)}&localTime=true`,
        { signal: AbortSignal.timeout(10000) }
      )
      if (!resp.ok) return null
      return await resp.json()
    } catch {
      return null
    }
  }
  const [nowJ, hourJ, dayJ, warnJ, airJ] = await Promise.all([
    get(`/weather/v1/current/${lat}/${lon}`),
    get(`/weather/v1/hourly/${lat}/${lon}`),
    get(`/weather/v1/daily/${lat}/${lon}`),
    get(`/weatheralert/v1/current/${lat}/${lon}`),
    get(`/airquality/v1/current/${lat}/${lon}`),
  ])
  if (nowJ?.temperature?.value == null) {
    if (entry?.value?.result && Date.now() - entry.time <= 3 * 3600 * 1000) {
      return { ...entry.value, _fetchedAt: entry.time, _stale: true }
    }
    return null
  }
  const airIdx =
    (airJ?.indexes ?? []).find((i: any) => i.code === "cn-mee") ?? airJ?.indexes?.[0]
  const aqi = airIdx?.aqi != null ? Math.round(Number(airIdx.aqi)) : NaN
  // 官方要求：标注“和风天气”并完整展示 metadata.attributions
  const attributions = Array.from(
    new Set(
      [nowJ, hourJ, dayJ, warnJ, airJ].flatMap(j =>
        Array.isArray(j?.metadata?.attributions)
          ? j.metadata.attributions.filter((a: any) => typeof a === "string" && a)
          : []
      )
    )
  )
  const humidity = typeof nowJ.humidity === "number" ? nowJ.humidity : undefined
  const windText = qweatherCompassText(nowJ.wind?.direction?.compass)
  const windScale = nowJ.wind?.scale
  const data: CaiyunResponse = {
    status: "ok",
    _attribution: attributions.length
      ? `和风天气 ${attributions.join(" ")}`
      : "和风天气",
    result: {
      alert: {
        // zeroResult=true 表示请求成功但当地无预警
        content:
          warnJ?.metadata?.zeroResult || !Array.isArray(warnJ?.alerts)
            ? []
            : warnJ.alerts
                .filter((a: any) => a?.headline || a?.eventType?.name)
                .map((a: any) => ({
                  title: a.headline || `${a.eventType?.name || ""}预警`,
                  description: a.description,
                })),
      },
      realtime: {
        temperature: Number(nowJ.temperature.value),
        apparent_temperature:
          nowJ.feelsLike?.value != null ? Number(nowJ.feelsLike.value) : undefined,
        // v1 湿度为 0-1，不再除以 100
        humidity,
        skycon: qweatherCodeToSkycon(
          nowJ.condition?.code,
          isNightHour(new Date().getHours())
        ),
        precipitation: {
          local: { intensity: Number(nowJ.precipitation?.amount?.value) || 0 },
        },
        air_quality: Number.isFinite(aqi)
          ? {
              aqi: { chn: aqi, usa: aqi },
              description: {
                chn: airIdx.category || chinaAqiDesc(aqi),
                usa: airIdx.category || chinaAqiDesc(aqi),
              },
            }
          : undefined,
      },
      hourly: {
        temperature: (hourJ?.hours ?? []).map((h: any) => ({
          datetime: h.forecastTime,
          value: Number(h.temperature?.value),
        })),
        precipitation: (hourJ?.hours ?? []).map((h: any) => ({
          datetime: h.forecastTime,
          value: Number(h.precipitation?.amount?.value) || 0,
        })),
        skycon: (hourJ?.hours ?? []).map((h: any) => ({
          datetime: h.forecastTime,
          value: qweatherCodeToSkycon(
            h.condition?.code,
            isNightHour(new Date(h.forecastTime).getHours())
          ),
        })),
      },
      daily: {
        temperature: (dayJ?.days ?? []).map((d: any) => ({
          date: String(d.forecastStartTime || "").slice(0, 10),
          max: Number(d.temperatureMax?.value),
          min: Number(d.temperatureMin?.value),
        })),
        skycon: (dayJ?.days ?? []).map((d: any) => ({
          date: String(d.forecastStartTime || "").slice(0, 10),
          value: qweatherCodeToSkycon(d.daytime?.condition?.code),
        })),
        astro: (dayJ?.days ?? []).map((d: any) => ({
          date: String(d.forecastStartTime || "").slice(0, 10),
          sunrise: { time: String(d.astro?.sunrise || "").slice(11, 16) },
          sunset: { time: String(d.astro?.sunset || "").slice(11, 16) },
        })),
      },
      forecast_keypoint: `${windText}${windScale != null ? `${windScale}级` : ""} · 湿度${
        humidity != null ? `${Math.round(humidity * 100)}%` : "--"
      } · 和风天气${attributions.length ? ` ${attributions.join(" ")}` : ""}`,
    },
  }
  const fetchedAt = Date.now()
  cacheSet(cacheKey, data)
  return { ...data, _fetchedAt: fetchedAt, _stale: false }
}

// ---------- Open-Meteo 数据源（免 Key） ----------
function wmoCodeToSkycon(code: number, isDay: boolean): string {
  if (code === 0) return isDay ? "CLEAR_DAY" : "CLEAR_NIGHT"
  if (code === 1 || code === 2) return isDay ? "PARTLY_CLOUDY_DAY" : "PARTLY_CLOUDY_NIGHT"
  if (code === 3) return "CLOUDY"
  if (code === 45 || code === 48) return "FOG"
  if (code === 51 || code === 53 || code === 55 || code === 56 || code === 57) return "LIGHT_RAIN"
  if (code === 61 || code === 80) return "LIGHT_RAIN"
  if (code === 63 || code === 66 || code === 81) return "MODERATE_RAIN"
  if (code === 65 || code === 67 || code === 82) return "HEAVY_RAIN"
  if (code === 71 || code === 77 || code === 85) return "LIGHT_SNOW"
  if (code === 73) return "MODERATE_SNOW"
  if (code === 75 || code === 86) return "HEAVY_SNOW"
  if (code === 95 || code === 96 || code === 99) return "MODERATE_RAIN"
  return "CLOUDY"
}

export async function getOpenMeteoData(
  locationStr: string,
  config: WidgetConfig
): Promise<CaiyunResponse | null> {
  const loc = parseLocation(locationStr)
  if (!loc) return null
  const cacheKey = locationCacheKey("OpenMeteoCache", locationStr)
  const entry = cacheEntry<CaiyunResponse>(cacheKey)
  if (entry?.value?.result && Date.now() - entry.time <= 600 * 1000) {
    return { ...entry.value, _fetchedAt: entry.time, _stale: false }
  }
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code` +
      `&hourly=temperature_2m,precipitation,weather_code,is_day` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset` +
      `&timezone=Asia%2FShanghai&forecast_days=7`
    const airUrl =
      `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${loc.lat}&longitude=${loc.lon}` +
      `&current=us_aqi&timezone=Asia%2FShanghai`
    const [resp, airResp] = await Promise.all([
      fetch(url, { signal: AbortSignal.timeout(10000) }),
      fetch(airUrl, { signal: AbortSignal.timeout(10000) }).catch(() => null),
    ])
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
    const j = await resp.json()
    const airJ = airResp?.ok ? await airResp.json() : null
    const cur = j.current
    const usAqi = airJ?.current?.us_aqi
    const data: CaiyunResponse = {
      status: "ok",
      result: {
        alert: { content: [] },
        realtime: {
          temperature: cur.temperature_2m,
          apparent_temperature: cur.apparent_temperature,
          humidity: cur.relative_humidity_2m / 100,
          skycon: wmoCodeToSkycon(cur.weather_code, cur.is_day === 1),
          precipitation: { local: { intensity: cur.precipitation || 0 } },
          air_quality:
            usAqi != null
              ? {
                  aqi: { chn: Math.round(usAqi), usa: Math.round(usAqi) },
                  description: { chn: chinaAqiDesc(usAqi), usa: chinaAqiDesc(usAqi) },
                }
              : undefined,
        },
        hourly: {
          temperature: (j.hourly?.time ?? []).map((t: string, i: number) => ({
            datetime: t,
            value: j.hourly.temperature_2m[i],
          })),
          precipitation: (j.hourly?.time ?? []).map((t: string, i: number) => ({
            datetime: t,
            value: j.hourly.precipitation[i] || 0,
          })),
          skycon: (j.hourly?.time ?? []).map((t: string, i: number) => ({
            datetime: t,
            value: wmoCodeToSkycon(j.hourly.weather_code[i], j.hourly.is_day?.[i] === 1),
          })),
        },
        daily: {
          temperature: (j.daily?.time ?? []).map((t: string, i: number) => ({
            date: t,
            max: j.daily.temperature_2m_max[i],
            min: j.daily.temperature_2m_min[i],
          })),
          skycon: (j.daily?.time ?? []).map((t: string, i: number) => ({
            date: t,
            value: wmoCodeToSkycon(j.daily.weather_code[i], true),
          })),
          astro: (j.daily?.time ?? []).map((t: string, i: number) => ({
            date: t,
            sunrise: { time: String(j.daily.sunrise[i]).slice(11, 16) },
            sunset: { time: String(j.daily.sunset[i]).slice(11, 16) },
          })),
        },
        forecast_keypoint: "Open-Meteo · ECMWF 等数值模型",
      },
    }
    const fetchedAt = Date.now()
    cacheSet(cacheKey, data)
    return { ...data, _fetchedAt: fetchedAt, _stale: false }
  } catch (e) {
    console.error("Open-Meteo 请求失败:", e)
    if (entry?.value?.result && Date.now() - entry.time <= 3 * 3600 * 1000) {
      return { ...entry.value, _fetchedAt: entry.time, _stale: true }
    }
    return null
  }
}

export async function getLunarInfo(date: Date): Promise<LunarInfo> {
  const todayKey = formatMonthDayKey(date)
  const cacheKey = `lunar_${todayKey}`
  const cached = cacheGet<LunarInfo>(cacheKey, 6 * 3600)
  if (cached?.infoLunarText) return cached

  // 先尝试抓取万年历网页中对应的农历与节假日字段，失败则回退到系统中国农历 DateFormatter
  try {
    const dayIndex = date.getDate() - 1
    const resp = await fetch("https://wannianrili.51240.com/", {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
      },
      signal: AbortSignal.timeout(5000),
    })
    if (resp.ok) {
      const html = await resp.text()
      const nongliMatch = html.match(
        new RegExp(`id=["']wnrl_k_you_id_${dayIndex}["'][\s\S]*?wnrl_k_you_id_wnrl_nongli[^>]*>([^<]+)<`)
      )
      const bzlMatches = [...html.matchAll(/class=["'][^"']*wnrl_td_bzl[^"']*["'][^>]*>([^<]*)</g)]
      const infoLunarText = nongliMatch?.[1]?.trim() ?? ""
      let holidayText = bzlMatches[dayIndex]?.[1]?.trim() ?? ""
      if (infoLunarText && holidayText && infoLunarText.includes(holidayText)) {
        holidayText = ""
      }
      if (infoLunarText) {
        const result: LunarInfo = { infoLunarText, holidayText }
        cacheSet(cacheKey, result)
        return result
      }
    }
  } catch (e) {
    console.warn("万年历网页解析失败，改用本地农历计算:", e)
  }

  const localLunar = getLocalChineseLunar(date)
  if (localLunar.infoLunarText) {
    cacheSet(cacheKey, localLunar)
  }
  return localLunar
}

export async function getHitokoto(): Promise<HitokotoData | null> {
  const cached = cacheGet<HitokotoData>("yiyan", 300)
  try {
    const resp = await fetch("https://v1.hitokoto.cn/?c=i&encode=json&max_length=40", {
      signal: AbortSignal.timeout(6000),
    })
    if (resp.ok) {
      const data = (await resp.json()) as HitokotoData
      if (data?.hitokoto) {
        cacheSet("yiyan", data)
        return data
      }
    }
  } catch (e) {
    console.error("一言获取失败:", e)
  }
  return cached ?? cacheGet<HitokotoData>("yiyan")
}

function parseIgnoredCalendars(ignoreCal: string): string[] {
  return ignoreCal
    .split(/[,，]/)
    .map(s => s.trim())
    .filter(Boolean)
}

function startOfDayTimestamp(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

export async function getUpcomingEvents(
  now: Date,
  config: WidgetConfig
): Promise<CalendarItemModel[]> {
  if (config.showYY || config.numberOfEvents <= 0) return []

  try {
    const endDate = new Date(now.getTime() + config.targetDate * 24 * 60 * 60 * 1000)
    const allEvents = await CalendarEvent.getAll(now, endDate)
    const ignored = parseIgnoredCalendars(config.ignoreCal)

    const todayStart = startOfDayTimestamp(now)
    const dfShortTime = new DateFormatter()
    dfShortTime.locale = "zh_CN"
    dfShortTime.dateFormat = "HH:mm"

    const dfMonthDay = new DateFormatter()
    dfMonthDay.locale = "zh_CN"
    dfMonthDay.dateFormat = "M/d"

    const futureEvents = allEvents
      .filter(ev => {
        if (ev.endDate.getTime() <= now.getTime()) return false
        if (ev.title?.startsWith("Canceled:")) return false
        const calTitle = ev.calendar?.title ?? ""
        if (ignored.includes(calTitle)) return false
        return true
      })
      .sort((a, b) => a.startDate.getTime() - b.startDate.getTime())
      // 去重：同一天「元旦」和「元旦（休）」只留一条
      .filter((ev, i, arr) => {
        const norm = (t: string) => t.replace(/[（(]休[）)]/g, "").replace(/\s/g, "")
        return arr.findIndex(
          o =>
            startOfDayTimestamp(o.startDate) === startOfDayTimestamp(ev.startDate) &&
            norm(o.title ?? "") === norm(ev.title ?? "")
        ) === i
      })
      .slice(0, Math.max(3, config.numberOfEvents))

    return futureEvents.map((ev, index) => {
      const eventStartDay = startOfDayTimestamp(ev.startDate)
      const timeLeft = Math.round((eventStartDay - todayStart) / (1000 * 60 * 60 * 24))

      let timeText = ""
      let isSoon = false

      if (timeLeft === 0) {
        isSoon = true
        timeText = ev.isAllDay ? "今天" : `今天 ${dfShortTime.string(ev.startDate)}`
      } else if (timeLeft < 0) {
        isSoon = true
        timeText = "进行中"
      } else if (timeLeft === 1) {
        isSoon = true
        timeText = ev.isAllDay
          ? `明天 ${dfMonthDay.string(ev.startDate)}`
          : `明天 ${dfMonthDay.string(ev.startDate)} ${dfShortTime.string(ev.startDate)}`
      } else {
        timeText = ev.isAllDay
          ? `${dfMonthDay.string(ev.startDate)} · ${timeLeft}天后`
          : `${dfMonthDay.string(ev.startDate)} ${dfShortTime.string(ev.startDate)} · ${timeLeft}天后`
      }

      const calColor = (ev.calendar?.color as string) || "#38BDF8"

      return {
        id: ev.identifier || `${index}-${ev.title}`,
        title: ev.title || "(无标题日程)",
        timeText,
        isSoon,
        color: calColor,
      }
    })
  } catch (e) {
    console.error("读取日历日程失败:", e)
    return []
  }
}

function parseAstroDate(isoDateStr: string, hhmm: string): Date {
  // 彩云返回的 date 如 "2026-12-04T00:00+08:00"
  const replaced = isoDateStr.replace("00:00", hhmm)
  const parsed = new Date(replaced)
  if (!Number.isNaN(parsed.getTime())) return parsed
  const [h, m] = hhmm.split(":").map(Number)
  const d = new Date()
  d.setHours(h || 6, m || 0, 0, 0)
  return d
}

function modelSymbolForRain(rainVal: number): string {
  return rainVal >= 0.1 ? "cloud.rain.fill" : "cloud.fill"
}

export async function buildWidgetModel(config: WidgetConfig): Promise<WidgetModel> {
  const now = new Date()
  const dfWeek = new DateFormatter()
  dfWeek.locale = "zh_CN"
  dfWeek.dateFormat = "EEE"

  const dfDate = new DateFormatter()
  dfDate.locale = "zh_CN"
  dfDate.dateFormat = "MMMd日"

  const dfHourly = new DateFormatter()
  dfHourly.locale = "zh_CN"
  dfHourly.dateFormat = "E"

  const dfUpdated = new DateFormatter()
  dfUpdated.locale = "zh_CN"
  dfUpdated.dateFormat = "HH:mm"

  const weekNum = getWeekOfYear(now)
  const dateTitle = `${now.getFullYear()}年${dfDate.string(now)} 第${weekNum}周`
  const weekDayText = dfWeek.string(now)
  const lunarDayCn = (t: string) => {
    const cn = ["初一","初二","初三","初四","初五","初六","初七","初八","初九","初十","十一","十二","十三","十四","十五","十六","十七","十八","十九","二十","廿一","廿二","廿三","廿四","廿五","廿六","廿七","廿八","廿九","三十"]
    return t.replace(/月(\d{1,2})(?!\d)/, (_m, d) => `月${cn[Number(d) - 1] ?? d}`)
  }
  const makeDateLine = (lunarText: string) => {
    const lunar = lunarDayCn(lunarText.trim())
    const lunarPart = lunar
      ? lunar.startsWith("农历")
        ? lunar
        : `农历${lunar}`
      : ""
    return [
      `${now.getMonth() + 1}月${now.getDate()}日`,
      lunarPart,
      `第${weekNum}周`,
    ]
      .filter(Boolean)
      .join(" · ")
  }

  const locationStr = await getLocationString(config)
  if (!locationStr) {
    return {
      isNight: now.getHours() >= 19 || now.getHours() < 6,
      locationArea: null,
      dateTitle,
      weekDayText,
      lunarText: getLocalChineseLunar(now).infoLunarText,
      realtimeSymbol: "location.slash.fill",
      conditionText: "定位失败",
      precipText: "",
      apparentTemp: null,
      humidityPercent: null,
      dateLine: makeDateLine(getLocalChineseLunar(now).infoLunarText),
      currentTemp: 0,
      todayMin: 0,
      todayMax: 0,
      tempProgress: 0.5,
      aqiValue: 0,
      aqiDesc: "--",
      aqiColor: "#64748B",
      showYY: config.showYY || config.numberOfEvents <= 0,
      events: [],
      hitokoto: null,
      hourly: [],
      daily: [],
      bottomText: "未能获取定位，请在主脚本中授权定位或设置锁定坐标",
      isAlert: true,
      updatedAt: dfUpdated.string(now),
      errorMessage: "定位失败",
    }
  }

  const showYY = config.showYY || config.numberOfEvents <= 0

  const [caiyun, locationArea, lunar, events, hitokoto] = await Promise.all([
    config.dataSource === "qweather"
      ? (async () => {
          const [qw, china, cy] = await Promise.all([
            getQWeatherData(locationStr, config),
            getChinaWeatherData(config),
            getCaiyunData(locationStr, config),
          ])
          if (!qw?.result) return cy
          // 空气质量：和风没有就用中国天气，还没有用彩云
          const qwAqi = qw.result.realtime?.air_quality?.aqi?.chn
          if ((!qwAqi || qwAqi <= 0) && qw.result.realtime) {
            const chinaAq = china?.result?.realtime?.air_quality
            const cyAq = cy?.result?.realtime?.air_quality
            if (chinaAq?.aqi?.chn) qw.result.realtime.air_quality = chinaAq
            else if (cyAq?.aqi?.chn) qw.result.realtime.air_quality = cyAq
          }
          // 东风那一栏换成彩云的警告信息
          if (cy?.result) {
            qw.result.alert = cy.result.alert
            qw.result.forecast_keypoint = qw._attribution
              ? `${cy.result.forecast_keypoint || ""} · ${qw._attribution}`
              : cy.result.forecast_keypoint
          }
          return qw
        })()
      : config.dataSource === "openmeteo"
        ? getOpenMeteoData(locationStr, config)
        : config.dataSource === "china"
          ? (async () => {
          const [china, cy] = await Promise.all([
            getChinaWeatherData(config),
            getCaiyunData(locationStr, config),
          ])
          if (!china?.result) return cy
          if (cy?.result) {
            // 东风那一栏直接用彩云的预警/提示，体感也用彩云实测
            china.result.alert = cy.result.alert
            china.result.forecast_keypoint = cy.result.forecast_keypoint
            if (cy.result.realtime?.apparent_temperature != null && china.result.realtime) {
              china.result.realtime.apparent_temperature =
                cy.result.realtime.apparent_temperature
            }
            // 中国天气缺逐小时/多日时用彩云补齐
            if ((china.result.hourly?.temperature?.length ?? 0) < 5) {
              china.result.hourly = cy.result.hourly
            }
            if ((china.result.daily?.temperature?.length ?? 0) < 5) {
              china.result.daily = cy.result.daily
            }
          }
          return china
        })()
      : getCaiyunData(locationStr, config),
    getLocationArea(locationStr, config),
    getLunarInfo(now),
    showYY ? Promise.resolve([]) : getUpcomingEvents(now, config),
    showYY ? getHitokoto() : Promise.resolve(null),
  ])

  const result = caiyun?.result
  if (!result || !result.realtime || !result.daily) {
    return {
      isNight: now.getHours() >= 19 || now.getHours() < 6,
      locationArea,
      dateTitle,
      weekDayText,
      lunarText: [lunar.infoLunarText, lunar.holidayText].filter(Boolean).join(" "),
      realtimeSymbol: "exclamationmark.triangle.fill",
      conditionText: "暂无数据",
      precipText: "",
      apparentTemp: null,
      humidityPercent: null,
      dateLine: makeDateLine([lunar.infoLunarText, lunar.holidayText].filter(Boolean).join(" ")),
      currentTemp: 0,
      todayMin: 0,
      todayMax: 0,
      tempProgress: 0.5,
      aqiValue: 0,
      aqiDesc: "--",
      aqiColor: "#64748B",
      showYY,
      events,
      hitokoto,
      hourly: [],
      daily: [],
      bottomText:
        config.dataSource === "china"
          ? "未加载到中国天气数据，请检查城市代码或网络"
          : config.dataSource === "qweather"
            ? "未加载到和风天气数据，请检查 API Host / Key"
            : config.dataSource === "openmeteo"
              ? "未加载到 Open-Meteo 数据，请检查网络"
          : "未加载到天气数据，请检查彩云天气 API Key 或网络",
      isAlert: true,
      updatedAt: dfUpdated.string(now),
      errorMessage: "未加载到天气数据",
    }
  }

  const todayKey = formatMonthDayKey(now)
  const astro0 =
    result.daily.astro?.find(a => a.date?.slice(0, 10) === todayKey) ??
    result.daily.astro?.[0]
  let isNight = now.getHours() >= 19 || now.getHours() < 6
  let sunriseTime: Date | null = null
  let sunsetTime: Date | null = null
  if (astro0) {
    sunriseTime = parseAstroDate(astro0.date, astro0.sunrise.time)
    sunsetTime = parseAstroDate(astro0.date, astro0.sunset.time)
    isNight = now.getTime() > sunsetTime.getTime() || now.getTime() < sunriseTime.getTime()
  }

  const dailyTemp = result.daily.temperature ?? []
  const todayDaily =
    dailyTemp.find(d => d.date?.slice(0, 10) === todayKey) ?? dailyTemp[0]
  const todayMin = Math.round(todayDaily?.min ?? result.realtime.temperature)
  const todayMax = Math.round(todayDaily?.max ?? result.realtime.temperature)
  const currentTemp = Math.round(result.realtime.temperature)

  let tempProgress = 0.5
  if (todayMax > todayMin) {
    tempProgress = Math.max(0.08, Math.min(1, (currentTemp - todayMin) / (todayMax - todayMin)))
  }

  const chnAqi = result.realtime.air_quality?.aqi?.chn
  const usaAqi = result.realtime.air_quality?.aqi?.usa
  const selectedAqi = config.aqiStandard === "usa" ? usaAqi : chnAqi
  const aqiValue = selectedAqi != null ? Math.round(selectedAqi) : 0
  const rawAqiDesc =
    config.aqiStandard === "usa"
      ? result.realtime.air_quality?.description?.usa
      : result.realtime.air_quality?.description?.chn
  const aqiDesc = selectedAqi == null ? "--" : (rawAqiDesc ?? "").slice(0, 2) || "--"
  const aqiColor = selectedAqi == null ? "#64748B" : getAqiColor(aqiValue)

  const hourlyTemps = result.hourly?.temperature ?? []
  const hourlyRain = result.hourly?.precipitation ?? []
  const hourly: HourlyDisplayItem[] = []
  const stepCount = 5
  const hourStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours()).getTime()
  // 按 datetime 对齐到当前小时，避免把下一小时预报标成“现在”
  let startIdx = hourlyTemps.findIndex(t => {
    const ts = new Date(t.datetime).getTime()
    return Number.isFinite(ts) && ts >= hourStart
  })
  if (startIdx < 0) startIdx = 0

  // 逐小时从下一整点开始时（如和风），补一个「现在」用实时温度/现象
  const firstTs = hourlyTemps[startIdx] ? new Date(hourlyTemps[startIdx].datetime).getTime() : 0
  if (firstTs > hourStart && result.realtime) {
    hourly.push({
      label: "现在",
      temp: Math.round(result.realtime.temperature),
      ratio: 0.5,
      isRain: false,
      symbol: provideSymbol(result.realtime.skycon, now.getHours() >= 19 || now.getHours() < 7),
    })
  }
  const forecastCount = stepCount - hourly.length
  for (let i = 0; i < forecastCount; i++) {
    const idx = startIdx + i
    const tItem = hourlyTemps[idx]
    if (!tItem) break
    const itemTime = new Date(tItem.datetime)
    const temp = Math.round(tItem.value)
    const rainVal = hourlyRain[idx]?.value ?? 0
    const label =
      i === 0 && itemTime.getTime() === hourStart
        ? "现在"
        : `${itemTime.getHours()}时`

    let ratio = 0.2
    if (temp <= todayMin) {
      ratio = 0.2
    } else if (temp >= todayMax) {
      ratio = 1
    } else if (todayMax > todayMin) {
      ratio = 0.2 + ((temp - todayMin) * 0.8) / (todayMax - todayMin)
    }

    const hourSkycon = result.hourly?.skycon?.[idx]?.value
    hourly.push({
      label,
      temp,
      ratio,
      // unit=metric:v2 时逐小时降水为 mm/h
      isRain: rainVal >= 0.1,
      symbol: hourSkycon
        ? provideSymbol(
            hourSkycon,
            sunriseTime && sunsetTime
              ? itemTime.getTime() < sunriseTime.getTime() ||
                  itemTime.getTime() > sunsetTime.getTime()
              : itemTime.getHours() >= 19 || itemTime.getHours() < 7
          )
        : modelSymbolForRain(rainVal),
    })
  }

  const skycons = result.daily.skycon ?? []
  const daily: DailyDisplayItem[] = []
  for (let i = 0; i < dailyTemp.length && daily.length < 5; i++) {
    const dTemp = dailyTemp[i]
    const dateKey = dTemp.date?.slice(0, 10)
    if (!dateKey || dateKey < todayKey) continue
    const dSky = skycons.find(x => x.date?.slice(0, 10) === dateKey) ?? skycons[i]
    if (!dSky) continue
    const [y, m, d] = dateKey.split("-").map(Number)
    const wDate = new Date(y, m - 1, d)
    daily.push({
      weekday: dateKey === todayKey ? "今天" : dfHourly.string(wDate),
      symbol: provideSymbol(dSky.value, false),
      min: Math.round(dTemp.min),
      max: Math.round(dTemp.max),
      isToday: dateKey === todayKey,
    })
  }

  const alertInfo = result.alert?.content?.[0]
  const baseBottomText = alertInfo
    ? `注意：${alertInfo.title}`
    : result.forecast_keypoint || `${result.realtime.life_index?.comfort?.desc ?? ""}`
  const bottomText = caiyun?._stale
    ? `数据可能已过期 · ${baseBottomText}`
    : baseBottomText
  const isAlert = Boolean(alertInfo) || Boolean(caiyun?._stale)
  const dataTime = caiyun?.server_time
    ? new Date(caiyun.server_time * 1000)
    : caiyun?._fetchedAt
      ? new Date(caiyun._fetchedAt)
      : now

  const precipIntensity = result.realtime.precipitation?.local?.intensity ?? 0
  const precipProb = Math.max(0, ...(result.minutely?.probability ?? [0]))
  const precipText =
    precipIntensity >= 0.1
      ? `${precipIntensity.toFixed(1)}mm/h`
      : precipProb >= 0.5
        ? `降水 ${Math.round(precipProb * 100)}%`
        : precipProb >= 0.25
          ? "可能降水"
          : ""

  return {
    isNight,
    locationArea,
    dateTitle,
    weekDayText,
    lunarText: [lunar.infoLunarText, lunar.holidayText].filter(Boolean).join(" "),
    realtimeSymbol: provideSymbol(result.realtime.skycon, isNight),
    conditionText: skyconText(result.realtime.skycon),
    precipText,
    apparentTemp:
      result.realtime.apparent_temperature != null
        ? Math.round(result.realtime.apparent_temperature)
        : null,
    humidityPercent:
      result.realtime.humidity != null
        ? Math.round(result.realtime.humidity * 100)
        : null,
    dateLine: makeDateLine(
      [lunar.infoLunarText, lunar.holidayText].filter(Boolean).join(" ")
    ),
    currentTemp,
    todayMin,
    todayMax,
    tempProgress,
    aqiValue,
    aqiDesc,
    aqiColor,
    showYY,
    events,
    hitokoto,
    hourly,
    daily,
    bottomText,
    isAlert,
    updatedAt: dfUpdated.string(dataTime),
  }
}
