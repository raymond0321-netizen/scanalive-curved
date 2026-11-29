// Browser compatibility, with mainland-China phones in mind.
//
// * Detects in-app browsers (WeChat, QQ, Weibo, Alipay, DingTalk, Douyin, Baidu, …). Many of them
//   cannot open the camera from a web page; when that happens we show a clear "open in your
//   browser" guide (pointing at the ⋯ menu) instead of a blank screen or an English error.
// * Checks the features the AR engine needs (HTTPS, camera API, WebAssembly, WebGL) before
//   starting, and explains in Chinese what to do when one is missing.
// * Android WeChat / QQ use the X5 / XWeb engine, which hijacks <video> into its own full-screen
//   player unless told otherwise — that would break the video texture. `prepareVideo` adds the
//   attributes that keep it inline.
// * WeChat on iOS only allows media to start inside its WeixinJSBridgeReady callback.
// * UI text follows the phone language: Simplified Chinese for zh-CN / zh-SG / zh-Hans,
//   Traditional Chinese otherwise.

const ua = navigator.userAgent || ''

export const env = {
  ios: /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1),
  android: /Android/i.test(ua),
  wechat: /MicroMessenger/i.test(ua),
  wecom: /wxwork/i.test(ua),
  qq: /\bQQ\/[\d.]+/i.test(ua),   // QQ app's web view (QQ Browser says "MQQBrowser/", not "QQ/")
  weibo: /Weibo/i.test(ua),
  alipay: /AlipayClient/i.test(ua),
  dingtalk: /DingTalk/i.test(ua),
  douyin: /aweme|BytedanceWebview|ByteLocale/i.test(ua),
  baiduApp: /baiduboxapp/i.test(ua),
  x5: /TBS\/|XWEB\/|MQQBrowser/i.test(ua),
}
env.mobile = env.ios || env.android || /Mobile|HarmonyOS|OpenHarmony/i.test(ua)
env.inApp = env.wechat || env.wecom || env.qq || env.weibo || env.alipay || env.dingtalk ||
  env.douyin || env.baiduApp
env.appName = env.wechat ? '微信' : env.wecom ? '企业微信' : env.qq ? 'QQ' : env.weibo ? '微博'
  : env.alipay ? '支付宝' : env.dingtalk ? '钉钉' : env.douyin ? '抖音' : env.baiduApp ? '百度' : ''

const langs = [...(navigator.languages || []), navigator.language || ''].map(l => l.toLowerCase())
export const simplified = langs.some(l => /^zh-(cn|sg|hans)/.test(l))

const STRINGS = {
  scan: ['將鏡頭對準瓶身貼紙，慢慢轉動瓶子', '将镜头对准瓶身贴纸，慢慢转动瓶子'],
  found: ['已偵測到瓶身 ✓', '已识别瓶身 ✓'],
  soundOff: ['🔇 點一下開聲音', '🔇 点一下开声音'],
  soundOn: ['🔊 聲音開啟', '🔊 声音已开启'],
  share: ['分享', '分享'],
  loadFailTitle: ['目前無法載入追蹤圖片', '目前无法加载识别图片'],
  loadFailBody: ['請稍後再試，或聯繫活動主辦方。', '请稍后再试，或联系活动主办方。'],
  emptyTitle: ['目前沒有已上傳的追蹤圖片', '目前没有已上传的识别图片'],
  emptyBody: ['請聯繫活動主辦方確認活動是否已上架。', '请联系活动主办方确认活动是否已上架。'],
  desktopTitle: ['請用手機開啟', '请用手机打开'],
  desktopBody: ['這個 AR 體驗需要手機相機。請用手機瀏覽器打開這個網址。', '这个 AR 体验需要手机相机，请用手机浏览器打开这个网址。'],
  httpsTitle: ['需要安全連線', '需要安全连接'],
  httpsBody: ['請用 https:// 開頭的網址開啟。', '请使用 https:// 开头的网址打开。'],
  inAppTitle: ['請在瀏覽器中開啟', '请在浏览器中打开'],
  inAppBody: [
    '{app}內建的瀏覽器無法使用相機。請點右上角「⋯」，選擇「在瀏覽器開啟」。',
    '{app}内置浏览器无法使用相机。请点击右上角「⋯」，选择「在浏览器打开」。',
  ],
  inAppTip: ['建議使用：Safari、Chrome 或手機內建瀏覽器', '推荐使用：Safari、Chrome 或手机自带浏览器'],
  unsupportedTitle: ['這個瀏覽器不支援 AR', '这个浏览器不支持 AR'],
  unsupportedBody: [
    '請改用 Safari（iPhone）或 Chrome、手機內建瀏覽器（Android），並更新到最新版本。',
    '请改用 Safari（iPhone）或 Chrome、手机自带浏览器（安卓），并更新到最新版本。',
  ],
  cameraTitle: ['無法開啟相機', '无法打开相机'],
  cameraBody: [
    '請允許這個網頁使用相機：到手機「設定」裡找到這個瀏覽器，開啟「相機」權限，再重新整理頁面。',
    '请允许这个网页使用相机：到手机「设置」里找到这个浏览器，打开「相机」权限，然后刷新页面。',
  ],
  reload: ['重新整理', '刷新页面'],
}

export function t(key, vars = {}) {
  const s = STRINGS[key][simplified ? 1 : 0]
  return s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '')
}

// Full-screen message. Values are always set as text, never as HTML.
export function showMessage(title, body, {tip, arrow = false, reload = false} = {}) {
  const el = document.getElementById('fullscreen-message')
  el.replaceChildren()
  if (arrow) {
    const a = document.createElement('div')
    a.className = 'open-in-browser-arrow'
    a.textContent = '↗'
    el.append(a)
  }
  const h = document.createElement('h1')
  h.textContent = title
  const p = document.createElement('p')
  p.textContent = body
  el.append(h, p)
  if (tip) {
    const small = document.createElement('p')
    small.className = 'tip'
    small.textContent = tip
    el.append(small)
  }
  if (reload) {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = t('reload')
    b.addEventListener('click', () => location.reload())
    el.append(b)
  }
  el.classList.add('show')
  const hint = document.getElementById('hint')
  if (hint) hint.style.display = 'none'
}

export function showOpenInBrowser() {
  showMessage(t('inAppTitle'), t('inAppBody', {app: env.appName}), {tip: t('inAppTip'), arrow: true})
}

function hasWebGL() {
  try {
    const c = document.createElement('canvas')
    return !!(window.WebGLRenderingContext &&
      (c.getContext('webgl') || c.getContext('experimental-webgl')))
  } catch {
    return false
  }
}

// Returns true when the page can try to start AR; otherwise shows a message and returns false.
export function checkSupport() {
  if (new URLSearchParams(location.search).has('nocheck')) return true
  if (!env.mobile && navigator.maxTouchPoints === 0) {
    showMessage(t('desktopTitle'), t('desktopBody'))
    return false
  }
  if (window.isSecureContext === false) {
    showMessage(t('httpsTitle'), t('httpsBody'))
    return false
  }
  const camera = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)
  if (!camera) {
    if (env.inApp) showOpenInBrowser()
    else showMessage(t('unsupportedTitle'), t('unsupportedBody'))
    return false
  }
  if (typeof WebAssembly !== 'object' || !hasWebGL()) {
    if (env.inApp) showOpenInBrowser()
    else showMessage(t('unsupportedTitle'), t('unsupportedBody'))
    return false
  }
  return true
}

// Camera could not be opened after starting (permission denied, in-app restriction, …).
export function watchCamera(scene) {
  scene.addEventListener('camerastatuschange', ({detail}) => {
    if (!detail || (detail.status !== 'failed' && detail.status !== 'denied')) return
    if (env.inApp) showOpenInBrowser()
    else showMessage(t('cameraTitle'), t('cameraBody'), {reload: true})
  })
}

// Keep the video inline (as a texture) on X5 / XWeb and other Chinese browsers.
export function prepareVideo(video) {
  video.setAttribute('playsinline', '')
  video.setAttribute('webkit-playsinline', '')
  video.setAttribute('x5-playsinline', '')
  video.setAttribute('x5-video-player-type', 'h5')
  video.setAttribute('x5-video-player-fullscreen', 'false')
  video.setAttribute('x5-video-orientation', 'portrait')
  video.setAttribute('t7-video-player-type', 'inline')   // Baidu
  video.disablePictureInPicture = true
}

// WeChat (iOS especially) only lets media start from inside WeixinJSBridgeReady.
export function whenWeixinReady(cb) {
  if (!env.wechat && !env.wecom) return
  if (window.WeixinJSBridge) cb()
  else document.addEventListener('WeixinJSBridgeReady', cb, false)
}
document.documentElement.lang = simplified ? 'zh-Hans' : 'zh-Hant'
