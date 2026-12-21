import { useState, type ReactNode, useEffect, useRef } from 'react'
import {
  Activity,
  Braces,
  Check,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Copy,
  History,
  LoaderCircle,
  Minus,
  MousePointerClick,
  MonitorPlay,
  Coins,
  ThumbsUp,
  ThumbsDown,
  Divide,
  Asterisk,
  Gift,
  Plus,
  Play,
  RefreshCw,
  RotateCcw,
  X,
  Zap,
} from 'lucide-react'
import type { Method, Receipt } from './types'
import { clock, bytes, title, short, type usePlayground } from './playground'

export function Modal({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal-body">
        <div className="row between">
          <h2>{title}</h2>
          <button onClick={close} className="icon" title="Close" aria-label="Close">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      className="icon copy"
      title={done ? 'Copied' : label}
      aria-label={label}
      onClick={async (e) => {
        e.stopPropagation()
        const container = e.currentTarget.parentElement
        try {
          await navigator.clipboard.writeText(value)
        } catch {
          const input = document.createElement('textarea')
          input.value = value
          container?.append(input)
          input.select()
          document.execCommand('copy')
          input.remove()
        }
        setDone(true)
        setTimeout(() => setDone(false), 1400)
      }}
    >
      {done ? <Check className="accent" /> : <Copy />}
    </button>
  )
}

function Transaction({ event, close, label }: { event: Receipt; close: () => void; label: string }) {
  return (
    <Modal title={title(event.method) + ' transaction'} close={close}>
      <div className="details">
        <div>
          Status <strong>{event.status}</strong>
        </div>
        <div>
          {label}{' '}
          <strong>
            {event.before ?? '—'} → {event.after}
          </strong>
        </div>
        <div>
          Network fee{' '}
          <strong>{(event.fee + (event.commitFee || 0)).toLocaleString()} regtest sats</strong>
        </div>
      </div>
      {event.commitTxid && (
        <div className="row between">
          Commit{' '}
          <code>
            {short(event.commitTxid)}{' '}
            <CopyButton value={event.commitTxid} label="Copy commit transaction ID" />
          </code>
        </div>
      )}
      <div className="row between">
        {event.commitTxid ? 'Reveal' : 'Transaction ID'}
        <code>
          {short(event.txid)} <CopyButton value={event.txid} label="Copy transaction ID" />
        </code>
      </div>
      <details open>
        <summary>Execution trace</summary>
        <pre>{JSON.stringify(event.traces, null, 2)}</pre>
      </details>
    </Modal>
  )
}

type Playground = ReturnType<typeof usePlayground>
const icons: Record<string, typeof Plus> = {
  increment: Plus,
  decrement: Minus,
  reset: RotateCcw,
  claim: Gift,
  mint: Coins,
  vote_yes: ThumbsUp,
  vote_no: ThumbsDown,
  add: Plus,
  multiply: Asterisk,
  divide: Divide,
}
function Action({ method, p, disabled }: { method: Method; p: Playground; disabled: boolean }) {
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState<string[]>([])
  const { name, params, opcode } = method
  const Icon = Object.hasOwn(icons, name) ? icons[name] : Zap
  const unsupported = params.some((param) => param.type !== 'u128')
  return (
    <>
      <button
        className={'method ' + (Object.hasOwn(icons, name) ? name : 'other')}
        disabled={disabled || unsupported}
        aria-label={title(name)}
        title={unsupported ? 'Only u128 parameters are supported' : 'Call ' + name}
        onClick={() => (params.length ? setOpen(true) : p.call(name))}
      >
        <span className="method-icon">
          <Icon size={17} />
        </span>
        {title(name)}
        <span className="opcode">OP {opcode}</span>
        {p.busy === name ? (
          <LoaderCircle className="spin" />
        ) : (
          <Play className="method-play" size={15} />
        )}
      </button>
      {open && (
        <Modal title={title(name)} close={() => setOpen(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              setOpen(false)
              void p.call(name, values)
            }}
          >
            {params.map(({ name, type }, i) => (
              <label key={name}>
                {name} ({type})
                <input
                  autoFocus={!i}
                  required
                  inputMode="numeric"
                  pattern="[0-9]{1,39}"
                  placeholder="0"
                  maxLength={39}
                  onChange={(e) => {
                    const v = e.target.value
                    e.target.setCustomValidity(
                      /^\d+$/.test(v) && BigInt(v) >= 2n ** 128n ? 'Value exceeds the u128 range.' : '',
                    )
                    const next = [...values]
                    next[i] = e.target.value
                    setValues(next)
                  }}
                />
              </label>
            ))}
            <button className="primary">Execute</button>
          </form>
        </Modal>
      )}
    </>
  )
}

export function Inspector({ p }: { p: Playground }) {
  const [tab, setTab] = useState('Interact')
  const [selected, setSelected] = useState<Receipt>()
  const { contract: c, busy, dirty, error, example, preview: local } = p
  const running = busy === 'run' || busy === 'preview'
  const ready = !!(local || (c && !dirty)) && !running
  const preview = !local && !c && p.isStarter
  const abi = c?.abi ?? (p.isStarter ? example.abi : undefined)
  const methods = abi?.methods.filter((m) => m.opcode !== 0 && m.name !== 'get_count') || []
  const count = c?.count ?? local?.count
  const status = running
    ? 'Running'
    : local
      ? 'Browser'
      : ready
        ? 'Deployed'
        : dirty && c
          ? 'Edited'
          : 'Ready'
  useEffect(() => {
    if (running) {
      setSelected(undefined)
      setTab('Interact')
    }
  }, [running])
  return (
    <aside className="panel inspector">
      <div className="bar">
        <button
          className={'tab ' + (tab === 'Interact' ? 'active' : '')}
          onClick={() => setTab('Interact')}
        >
          <MousePointerClick />
          Interact
        </button>
        <button className={'tab ' + (tab === 'ABI' ? 'active' : '')} onClick={() => setTab('ABI')}>
          <Braces />
          ABI
        </button>
        <span className={'badge ' + (ready ? 'online' : '')}>
          {running ? <LoaderCircle className="spin" size={12} /> : <i />}
          {status}
        </span>
      </div>
      {tab === 'ABI' ? (
        <div className="abi">
          {abi ? (
            <>
              <div className="row between">
                <h3>{abi.contract}</h3>
                <CopyButton value={JSON.stringify(abi, null, 2)} label="Copy ABI" />
              </div>
              {c ? (
                <div className="details">
                  <div>
                    Alkane ID <strong>{c.alkane}</strong>
                  </div>
                  <div>
                    WASM size <strong>{bytes(c.size)}</strong>
                  </div>
                  <div>
                    SHA-256{' '}
                    <code>
                      {short(c.wasmHash)} <CopyButton label="Copy WASM hash" value={c.wasmHash} />
                    </code>
                  </div>
                </div>
              ) : (
                <p>Bundled example ABI</p>
              )}
              <pre>{JSON.stringify(abi, null, 2)}</pre>
            </>
          ) : (
            <p>Run the contract to fetch its deployed ABI.</p>
          )}
        </div>
      ) : (
        <div className="inspector-body">
          <div className="interaction">
            <section className={'counter ' + example.id + '-theme ' + (running ? 'working' : '')}>
              <div className="pixels" />
              <img src={'/' + example.id + '.svg'} alt="" hidden={!!count && count.length > 7} />
              {!c && !local && !running ? (
                <div className="welcome">
                  <div>{p.isStarter ? 'Contract example' : 'Edited draft'}</div>
                  <h2>{example.name}</h2>
                  {p.isStarter && (
                    <button className="primary" onClick={() => p.tryBrowser()}>
                      <MonitorPlay /> Try in browser
                    </button>
                  )}
                  <button
                    className={p.isStarter ? 'regtest-link' : 'primary'}
                    aria-label="Run contract"
                    onClick={() => p.run()}
                  >
                    <Play fill="currentColor" />
                    Run on regtest
                  </button>
                </div>
              ) : (
                <div className="counter-text">
                  <div className="row count-label">
                    {example.label}
                    <button
                      className="icon"
                      disabled={!ready || !!busy}
                      onClick={() => p.call('get_count')}
                      title="Read get_count"
                      aria-label="Refresh count"
                    >
                      <RefreshCw className={busy === 'get_count' ? 'spin' : ''} />
                    </button>
                  </div>
                  <output
                    key={count}
                    style={{
                      fontSize:
                        (count?.length ?? 0) > 5
                          ? (count?.length ?? 0) > 13
                            ? '16px'
                            : '24px'
                          : undefined,
                    }}
                  >
                    {running ? '…' : (count ?? '—')}
                  </output>
                  <div className="row identifier">
                    {local && !running ? (
                      <>
                        Local WASM{' '}
                        <button
                          className="icon"
                          disabled={!!busy}
                          aria-label="Restart preview"
                          title="Restart preview"
                          onClick={() => p.tryBrowser()}
                        >
                          <RotateCcw />
                        </button>
                      </>
                    ) : (
                      <>
                        Alkane ID <code>{running ? '…' : (c?.alkane ?? '—')}</code>
                        {c && !running && <CopyButton value={c.alkane} label="Copy Alkane ID" />}
                      </>
                    )}
                  </div>
                </div>
              )}
            </section>
            {((!ready && (c || running)) || error) && (
              <div className={'hint ' + (error ? 'failed' : '')} role="status">
                {error ? <CircleAlert /> : running ? <LoaderCircle className="spin" /> : <Activity />}
                {error ||
                  (running
                    ? busy === 'preview'
                      ? 'Loading bundled WebAssembly…'
                      : 'Building and deploying to a fresh sandbox…'
                    : 'Run to deploy your changes.')}
              </div>
            )}
            {!error && !running && (local || preview) && (
              <p className="example-help">{local ? example.tryIt : example.summary}</p>
            )}
            {(c || local || preview) && (
              <section className="methods">
                <h3>{preview ? 'Starter methods' : 'Methods'}</h3>
                {methods.map((m) => (
                  <Action key={m.name} method={m} p={p} disabled={!ready || !!busy} />
                ))}
                {!methods.length && <p>No additional methods in this ABI.</p>}
              </section>
            )}
          </div>
          <section className="history">
            <h3 className="row">
              <History />
              {local ? 'Browser calls' : 'Transaction history'}{' '}
              <small>{local?.calls.length ?? c?.events.length ?? 0}</small>
            </h3>
            {local?.calls.map((event, i) => (
              <div className="transaction local-call" key={event.time + '-' + i}>
                {event.error ? <CircleAlert className="failed" /> : <CircleCheck className="success" />}
                <span>
                  {title(event.method)}
                  {event.args.length > 0 && <code>({event.args.join(', ')})</code>}
                  {event.error && <code className="failed">{event.error}</code>}
                  {event.transfers?.map((t) => (
                    <code key={t.id}>Issued {t.amount} units</code>
                  ))}
                </span>
                <span className="tx-right">
                  <b>{event.count}</b>
                  <time>{clock(event.time)}</time>
                </span>
              </div>
            ))}
            {c?.events.map((event) => (
              <button key={event.txid} className="transaction" onClick={() => setSelected(event)}>
                {event.status === 'success' ? (
                  <CircleCheck className="success" />
                ) : (
                  <CircleAlert className="failed" />
                )}
                <span>
                  {title(event.method)}
                  <code>{short(event.txid)}</code>
                </span>
                <span className="tx-right">
                  {event.before !== undefined ? (
                    <b>
                      {event.before} → {event.after}
                    </b>
                  ) : null}
                  <time>{clock(event.time)}</time>
                </span>
                <ChevronRight size={15} />
              </button>
            ))}
            {!c && !local && <p>Your transactions will appear here.</p>}
          </section>
        </div>
      )}
      {selected && (
        <Transaction event={selected} label={example.label} close={() => setSelected(undefined)} />
      )}
    </aside>
  )
}
