// Where the list of targets comes from.
//
// Default: ./campaigns.json next to index.html (written by `npm run target`).
// If app-config.json has a "backendBaseUrl", the list is fetched from
// `${backendBaseUrl}/api/public/image-target-campaigns` instead — the same endpoint the flat
// scanalive page uses, so curved campaigns can live in the same backend (type: CYLINDER /
// CONICAL plus the curved properties).
async function loadAppConfig() {
  try {
    const r = await fetch('app-config.json', {cache: 'no-store'})
    if (!r.ok) return {}
    return await r.json()
  } catch {
    return {}
  }
}

export async function fetchAllImageTargetCampaigns() {
  const {backendBaseUrl} = await loadAppConfig()
  const url = backendBaseUrl
    ? `${backendBaseUrl}/api/public/image-target-campaigns`
    : 'campaigns.json'
  const res = await fetch(url, {cache: 'no-store'})
  if (!res.ok) throw new Error(`failed to load campaigns from ${url}`)
  const data = await res.json()
  return data.campaigns || []
}
