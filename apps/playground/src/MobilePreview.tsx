import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowRight,
  Asterisk,
  BookOpen,
  Braces,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  CodeXml,
  Coins,
  Copy,
  Divide,
  Ellipsis,
  FileArchive,
  Gift,
  History,
  Info,
  Minus,
  MousePointerClick,
  Plus,
  RotateCcw,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react'
import { rustLanguage } from '@codemirror/lang-rust'
import { classHighlighter, highlightTree } from '@lezer/highlight'
import { examples, type Example } from './examples'
import { download, type usePlayground } from './playground'
import type { Method } from './types'
import './mobile.css'

const actions: Record<string, [typeof Plus, string, string, string]> = {
  increment: [
    Plus,
    'Increment',
    'Adds STEP to the stored count. This example sets STEP to 1.',
    '.checked_add(STEP)',
  ],
  decrement: [
    Minus,
    'Decrement',
    'Subtracts one from the count. The value stops at zero.',
    'saturating_sub(STEP)',
  ],
  reset: [
    RotateCcw,
    'Reset',
    'Sets the count back to zero. Earlier calls stay in History.',
    'self.set_count(0)',
  ],
  claim: [
    Gift,
    'Claim',
    'Issues 10 tokens at a time, up to the supply cap of 1,000.',
    'self.mint(DROP)',
  ],
  mint: [
    Coins,
    'Mint',
    'Issues the amount you choose, as long as the total stays within 1,000.',
    'supply.set_value',
  ],
  vote: [
    ThumbsUp,
    'Vote',
    'Each vote updates the share of yes votes. After ten votes, the poll closes.',
    'total.set_value(votes + 1)',
  ],
  vote_yes: [
    ThumbsUp,
    'Vote yes',
    'Counts one yes vote and updates the approval percentage. The poll closes at ten votes.',
    'self.vote(true)',
  ],
  vote_no: [
    ThumbsDown,
    'Vote no',
    'Counts one no vote and updates the approval percentage. The poll closes at ten votes.',
    'self.vote(false)',
  ],
  add: [Plus, 'Add', 'Adds the two numbers and saves the sum. Try 20 and 22.', 'a.checked_add(b)'],
  multiply: [Asterisk, 'Multiply', 'Saves the product of two numbers. Try 6 and 7.', 'a.checked_mul(b)'],
  divide: [
    Divide,
    'Divide',
    'Drops the remainder. Dividing by zero leaves the previous result in place.',
    '.checked_div(divisor)',
  ],
}
const intros = {
  counter: 'Tap Increment to add 1.',
  token: 'Claim 10 of the 1,000 tokens.',
  poll: 'Cast up to 10 votes.',
  calculator: 'Try adding 20 and 22.',
}
const nav = [
  ['Interact', MousePointerClick],
  ['Code', CodeXml],
  ['History', History],
] as const
type View = (typeof nav)[number][0]
const guide = 'https://labcoat.sh/docs/playground/'
function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const el = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = el.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={el}
      onCancel={close}
      aria-labelledby="dialogue"
      onClick={(e) => {
        if (e.target === el.current) close()
      }}
    >
      <section>
        <div className="row between">
          <h2 id="dialogue">{title}</h2>
          <button className="square" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  )
}
function syntax(text: string) {
  let cursor = 0
  const lines: ReactNode[][] = [[]]
  function emit(part: string, cls?: string) {
    part.split('\n').forEach((value, i) => {
      if (i) lines.push([])
      const line = lines[lines.length - 1]
      if (value)
        line.push(
          cls ? (
            <span key={line.length} className={cls}>
              {value}
            </span>
          ) : (
            value
          ),
        )
    })
  }
  highlightTree(rustLanguage.parser.parse(text), classHighlighter, (from, to, cls) => {
    emit(text.slice(cursor, from))
    emit(text.slice(from, to), cls)
    cursor = to
  })
  emit(text.slice(cursor))
  return lines
}
export default function MobilePreview({
  p,
  choose,
  edit,
}: {
  p: ReturnType<typeof usePlayground>
  choose: (example: Example) => void
  edit: (line: number) => void
}) {
  const { example: e, preview, busy } = p
  const events = preview?.calls ?? []
  const failure = p.error && !events[0]?.error ? p.error : ''
  const [exportError, setExportError] = useState('')
  const [view, setView] = useState<View>('Interact')
  const [modal, setModal] = useState('')
  const [focus, setFocus] = useState('')
  const [copied, copy] = useState(false)
  const panel = useRef<HTMLElement>(null)
  const methods: Method[] = e.abi.methods.filter((m) => m.opcode !== 0 && m.name !== 'get_count')
  const formMethod = methods.find((m) => m.name === modal)
  const last = events[0]
  const active =
    focus ||
    (last && last.method !== 'initialize' ? last.method : e.id === 'poll' ? 'vote' : methods[0].name)
  const spec =
    active === 'initialize'
      ? ([null, 'Initialize', 'Creates the initial contract state.', 'fn initialize'] as const)
      : actions[active]
  const lines = e.source.split('\n')
  const start = lines.findIndex((x) => x.includes('fn ' + active + '('))
  const match = lines.findIndex((x, i) => i >= start && x.includes(spec[3]))
  const idx = Math.max(0, match < 0 ? start : match)
  const formatted = useMemo(() => syntax(e.source), [e])
  const count = last?.count ?? '…'
  const fmt = (n: string) => n + (e.id === 'poll' ? '%' : '')
  const label = e.id === 'poll' ? 'Yes votes' : e.label
  const close = () => setModal('')
  const change = (v: View, method = '') => {
    setFocus(method)
    setView(v)
  }
  useLayoutEffect(() => {
    const main = panel.current!
    main.scrollTop = 0
    if (view === 'Code') {
      const line = main.querySelector<HTMLElement>('.target')
      if (line)
        main.scrollTop =
          line.getBoundingClientRect().top - main.getBoundingClientRect().top - main.clientHeight * 0.38
    }
  }, [view, focus])
  function call(method: Method, args: string[] = []) {
    close()
    setFocus('')
    void p.call(method.name, args)
  }
  async function exportProject() {
    try {
      await download('export', e, p.source)
      close()
    } catch (err) {
      setExportError((err as Error).message)
    }
  }
  async function copyText(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      copy(true)
      setTimeout(() => copy(false), 1500)
    } catch {
      setModal('Select source')
    }
  }
  const more = (
    <button className="option" onClick={() => edit(idx + 1)}>
      <CodeXml />
      Open full editor
      <ArrowRight className="right" />
    </button>
  )
  const menuTitle = (
    <button
      className="selector"
      aria-label={'Choose example, ' + e.name}
      onClick={() => setModal('Examples')}
    >
      {e.name}
      <ChevronDown />
    </button>
  )
  return (
    <div className="mobile-preview" data-example={e.id}>
      <header className="row">
        <img src="/labcoat.svg" alt="" />
        <b>Labcoat</b>
        <span>Playground</span>
        <a
          className="square right"
          aria-label="Playground guide"
          href={guide}
          target="_blank"
          rel="noreferrer"
        >
          <BookOpen />
        </a>
        <button className="square" aria-label="More options" onClick={() => setModal('Options')}>
          <Ellipsis />
        </button>
      </header>
      <div className="title row between">
        {menuTitle}
        <button className="runtime" onClick={() => setModal('Browser preview')}>
          <i />
          In browser
          <Info />
        </button>
      </div>
      {view === 'Code' && (
        <div className="file row">
          <img width="18" src="/rust.svg" alt="" />
          lib.rs
          <button className="text right" onClick={() => edit(idx + 1)}>
            Edit Rust <ArrowRight />
          </button>
          <button aria-label="Copy source" className="square" onClick={() => copyText(e.source)}>
            {copied ? <Check /> : <Copy />}
          </button>
        </div>
      )}
      <main ref={panel} className={view}>
        {view === 'Interact' && (
          <>
            <section className="state">
              <div className={'display ' + (count.length > 4 ? 'wide' : '')}>
                <div className="readout">
                  <div>{label}</div>
                  <output
                    aria-label={label}
                    key={events[0]?.time}
                    style={
                      count.length > 4
                        ? { fontSize: count.length > 16 ? 20 : count.length > 10 ? 26 : 34 }
                        : undefined
                    }
                  >
                    {failure ? '—' : fmt(count)}
                  </output>
                </div>
                {count.length <= 4 && <img key={last?.time} src={'/' + e.id + '.svg'} alt="" />}
              </div>
              <div className={'feedback ' + (last?.error || failure ? 'warn' : '')} role="status">
                {failure ? (
                  <>
                    <CircleAlert />
                    {failure}
                    <button className="text" onClick={() => void p.tryBrowser()}>
                      Retry
                    </button>
                  </>
                ) : last?.error ? (
                  <>
                    <CircleAlert />
                    {last.error}
                  </>
                ) : events.length > 1 ? (
                  <button onClick={() => change('History')} className="row">
                    <CircleCheck /> {actions[last.method][1]}{' '}
                    <span className="transition">
                      {fmt(events[1].count)} <ArrowRight /> {fmt(count)}
                    </span>
                    <ChevronRight className="right" />
                  </button>
                ) : (
                  <div className="row">
                    <MousePointerClick />
                    {last ? intros[e.id] : 'Starting local example…'}
                  </div>
                )}
              </div>
            </section>
            <div className="controls">
              {methods.map((m) => {
                const [Icon, text] = actions[m.name]
                return (
                  <button
                    className="btn"
                    key={m.name}
                    disabled={!preview || !!busy || !!failure}
                    onClick={() => (m.params.length ? setModal(m.name) : call(m))}
                  >
                    <Icon />
                    {text}
                  </button>
                )
              })}
            </div>
            <section className="explain">
              <div className="row between">
                <h2>
                  <code>{active}()</code>
                </h2>
                <button className="text" onClick={() => change('Code', active)}>
                  View code <ArrowRight />
                </button>
              </div>
              <p>{spec[2]}</p>
              <button
                className="snippet"
                aria-label={'View line ' + (idx + 1)}
                onClick={() => change('Code', active)}
              >
                <small>{idx + 1}</small>
                <code>
                  {lines[idx].trim().length > 32 ? (
                    <>{active === 'decrement' ? '…saturating_sub(STEP)' : lines[idx].trim()}</>
                  ) : (
                    formatted[idx]
                  )}
                </code>
                <ChevronRight />
              </button>
            </section>
          </>
        )}
        {view === 'Code' && (
          <div className="listing">
            {formatted.map((line, i) => (
              <div key={i} className={idx === i ? 'target' : ''}>
                <small aria-hidden="true">{i + 1}</small>
                <code>{line}</code>
              </div>
            ))}
          </div>
        )}
        {view === 'History' && (
          <section className="call-log">
            <div className="row between">
              <h2>Call history</h2>
              <button className="text" disabled={!!busy} onClick={() => setModal('Restart example?')}>
                <RotateCcw />
                Restart
              </button>
            </div>
            <p>Calls run on this device. Tap one to see its Rust code.</p>
            {events.map((ev, i) => (
              <button
                className={'entry ' + (ev.error ? 'warn' : '')}
                key={ev.time + '-' + i}
                onClick={() => change('Code', ev.method)}
              >
                {ev.error ? <CircleAlert /> : <CircleCheck />}
                <div>
                  <code>
                    {ev.method}({ev.args.join(', ')})
                  </code>
                  <div className="detail">
                    {new Date(ev.time).toLocaleTimeString()}{' '}
                    {ev.error || ev.transfers?.map((t) => ' · ' + t.amount + ' issued').join('')}
                  </div>
                </div>
                <span className="transition right">
                  {events[i + 1] && (
                    <>
                      {fmt(events[i + 1].count)}
                      <ArrowRight />
                    </>
                  )}
                  {fmt(ev.count)}
                </span>
                <ChevronRight />
              </button>
            ))}
          </section>
        )}
      </main>
      <nav aria-label="Playground">
        {nav.map(([v, Icon]) => (
          <button
            key={v}
            onClick={() => change(v, v === 'Code' ? focus : '')}
            aria-current={view === v ? 'page' : undefined}
          >
            <Icon />
            {v}
          </button>
        ))}
      </nav>
      {modal && (
        <Sheet title={formMethod ? actions[formMethod.name][1] : modal} close={close}>
          {modal === 'Examples' &&
            examples.map((ex) => (
              <button
                key={ex.id}
                aria-current={ex.id === e.id}
                className="option choice"
                disabled={!!busy || !p.hasSaved}
                onClick={() => {
                  close()
                  if (ex !== e) choose(ex)
                }}
              >
                <img src={'/' + ex.id + '.svg'} alt="" />
                <span>
                  {ex.name}
                  <small>{ex.summary}</small>
                </span>
                {ex === e && <Check className="right" />}
              </button>
            ))}
          {modal === 'Options' && (
            <>
              {more}
              {exportError && <p role="alert">{exportError}</p>}
              <button className="option" onClick={exportProject}>
                <FileArchive />
                Export project (.zip)
              </button>
              <button className="option" onClick={() => setModal('Contract ABI')}>
                <Braces />
                View ABI
              </button>
              <button className="option" onClick={() => setModal('Restart example?')}>
                <RotateCcw />
                Restart example
              </button>
            </>
          )}
          {modal === 'Contract ABI' && <pre>{JSON.stringify(e.abi, null, 2)}</pre>}
          {modal === 'Select source' && (
            <textarea
              aria-label="Source"
              readOnly
              onFocus={(ev) => ev.currentTarget.select()}
              value={e.source}
            />
          )}
          {modal === 'Restart example?' && (
            <>
              <p>Clear this example’s call history and restore its initial value.</p>
              <button
                className="btn confirm"
                onClick={() => {
                  close()
                  change('Interact')
                  void p.tryBrowser()
                }}
              >
                Restart
              </button>
            </>
          )}
          {modal === 'Browser preview' && (
            <>
              <p>
                The bundled {e.name} contract runs as WebAssembly on this device. No wallet, compiler
                request or blockchain transaction is needed.
              </p>
              <p>
                Reloading or switching examples clears this session. In the full editor, Run sends your
                source to the hosted compiler for Bitcoin regtest. Keep secrets out of the editor.
              </p>
              {more}
            </>
          )}
          {formMethod && (
            <form
              onSubmit={(ev) => {
                ev.preventDefault()
                const data = new FormData(ev.currentTarget)
                void call(
                  formMethod,
                  formMethod.params.map((param) => String(data.get(param.name))),
                )
              }}
            >
              <p>{actions[formMethod.name][2]}</p>
              {formMethod.params.map(({ name }) => (
                <label key={name}>
                  {name[0].toUpperCase() + name.slice(1)}
                  <input
                    name={name}
                    required
                    inputMode="numeric"
                    autoComplete="off"
                    pattern="[0-9]{1,39}"
                    maxLength={39}
                    placeholder="0"
                    onInput={(ev) => {
                      const el = ev.currentTarget
                      el.setCustomValidity(
                        /^\d+$/.test(el.value) && BigInt(el.value) >= 2n ** 128n
                          ? 'Enter a smaller unsigned integer.'
                          : '',
                      )
                    }}
                  />
                </label>
              ))}
              <button className="btn confirm" type="submit">
                {actions[formMethod.name][1]}
              </button>
            </form>
          )}
        </Sheet>
      )}
    </div>
  )
}
