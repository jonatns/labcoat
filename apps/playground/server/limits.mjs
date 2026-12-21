// One instance per serving VM. Only the gateway can reach the loopback API.
export function createLimits(now = Date.now) {
  const requests = new Map()
  let total = 0
  let runs = 0
  const start = now()
  return (req, res, next) => {
    const key = req.get('X-Client')
    if (!key || !/^[a-f0-9]{64}$/.test(key))
      return res.status(403).json({ message: 'Missing client identity.' })
    const ts = now()
    const run = req.path === '/run'
    if (total >= 600 || (run && runs >= 60)) {
      const seconds = Math.max(1, Math.ceil((start + 1200000 - ts) / 1000))
      return res
        .set('Retry-After', String(seconds))
        .status(429)
        .json({
          message: 'Playground capacity reached. Try again in ' + Math.ceil(seconds / 60) + ' min.',
        })
    }
    const recent = (requests.get(key) || []).filter((ev) => ts - ev.ts < 60000)
    if (recent.length >= 40 || (run && recent.filter((ev) => ev.run).length >= 5))
      return res
        .set('Retry-After', '60')
        .status(429)
        .json({ message: 'Limit of 5 runs and 40 API requests per minute. Try again in one minute.' })
    recent.push({ ts, run })
    requests.set(key, recent)
    total++
    if (run) runs++
    return next()
  }
}
