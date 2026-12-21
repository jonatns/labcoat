import { useState, useEffect, useRef } from 'react'
import type { Entry, Issue, Sandbox } from './types'
import type { Example } from './examples'
import { BrowserRuntime, type Preview } from './browser'

const sourceKey = 'labcoat.source.v1'
const sessionKey = 'labcoat.session.v1'
export const bytes = (n: number) => (n / 1024).toFixed(1) + ' KiB'
export const duration = (n: number) => (n < 1000 ? n + ' ms' : (n / 1000).toFixed(2) + ' s')
export const clock = (t: number) => new Date(t).toTimeString().slice(0, 8)
export const title = (s: string) => s.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase())
export const short = (s: string) => s.slice(0, 7) + '…' + s.slice(-5)

class Failure extends Error {
  constructor(
    message: string,
    public status: number,
    public issues: Issue[],
  ) {
    super(message)
  }
}
async function api(path: string, id?: string, body?: object) {
  const res = await fetch((import.meta.env.VITE_HOSTED === '1' ? '/api/play?op=' : '/api/') + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'X-Playground': '1', 'X-Sandbox': id ?? '' },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: 'Playground unavailable. Try again.' }))
    throw new Failure(err.message, res.status, err.diagnostics || [])
  }
  return res
}
export async function download(
  kind: 'export' | 'wasm' | 'abi',
  example: Example,
  source: string,
  id?: string,
) {
  const blob =
    kind === 'export'
      ? (await import('./export')).projectArchive(example, source)
      : await (await api('artifacts/' + kind, id)).blob()
  const a = document.createElement('a')
  const name = example.id
  a.download = { export: 'labcoat-' + name + '.zip', wasm: name + '.wasm', abi: name + '.abi.json' }[
    kind
  ]
  a.href = URL.createObjectURL(blob)
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 3000)
}

export function usePlayground(example: Example, phone: boolean) {
  const starter = example.source
  const savedKey = example.id === 'counter' ? sourceKey : sourceKey + '.' + example.id
  const [preview, setPreview] = useState<Preview>()
  const runtime = useRef<BrowserRuntime | undefined>(undefined)
  const [source, setSource] = useState(() => localStorage.getItem(savedKey) ?? starter)
  const [contract, setContract] = useState<Sandbox>()
  const [built, setBuilt] = useState('')
  const [busy, setBusy] = useState('')
  const [logs, setLogs] = useState<Entry[]>([])
  const [issues, setIssues] = useState<Issue[]>([])
  const [error, setError] = useState('')
  const [hasSaved, setHasSaved] = useState(true)
  const lock = useRef(false)
  const draft = useRef(source)
  const dirty = source !== built
  function log(text: string, tone: Entry['tone'] = 'info', time = Date.now()) {
    setLogs((old) => [...old.slice(-149), { text, tone, time }])
  }
  function invalidate() {
    setContract(undefined)
    setBuilt('')
    sessionStorage.removeItem(sessionKey)
    sessionStorage.removeItem(sessionKey + '.source')
  }
  function fail(e: unknown) {
    const message = e instanceof Error ? e.message : 'Unable to reach Labcoat.'
    if (e instanceof Failure) {
      setIssues(e.issues)
      if (e.status === 410) invalidate()
    }
    setError(message)
    log(message, 'error')
  }
  function edit(value: string) {
    if (value !== starter && runtime.current) {
      runtime.current.stop()
      runtime.current = undefined
      setPreview(undefined)
      log('Browser preview ended. Press Run to compile your edits on regtest.')
    }
    draft.current = value
    setSource(value)
    setIssues([])
    setError('')
    try {
      localStorage.setItem(savedKey, value)
      setHasSaved(true)
    } catch {
      setHasSaved(false)
    }
  }
  async function run(code = source, restore = false) {
    if (lock.current) return
    lock.current = true
    setBusy('run')
    setError('')
    setIssues([])
    setLogs([])
    const id = sessionStorage.getItem(sessionKey) || undefined
    const start = Date.now()
    try {
      let data: Sandbox | undefined
      if (restore && id) {
        data = await (await api('session', id)).json()
      }
      if (!data) {
        log('Compiling ' + example.name + ' to WebAssembly…')
        data = (await (await api('run', id, { source: code, previous: id })).json()) as Sandbox
        log(
          'Build successful · ' +
            bytes(data.size) +
            (data.cached ? ' · cached' : ' · ' + duration(data.buildMs)),
          'ok',
          start + data.buildMs,
        )
        log('Deployed ' + data.abi.contract + ' to Labcoat Network · ' + data.alkane, 'ok')
        log('Ready to interact · ' + duration(data.runMs), 'ok')
      } else log('Reconnected to ' + data.abi.contract + ' · ' + data.alkane, 'ok')
      runtime.current?.stop()
      runtime.current = undefined
      setPreview(undefined)
      setContract(data)
      setBuilt(code)
      if (draft.current === code) setIssues(data.diagnostics)
      if (new URLSearchParams(location.search).get('mode') === 'browser') {
        const url = new URL(location.href)
        url.searchParams.delete('mode')
        history.replaceState(null, '', url)
      }
      sessionStorage.setItem(sessionKey, data.id)
      sessionStorage.setItem(sessionKey + '.source', code)
    } catch (e) {
      if (draft.current === code) fail(e)
      else log('Prior build failed. Run again to build the current draft.', 'warning')
    } finally {
      setBusy('')
      lock.current = false
    }
  }
  async function tryBrowser() {
    if (lock.current || draft.current !== starter || contract) return
    lock.current = true
    setBusy('preview')
    setLogs([])
    setError('')
    setIssues([])
    setPreview(undefined)
    runtime.current?.stop()
    let worker: BrowserRuntime | undefined
    runtime.current = undefined
    try {
      worker = new BrowserRuntime(example)
      runtime.current = worker
      const first = await worker.start()
      if (worker !== runtime.current) return
      if (first.error) throw Error(first.error)
      setPreview({ count: first.count, calls: [first] })
      log(example.name + ' initialized from precompiled WASM in this browser.', 'ok')
      log('Local calls use temporary storage. Press Run to deploy on regtest.')
    } catch (e) {
      worker?.stop()
      if (worker === runtime.current) {
        runtime.current = undefined
        fail(e)
      }
    } finally {
      lock.current = false
      setBusy('')
    }
  }
  async function call(name: string, values: string[] = []) {
    if (preview && runtime.current && !lock.current) {
      const worker = runtime.current
      lock.current = true
      setBusy(name)
      setError('')
      try {
        const result = await worker.call(name, values)
        if (worker !== runtime.current) return
        setPreview({
          count: result.count,
          calls: name === 'get_count' ? preview.calls : [result, ...preview.calls].slice(0, 80),
        })
        if (result.error) setError(result.error)
        log(
          name + '(' + values.join(', ') + ') → ' + (result.error ?? result.count),
          result.error ? 'error' : 'ok',
        )
      } catch (e) {
        if (worker === runtime.current) fail(e)
      } finally {
        lock.current = false
        setBusy('')
      }
      return
    }
    if (lock.current || dirty || !contract) return
    lock.current = true
    setBusy(name)
    setError('')
    log('Calling ' + name + '(' + values.join(', ') + ')…')
    try {
      const data: Sandbox = await (
        await api('call', contract.id, { name, values, hash: contract.hash })
      ).json()
      setContract(data)
      if (name !== 'get_count' && data.events[0].status !== 'success') {
        const message = title(name) + ' reverted. Open the transaction to inspect the trace.'
        setError(message)
        log(message, 'error')
      } else log(name + ' → ' + data.count, 'ok')
    } catch (e) {
      fail(e)
    } finally {
      setBusy('')
      lock.current = false
    }
  }
  useEffect(() => {
    const restore =
      sessionStorage.getItem(sessionKey) && sessionStorage.getItem(sessionKey + '.source') === source
    const mode = new URLSearchParams(location.search).get('mode')
    if (mode === 'browser' && source === starter) void tryBrowser()
    else if (restore) void run(source, true)
    else if (!phone && import.meta.env.VITE_HOSTED !== '1' && !location.search && source === starter)
      void run(source)
    else {
      log(
        source === starter
          ? example.name + ' ready. Try it in your browser or press Run to deploy.'
          : 'Draft restored. Press Run to compile and deploy.',
      )
      log(source === starter ? example.tryIt : 'Labcoat regtest · No wallet or real bitcoin needed.')
    }
    return () => runtime.current?.stop()
  }, [])
  return {
    example,
    preview,
    tryBrowser,
    source,
    isStarter: source === starter,
    edit,
    contract,
    dirty,
    run,
    call,
    busy,
    logs,
    clear: () => setLogs([]),
    issues,
    error,
    hasSaved,
    restore: () => {
      edit(starter)
      void run(starter)
    },
  }
}
