import {
  Capsule,
  HStack,
  Image,
  Link,
  RoundedRectangle,
  Spacer,
  Text,
  VStack,
  Widget,
  type Color,
} from "scripting"
import { BG_IMAGE_PATH, hasCustomBgImage, type WidgetConfig } from "./config"
import type { WidgetModel } from "./weatherService"

// 白天/夜间双色，跟随系统外观，与油价小组件一套
const LIGHT_BG = "#FFFFFF"
const DARK_BG = "#23253C"
const ALERT_COLOR = { light: "#D97706", dark: "#FDE047" } as const

function getTextColor(config: WidgetConfig): Color {
  return {
    light: "#1A1A1E",
    dark: config.globalColor || "#FFFFFF",
  } as Color
}

function getBgStyle(model: WidgetModel, config: WidgetConfig): Color {
  return { light: LIGHT_BG, dark: DARK_BG } as Color
}

function withBgModifier(config: WidgetConfig, model: WidgetModel) {
  const customBgExists = config.useCustomBgImage && hasCustomBgImage()
  if (customBgExists) {
    return {
      content: (
        <Image
          filePath={BG_IMAGE_PATH}
          resizable
          scaleToFill
        />
      ),
      alignment: "center" as const,
    }
  }
  return getBgStyle(model, config)
}


/** 天气图标彩色（白底/深底都适用） */
function symbolColor(symbol: string): Color {
  if (symbol.includes("sun")) return "#F59E0B" as Color
  if (symbol.includes("moon")) return "#A5B4FC" as Color
  if (symbol.includes("rain") || symbol.includes("drizzle")) return "#3B82F6" as Color
  if (symbol.includes("snow") || symbol.includes("sleet")) return "#38BDF8" as Color
  if (symbol.includes("fog")) return "#9CA3AF" as Color
  if (symbol.includes("bolt")) return "#F59E0B" as Color
  return "#8E9AAF" as Color
}

function Divider() {
  return (
    <Capsule
      fill={{ light: "rgba(0,0,0,0.08)", dark: "rgba(255,255,255,0.25)" } as Color}
      frame={{ maxWidth: "infinity", height: 1 }}
    />
  )
}

function AqiBadge({ model }: { model: WidgetModel }) {
  return (
    <Text
      font={9}
      fontWeight="semibold"
      foregroundStyle="rgba(255,255,255,0.95)"
      lineLimit={1}
      minScaleFactor={0.7}
      padding={{ horizontal: 4, vertical: 2 }}
      background={{
        style: model.aqiColor as Color,
        shape: { type: "rect", cornerRadius: 4, style: "continuous" },
      }}
    >
      AQI {model.aqiValue} {model.aqiDesc}
    </Text>
  )
}

function EventList({
  model,
  config,
  maxItems,
  fontSize,
}: {
  model: WidgetModel
  config: WidgetConfig
  maxItems: number
  fontSize: number
}) {
  const fg = getTextColor(config)
  const calUrl = `calshow:${Math.floor(Date.now() / 1000) - 978307200}`

  if (model.showYY || model.events.length === 0) {
    const yyText =
      model.hitokoto?.hitokoto ||
      (model.events.length === 0 && !model.showYY
        ? "近期暂无日历日程"
        : "保持热爱，奔赴山海。")
    return (
      <Link url={calUrl} buttonStyle="plain">
        <VStack
          alignment="leading"
          spacing={2}
          frame={{ maxWidth: "infinity", alignment: "leading" }}
        >
          <Text
            font={fontSize}
            fontWeight="light"
            foregroundStyle={fg}
            lineLimit={3}
            minScaleFactor={0.8}
          >
            {yyText}
          </Text>
          {model.hitokoto ? (
            <Text
              font={9}
              fontWeight="light"
              foregroundStyle={fg}
              opacity={0.78}
              lineLimit={1}
              minScaleFactor={0.75}
            >
              {[model.hitokoto.from_who, model.hitokoto.from]
                .filter(Boolean)
                .join("   ")}
            </Text>
          ) : null}
        </VStack>
      </Link>
    )
  }

  return (
    <Link url={calUrl} buttonStyle="plain">
      <VStack
        alignment="leading"
        spacing={6}
        frame={{ maxWidth: "infinity", alignment: "leading" }}
      >
        {model.events.slice(0, maxItems).map(ev => (
          <HStack
            key={ev.id}
            alignment="center"
            spacing={4}
            frame={{ maxWidth: "infinity", alignment: "leading" }}
          >
            <RoundedRectangle
              fill={(ev.color || "#38BDF8") as Color}
              cornerRadius={2}
              frame={{ width: 3, height: fontSize + 5 }}
            />
            <Text
              font={fontSize + 1}
              fontWeight="semibold"
              foregroundStyle={(ev.isSoon ? ALERT_COLOR : fg) as Color}
              lineLimit={1}
              minScaleFactor={0.8}
            >
              {ev.title}
            </Text>
            <Text
              font={fontSize - 1}
              foregroundStyle={fg}
              opacity={0.72}
              monospacedDigit
              lineLimit={1}
              minScaleFactor={0.7}
              frame={{ maxWidth: "infinity", alignment: "leading" }}
            >
              {ev.timeText}
            </Text>
          </HStack>
        ))}
      </VStack>
    </Link>
  )
}

function HourlyRow({
  model,
  config,
  isLarge,
}: {
  model: WidgetModel
  config: WidgetConfig
  isLarge: boolean
}) {
  const fg = getTextColor(config)
  if (model.hourly.length === 0) {
    return (
      <Text
        font={11}
        foregroundStyle={fg}
        opacity={0.85}
        lineLimit={2}
        frame={{ maxWidth: "infinity", alignment: "leading" }}
      >
        {model.bottomText}
      </Text>
    )
  }
  return (
    <HStack
      alignment="center"
      spacing={4}
      frame={{ maxWidth: "infinity" }}
    >
      {model.hourly.slice(0, 5).map((item, idx) => (
        <VStack
          key={`${item.label}-${idx}`}
          alignment="center"
          spacing={isLarge ? 4 : 2}
          frame={{ maxWidth: "infinity" }}
        >
          <Text
            font={isLarge ? 12 : 11}
            fontWeight={idx === 0 ? "bold" : "regular"}
            foregroundStyle={fg}
            opacity={idx === 0 ? 1 : 0.92}
            lineLimit={1}
            minScaleFactor={0.75}
          >
            {item.label}
          </Text>
          <Image
            systemName={item.symbol}
            resizable
            scaleToFit
            foregroundStyle={symbolColor(item.symbol)}
            frame={{
              width: isLarge ? 26 : 17,
              height: isLarge ? 26 : 17,
            }}
          />
          <Text
            font={isLarge ? 13 : 11}
            foregroundStyle={fg}
            monospacedDigit
            lineLimit={1}
          >
            {item.temp}°
          </Text>
        </VStack>
      ))}
    </HStack>
  )
}

function DailyRow({
  model,
  config,
  isLarge,
}: {
  model: WidgetModel
  config: WidgetConfig
  isLarge: boolean
}) {
  const fg = getTextColor(config)
  if (model.daily.length === 0) return null
  return (
    <HStack
      alignment="center"
      spacing={6}
      frame={{ maxWidth: "infinity" }}
    >
      {model.daily.slice(0, 5).map((d, idx) => (
        <VStack
          key={`${d.weekday}-${idx}`}
          alignment="center"
          spacing={isLarge ? 4 : 2}
          frame={{ maxWidth: "infinity" }}
        >
          <Text
            font={isLarge ? 12 : 11}
            fontWeight={d.isToday ? "bold" : "regular"}
            foregroundStyle={fg}
            opacity={d.isToday ? 1 : 0.92}
            lineLimit={1}
            minScaleFactor={0.75}
          >
            {d.weekday}
          </Text>
          <Image
            systemName={d.symbol}
            resizable
            scaleToFit
            foregroundStyle={symbolColor(d.symbol)}
            frame={{
              width: isLarge ? 22 : 15,
              height: isLarge ? 22 : 15,
            }}
          />
          <HStack alignment="center" spacing={1}>
            <Text font={isLarge ? 12 : 10} foregroundStyle={fg} opacity={0.62} monospacedDigit lineLimit={1}>
              {d.min}°
            </Text>
            <Text font={isLarge ? 12 : 10} foregroundStyle={fg} opacity={0.45} lineLimit={1}>/</Text>
            <Text font={isLarge ? 12 : 10} fontWeight="semibold" foregroundStyle={fg} monospacedDigit lineLimit={1}>
              {d.max}°
            </Text>
          </HStack>
        </VStack>
      ))}
    </HStack>
  )
}

function SmallWeatherWidget({
  model,
  config,
}: {
  model: WidgetModel
  config: WidgetConfig
}) {
  const fg = getTextColor(config)
  const district = model.locationArea?.district || model.locationArea?.city || "天气"
  return (
    <VStack
      alignment="leading"
      spacing={6}
      padding={12}
      frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" }}
      widgetBackground={withBgModifier(config, model)}
    >
      <HStack alignment="center">
        <VStack alignment="leading" spacing={1}>
          <Text font={12} fontWeight="semibold" foregroundStyle={fg} lineLimit={1}>
            {district}
          </Text>
          <Text font={10} foregroundStyle={fg} opacity={0.85} lineLimit={1}>
            {model.weekDayText} {model.lunarText}
          </Text>
        </VStack>
        <Spacer />
        <Image
          systemName={model.realtimeSymbol}
          resizable
          scaleToFit
          foregroundStyle={fg}
          frame={{ width: 22, height: 22 }}
        />
      </HStack>

      <HStack alignment="firstTextBaseline" spacing={6}>
        <Text font={34} foregroundStyle={fg} monospacedDigit>
          {model.currentTemp}°
        </Text>
        <Spacer />
        <VStack alignment="trailing" spacing={2}>
          <AqiBadge model={model} />
          <Text font={10} foregroundStyle={fg} opacity={0.9} monospacedDigit>
            {model.todayMin}° / {model.todayMax}°
          </Text>
        </VStack>
      </HStack>

      <Spacer />

      <Text font={10} foregroundStyle={fg} opacity={0.9} lineLimit={2}>
        {model.bottomText}
      </Text>
    </VStack>
  )
}

function MediumOrLargeWeatherWidget({
  model,
  config,
  isLarge,
}: {
  model: WidgetModel
  config: WidgetConfig
  isLarge: boolean
}) {
  const fg = getTextColor(config)
  const width = Widget.displaySize.width
  const height = Widget.displaySize.height
  const compact = width < 340
  const padH = compact ? 14 : 18
  const padV = isLarge ? 16 : 8
  const leftWidth = Math.round((width - padH * 2 - 14) * 0.37)
  const district =
    model.locationArea?.district || model.locationArea?.city || "定位中"
  // 中号宽度有限，只显示区县，避免道路名把 AQI 徽标挤截断
  const locationText = district
  // 中号右栏约 200pt：降水文字出现时顶栏多一项，原 9pt 均匀间距会把
  // 「体感温度」挤成省略号。此时收紧分组间距、降水字号降一档；
  // 现象名较长或降水文字较长时再省去「体感」二字（温度计图标仍在），
  // 保证温度数字完整显示。无降水时布局与 1.3.7 一致。
  const compactTop = !isLarge && Boolean(model.precipText)
  const hideApparentLabel =
    compactTop &&
    (model.conditionText.length >= 3 || model.precipText.length >= 8)

  return (
    <VStack
      alignment="leading"
      spacing={isLarge ? 10 : 4}
      padding={{ horizontal: padH, vertical: padV }}
      frame={{ width, height, alignment: "topLeading" }}
      widgetBackground={withBgModifier(config, model)}
    >
      <HStack
        alignment="top"
        spacing={14}
        frame={{ maxWidth: "infinity" }}
      >
        {/* 左栏：位置 / 大温度 / 高低温 / 日程 */}
        <VStack
          alignment="leading"
          spacing={isLarge ? 8 : 4}
          frame={{ width: leftWidth, alignment: "topLeading" }}
        >
          <VStack alignment="leading" spacing={1} frame={{ maxWidth: "infinity", alignment: "leading" }}>
            <HStack alignment="center" spacing={6} frame={{ maxWidth: "infinity" }}>
              {config.isShowLocation ? (
                <Text
                  font={isLarge ? 15 : 13}
                  fontWeight="semibold"
                        foregroundStyle={fg}
                  lineLimit={1}
                  minScaleFactor={0.7}
                >
                  {locationText}
                </Text>
              ) : null}
              <AqiBadge model={model} />
              <Spacer />
            </HStack>
            {config.isShowLocation && model.locationArea?.detail ? (
              <Text
                font={isLarge ? 11 : 10}
                foregroundStyle={fg}
                opacity={0.82}
                lineLimit={1}
                minScaleFactor={0.62}
                frame={{ maxWidth: "infinity", alignment: "leading" }}
              >
                {model.locationArea.detail}
              </Text>
            ) : null}
          </VStack>

          <EventList
            model={model}
            config={config}
            maxItems={isLarge ? 5 : 3}
            fontSize={isLarge ? 13 : 12}
          />
        </VStack>

        {/* 右栏：天气现象 / 日期 / 逐小时 */}
        <Link url="https://caiyunapp.com/weather/" buttonStyle="plain">
          <VStack
            alignment="leading"
            spacing={isLarge ? 9 : 4}
            frame={{ maxWidth: "infinity", alignment: "topLeading" }}
          >
            <HStack alignment="center" spacing={6} frame={{ maxWidth: "infinity" }}>
              <HStack alignment="center" spacing={compactTop ? 6 : 9}>
                <Image
                  systemName={model.realtimeSymbol}
                  resizable
                  scaleToFit
                  foregroundStyle={symbolColor(model.realtimeSymbol)}
                  frame={{
                    width: isLarge ? 28 : 17,
                    height: isLarge ? 28 : 17,
                  }}
                />
                <Text
                  font={isLarge ? 23 : 16}
                  fontWeight="semibold"
                  foregroundStyle={fg}
                  lineLimit={1}
                  minScaleFactor={0.75}
                >
                  {model.conditionText}
                </Text>
                {model.precipText ? (
                  <Text
                    font={isLarge ? 15 : 10}
                    foregroundStyle={fg}
                    opacity={0.72}
                    monospacedDigit
                    lineLimit={1}
                    minScaleFactor={0.7}
                  >
                    {model.precipText}
                  </Text>
                ) : null}
              </HStack>
              <Spacer />
              <HStack alignment="center" spacing={compactTop ? 6 : 8}>
                {model.apparentTemp != null ? (
                  <HStack alignment="center" spacing={2}>
                    <Image
                      systemName="thermometer.medium"
                      resizable
                      scaleToFit
                      foregroundStyle={"#F97316" as Color}
                      opacity={0.85}
                      frame={{ width: 10, height: 10 }}
                    />
                    <Text
                      font={isLarge ? 12 : 10}
                      foregroundStyle={fg}
                      opacity={0.9}
                      monospacedDigit
                      lineLimit={1}
                      minScaleFactor={0.85}
                    >
                      {hideApparentLabel ? "" : "体感"}{model.apparentTemp}°
                    </Text>
                  </HStack>
                ) : null}
                {model.humidityPercent != null ? (
                  <HStack alignment="center" spacing={2}>
                    <Image
                      systemName="drop.fill"
                      resizable
                      scaleToFit
                      foregroundStyle={"#3B82F6" as Color}
                      opacity={0.85}
                      frame={{ width: 10, height: 10 }}
                    />
                    <Text
                      font={isLarge ? 12 : 10}
                      foregroundStyle={fg}
                      opacity={0.9}
                      monospacedDigit
                      lineLimit={1}
                      minScaleFactor={0.85}
                    >
                      {model.humidityPercent}%
                    </Text>
                  </HStack>
                ) : null}
              </HStack>
            </HStack>

            <Text
              font={isLarge ? 16 : 11.5}
              fontWeight="medium"
              foregroundStyle={fg}
              opacity={0.95}
              lineLimit={1}
              minScaleFactor={0.72}
              frame={{ maxWidth: "infinity", alignment: "leading" }}
            >
              {model.dateLine}
            </Text>

            <Divider />

            <HourlyRow model={model} config={config} isLarge={isLarge} />

          </VStack>
        </Link>
      </HStack>

      {isLarge ? <Spacer /> : null}

      {isLarge && model.isAlert ? (
        <Text
          font={11}
          foregroundStyle={ALERT_COLOR as Color}
          lineLimit={1}
          minScaleFactor={0.62}
          frame={{ maxWidth: "infinity", alignment: "leading" }}
        >
          {model.bottomText}
        </Text>
      ) : null}

      <Divider />

      <DailyRow model={model} config={config} isLarge={isLarge} />

      {!isLarge && model.bottomText ? (
        <Text
          font={10.5}
          foregroundStyle={(model.isAlert ? ALERT_COLOR : fg) as Color}
          opacity={model.isAlert ? 1 : 0.55}
          lineLimit={1}
          minScaleFactor={0.65}
          frame={{ maxWidth: "infinity", alignment: "center" }}
        >
          {model.bottomText}
        </Text>
      ) : null}

      {isLarge ? (
        <VStack alignment="leading" spacing={4} frame={{ maxWidth: "infinity" }}>
          <Divider />
          <Text
            font={11}
            foregroundStyle={(model.isAlert ? ALERT_COLOR : fg) as Color}
            opacity={0.9}
            lineLimit={2}
            minScaleFactor={0.8}
          >
            {model.bottomText}
          </Text>
          <Text font={11} foregroundStyle={fg} opacity={0.8}>
            数据更新于 {model.updatedAt} · {model.dateTitle}
          </Text>
        </VStack>
      ) : null}
    </VStack>
  )
}

function AccessoryWeatherWidget({
  model,
}: {
  model: WidgetModel
}) {
  return (
    <HStack alignment="center" spacing={6}>
      <Image
        systemName={model.realtimeSymbol}
        resizable
        scaleToFit
        frame={{ width: 20, height: 20 }}
      />
      <VStack alignment="leading" spacing={1}>
        <Text font={13} fontWeight="semibold" lineLimit={1}>
          {model.currentTemp}° · AQI {model.aqiValue} {model.aqiDesc}
        </Text>
        <Text font={10} lineLimit={1}>
          {model.events[0] ? model.events[0].title : model.bottomText}
        </Text>
      </VStack>
    </HStack>
  )
}

export function WeatherWidgetView({
  model,
  config,
}: {
  model: WidgetModel
  config: WidgetConfig
}) {
  const family = Widget.family
  if (family === "systemSmall") {
    return <SmallWeatherWidget model={model} config={config} />
  }
  if (family === "accessoryRectangular" || family === "accessoryCircular" || family === "accessoryInline") {
    return <AccessoryWeatherWidget model={model} />
  }
  const isLarge =
    family === "systemLarge" ||
    family === "systemExtraLarge" ||
    family === "systemExtraLargePortrait"
  return <MediumOrLargeWeatherWidget model={model} config={config} isLarge={isLarge} />
}
