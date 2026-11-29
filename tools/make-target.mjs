#!/usr/bin/env node
// 非互動版的曲面追蹤目標產生器（使用 tools/lib/target-image，MIT 授權，授權檔在該資料夾）。
// 產出 image-targets/<name>.json + 灰階/縮圖等檔案，並把這個目標登記到 campaigns.json。
//
// 圓柱（直筒瓶身）：
//   npm run target -- --image label.jpg --name wine01 --type cylinder \
//     --circumference 235 --label-width 150 --video videos/wine01.mp4
//
// 圓錐（上寬下窄或上窄下寬的瓶身／杯身），label 圖必須是「印刷用的扇形展開圖」：
//   npm run target -- --image cup.png --name cup01 --type cone \
//     --wider top --outer-radius 1800 --inner-radius 1100 --arc-angle 120 --video videos/cup01.mp4
//
// 平面（跟原本 scanalive 一樣）：
//   npm run target -- --image poster.jpg --name poster01 --type flat --video videos/poster01.mp4
//
// 共用選項：
//   --video <url>     偵測到後要播的影片（相對路徑或 https URL，跨網域需開 CORS）
//   --wrap label|crop|full   影片包覆範圍：整張標籤（預設）／只有追蹤區域／整圈 360°
//   --title <文字>     顯示用名稱（選填）
//   --no-register      只產生追蹤檔，不寫入 campaigns.json
//   --force            覆蓋已存在的檔案
import fs from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import sharp from 'sharp'

import {applyCrop} from './lib/target-image/apply.js'
import {getDefaultCrop} from './lib/target-image/crop.js'
import {
  computePixelPointsFromRadius, getUnconifiedData,
} from './lib/target-image/unconify.js'
import {
  getCircumferenceRatio, getConinessForRadii, getTargetCircumferenceBottom,
} from './lib/target-image/curved-geometry.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const {values: args} = parseArgs({
  options: {
    'image': {type: 'string'},
    'name': {type: 'string'},
    'type': {type: 'string', default: 'cylinder'},
    'unit': {type: 'string', default: 'mm'},
    'circumference': {type: 'string'},
    'label-width': {type: 'string'},
    'wider': {type: 'string', default: 'top'},
    'outer-radius': {type: 'string'},
    'inner-radius': {type: 'string'},
    'arc-angle': {type: 'string'},
    'video': {type: 'string'},
    'wrap': {type: 'string', default: 'label'},
    'title': {type: 'string'},
    'no-register': {type: 'boolean', default: false},
    'force': {type: 'boolean', default: false},
    'out': {type: 'string', default: path.join(root, 'image-targets')},
    'help': {type: 'boolean', short: 'h', default: false},
  },
})

const die = (msg) => {
  console.error(`錯誤：${msg}\n（用 --help 看用法）`)
  process.exit(1)
}

if (args.help) {
  const src = await fs.readFile(fileURLToPath(import.meta.url), 'utf8')
  console.log(src.split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n'))
  process.exit(0)
}

if (!args.image) die('缺少 --image')
if (!args.name || !/^[a-zA-Z0-9_-]+$/.test(args.name)) {
  die('--name 必填，只能用英數字、- 和 _')
}
if (!['label', 'crop', 'full'].includes(args.wrap)) die('--wrap 只能是 label、crop 或 full')

const num = (key, {min = 0, allowZero = false} = {}) => {
  const v = Number(args[key])
  if (args[key] === undefined || !Number.isFinite(v)) die(`缺少或無效的 --${key}`)
  if (allowZero ? v < min : v <= min) die(`--${key} 必須大於 ${min}`)
  return v
}

// Bottle labels are usually landscape; the engine stores the 3:4 trackable crop rotated in
// that case. Matches the CLI's "Use default crop? yes" path.
const defaultCrop = meta => getDefaultCrop(meta, meta.width >= meta.height)

const buildCylinder = (meta) => {
  const cylinderCircumference = num('circumference')
  const targetCircumference = num('label-width')
  if (targetCircumference > cylinderCircumference) {
    die('標籤寬度不能大於瓶身圓周')
  }
  return {
    type: 'CYLINDER',
    properties: {
      ...defaultCrop(meta),
      targetCircumferenceTop: targetCircumference,
      cylinderCircumferenceTop: cylinderCircumference,
      cylinderCircumferenceBottom: cylinderCircumference,
      cylinderSideLength: (meta.height / meta.width) * targetCircumference,
      arcAngle: (targetCircumference / cylinderCircumference) * 360,
      coniness: 0,
      inputMode: 'ADVANCED',
      unit: args.unit,
    },
  }
}

const buildCone = (meta) => {
  if (!['top', 'bottom'].includes(args.wider)) die('--wider 只能是 top 或 bottom')
  const outerRadius = num('outer-radius')
  const innerRadius = num('inner-radius', {allowZero: true})
  const arcAngle = num('arc-angle')
  if (arcAngle > 360) die('--arc-angle 不能大於 360')
  if (innerRadius >= outerRadius) die('--inner-radius 必須小於 --outer-radius')

  const isFez = args.wider === 'bottom'
  const topRadius = isFez ? -outerRadius : outerRadius
  const bottomRadius = innerRadius
  const points = computePixelPointsFromRadius(topRadius, bottomRadius, meta.width)
  const {outputHeight} = getUnconifiedData(points, meta.width)
  const geometryMeta = {width: meta.width, height: outputHeight}

  const cylinderCircumferenceTop = 100
  const targetCircumferenceTop = (cylinderCircumferenceTop * arcAngle) / 360
  const cylinderCircumferenceBottom =
    cylinderCircumferenceTop / getCircumferenceRatio(topRadius, bottomRadius)
  const widerTargetCircumference = Math.max(
    targetCircumferenceTop,
    getTargetCircumferenceBottom(
      targetCircumferenceTop, cylinderCircumferenceTop, cylinderCircumferenceBottom
    )
  )
  return {
    type: 'CONICAL',
    properties: {
      ...defaultCrop(geometryMeta),
      cylinderCircumferenceTop,
      cylinderCircumferenceBottom,
      targetCircumferenceTop,
      cylinderSideLength: widerTargetCircumference * (geometryMeta.height / geometryMeta.width),
      coniness: getConinessForRadii(topRadius, bottomRadius),
      arcAngle,
      inputMode: 'ADVANCED',
      unit: args.unit,
      topRadius,
      bottomRadius,
    },
  }
}

const buildFlat = meta => ({type: 'PLANAR', properties: defaultCrop(meta)})

const image = sharp(path.resolve(args.image))
const {autoOrient: meta} = await image.metadata()

const builders = {cylinder: buildCylinder, cone: buildCone, flat: buildFlat}
const build = builders[args.type]
if (!build) die('--type 只能是 cylinder、cone 或 flat')
const crop = build(meta)

// image-target-cli 1.0.0 on npm reads `crop.geometry`; the newer source on GitHub reads
// `crop.properties`. Pass both so either version works.
const {dataPath} = await applyCrop(
  image, {...crop, geometry: crop.properties}, args.out, args.name, args.force
)
const targetJson = JSON.parse(await fs.readFile(dataPath, 'utf8'))
console.log(`✔ 追蹤目標已產生：${path.relative(root, dataPath)}`)
if (crop.type !== 'PLANAR') {
  console.log(`  類型 ${crop.type}，標籤包覆角度 ${crop.properties.arcAngle.toFixed(1)}°`)
}

if (!args['no-register']) {
  const campaignsPath = path.join(root, 'campaigns.json')
  let data = {campaigns: []}
  try {
    data = JSON.parse(await fs.readFile(campaignsPath, 'utf8'))
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
  const entry = {
    id: args.name,
    name: targetJson.name,
    title: args.title || args.name,
    type: targetJson.type,
    imagePath: targetJson.imagePath,
    properties: targetJson.properties,
    video_url: args.video || '',
    wrap: args.wrap,
  }
  const i = data.campaigns.findIndex(c => c.id === entry.id)
  if (i >= 0) data.campaigns[i] = entry
  else data.campaigns.push(entry)
  await fs.writeFile(campaignsPath, `${JSON.stringify(data, null, 2)}\n`)
  console.log(`✔ 已登記到 campaigns.json（共 ${data.campaigns.length} 個目標）`)
  if (!entry.video_url) console.log('  ⚠ 還沒有設定 --video，偵測到時不會播放任何東西')
}
