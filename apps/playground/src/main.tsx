import React, { useEffect, useState, useRef, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowUpRight,
  BookOpen,
  Box,
  Calculator,
  Coins,
  Vote,
  MonitorPlay,
  Check,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  CircleCheck,
  CodeXml,
  CornerDownLeft,
  Download,
  FileCog,
  FileJson,
  FileArchive,
  Info,
  LoaderCircle,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Settings2,
  Terminal,
  Trash2,
  TriangleAlert,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { EditorView } from '@codemirror/view'
import Editor from './Editor'
import { Modal, Inspector, CopyButton } from './Inspector'
import { clock, download, usePlayground } from './playground'
import manifest from '../project/contracts/counter/Cargo.toml?raw'

import { examples, readExample, type Example } from './examples'
import './style.css'
import MobilePreview from './MobilePreview'

const phoneLayout = matchMedia(
  '(max-width: 760px), (pointer: coarse) and (max-height: 490px) and (max-width: 1000px)',
)
function subscribeToLayout(listener: () => void) {
  phoneLayout.addEventListener('change', listener)
  return () => phoneLayout.removeEventListener('change', listener)
}

const symbols = { counter: Box, token: Coins, poll: Vote, calculator: Calculator }

const mac = /Mac|iPhone|iPad/.test(navigator.platform)
function App() {
  const [example, choose] = useState(readExample)
  function select(next: Example) {
    const url = new URL(location.href)
    url.searchParams.set('example', next.id)
    history.replaceState(null, '', url)
    choose(next)
  }
  return <Workspace key={example.id} example={example} select={select} />
}
function Workspace({ example, select }: { example: Example; select: (e: Example) => void }) {
  const phone = useSyncExternalStore(subscribeToLayout, () => phoneLayout.matches)
  const p = usePlayground(example, phone)
  const [editLine, openEditor] = useState<number | undefined>(p.isStarter ? undefined : 0)
  useEffect(() => {
    document.title = example.name + ' · Labcoat Playground'
  }, [example])
  // Both views share the same worker, source and deployed session. Never replace a draft.
  const canPreview = phone && p.isStarter && !p.contract && p.busy !== 'run'
  const showPreview = canPreview && editLine === undefined
  useEffect(() => {
    if (showPreview && !p.preview && !p.error && !p.busy) void p.tryBrowser()
  }, [showPreview])
  if (showPreview) {
    return <MobilePreview p={p} choose={select} edit={openEditor} />
  }
  return (
    <WorkspaceEditor
      p={p}
      select={select}
      editLine={editLine}
      backToPreview={canPreview ? () => openEditor(undefined) : undefined}
    />
  )
}

function WorkspaceEditor({
  p,
  select,
  editLine,
  backToPreview,
}: {
  p: ReturnType<typeof usePlayground>
  select: (example: Example) => void
  editLine?: number
  backToPreview?: () => void
}) {
  const { example } = p
  const Symbol = symbols[example.id]
  const [file, setFile] = useState('lib.rs')
  const [full, setFull] = useState(false)
  const [menu, setMenu] = useState('')
  const [modal, setModal] = useState('')
  const [consoleTab, tab] = useState('Console')
  const [collapsed, collapse] = useState(!!editLine)
  const [cursor, setCursor] = useState('Ln 1, Col 1')
  const [fontSize, resize] = useState(Number(localStorage.getItem('labcoat.font')) || 14)
  const [notice, notify] = useState('')
  const [mobile, setMobile] = useState('Code')
  const bottom = useRef<HTMLDivElement>(null)
  const editor = useRef<EditorView | null>(null)
  const cargo = file === 'Cargo.toml'
  const running = p.busy === 'run'
  const code = cargo ? manifest.replace('"counter"', '"' + example.id + '"') : p.source
  useEffect(() => {
    if (editLine && editor.current) {
      const view = editor.current
      const line = view.state.doc.line(Math.min(editLine, view.state.doc.lines))
      view.dispatch({
        selection: { anchor: line.from },
        effects: EditorView.scrollIntoView(line.from, { y: 'center' }),
      })
    }
  }, [])
  useEffect(() => {
    if (p.contract && !p.dirty) setMobile('Interact')
  }, [p.contract])
  function toggle(name: string) {
    setMenu(menu === name ? '' : name)
  }
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('.dropdown')) setMenu('')
    }
    const keys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        if (!modal) void p.run()
      }
      if (e.key === 'Escape' && !modal) {
        if (menu) setMenu('')
        else setFull(false)
      }
    }
    document.addEventListener('pointerdown', close)
    window.addEventListener('keydown', keys, true)
    return () => {
      document.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', keys, true)
    }
  })
  useEffect(() => {
    if (running) {
      tab('Console')
      collapse(false)
      setMenu('')
    }
  }, [running])
  useEffect(() => {
    if (p.issues.some((i) => i.level === 'error')) {
      tab('Problems')
      collapse(false)
      setFile('lib.rs')
      setMobile('Code')
    }
  }, [p.issues])
  useEffect(() => {
    if (!collapsed && consoleTab === 'Console' && bottom.current)
      bottom.current.scrollTop = bottom.current.scrollHeight
  }, [p.logs, collapsed, consoleTab])
  useEffect(() => {
    localStorage.setItem('labcoat.font', String(fontSize))
    editor.current?.requestMeasure()
  }, [fontSize])
  useEffect(() => {
    if (notice) {
      const id = setTimeout(() => notify(''), 2600)
      return () => clearTimeout(id)
    }
  }, [notice])
  function jump(n?: number, col = 1) {
    if (!n) return
    setFile('lib.rs')
    requestAnimationFrame(() => {
      const v = editor.current!
      const line = v.state.doc.line(Math.min(n, v.state.doc.lines))
      v.dispatch({ selection: { anchor: Math.min(line.from + col - 1, line.to) }, scrollIntoView: true })
      v.focus()
    })
  }
  async function save(kind: 'export' | 'wasm' | 'abi') {
    setMenu('')
    try {
      await download(kind, example, p.source, p.contract?.id)
    } catch (e) {
      notify((e as Error).message)
    }
  }
  return (
    <div
      className={'app ' + (full ? 'full ' : '') + (mobile === 'Code' ? 'show-code' : 'show-interact')}
      style={{ '--editor-size': fontSize + 'px' } as React.CSSProperties}
    >
      <header>
        <div className="brand row">
          <img src="/labcoat.svg" alt="" />
          <strong>Labcoat</strong>
          <span>Playground</span>
        </div>
        <div className="divider" />
        <div className="dropdown project">
          <button className="flat" onClick={() => toggle('project')} aria-expanded={menu === 'project'}>
            <Symbol />
            {example.name}
            <ChevronDown size={14} />
          </button>
          {menu === 'project' && (
            <div className="menu left examples">
              <h3>Contract examples</h3>
              {examples.map((item) => {
                const Icon = symbols[item.id]
                return (
                  <button
                    className={'example item-' + item.id}
                    key={item.id}
                    aria-label={item.name}
                    aria-current={item.id === example.id}
                    disabled={!!p.busy || !p.hasSaved}
                    onClick={() => {
                      setMenu('')
                      select(item)
                    }}
                  >
                    <span className="symbol">
                      <Icon />
                    </span>
                    <span>
                      <strong>{item.name}</strong>
                      <span>{item.summary}</span>
                    </span>
                    {example.id === item.id && <Check className="tick" />}
                  </button>
                )
              })}
              <div className="menu-rule" />
              <button
                onClick={() => {
                  setMenu('')
                  setModal('about')
                }}
              >
                <Info />
                About {example.name}
              </button>
              <button
                disabled={!!p.busy}
                onClick={() => {
                  setMenu('')
                  setModal('restore')
                }}
              >
                <RotateCcw />
                Restore starter
              </button>
            </div>
          )}
        </div>
        <div className="spacer" />
        <a href="https://labcoat.sh/docs/" target="_blank" rel="noreferrer" className="docs flat">
          <BookOpen />
          Docs
          <ArrowUpRight size={13} />
        </a>
        <div className="divider desktop" />
        <div className="dropdown">
          <button
            className="secondary export"
            onClick={() => toggle('export')}
            aria-expanded={menu === 'export'}
            aria-label="Export"
          >
            <Download />
            <span>Export</span>
            <ChevronDown size={14} />
          </button>
          {menu === 'export' && (
            <div className="menu">
              <button onClick={() => save('export')}>
                <FileArchive />
                Labcoat project (.zip)
              </button>
              <button disabled={!p.contract || p.dirty || running} onClick={() => save('wasm')}>
                <CodeXml />
                WebAssembly (.wasm)
              </button>
              <button disabled={!p.contract || p.dirty || running} onClick={() => save('abi')}>
                <FileJson />
                Contract ABI (.json)
              </button>
            </div>
          )}
        </div>
        <button
          className="run primary"
          disabled={!!p.busy}
          onClick={() => p.run()}
          title="Compile and deploy on Labcoat regtest"
          aria-label="Run"
        >
          {running ? <LoaderCircle className="spin" /> : <Play size={16} fill="currentColor" />}
          {running ? 'Running' : 'Run'}
          {!running && (
            <kbd>
              {mac ? '⌘' : 'Ctrl'} <CornerDownLeft size={13} />
            </kbd>
          )}
        </button>
      </header>
      <nav className="mobile-tabs">
        {['Code', 'Interact'].map((name) => (
          <button
            key={name}
            className={mobile === name ? 'active' : ''}
            onClick={() => (name === 'Interact' && backToPreview ? backToPreview() : setMobile(name))}
          >
            {name}
          </button>
        ))}
      </nav>
      <main>
        <div className="workspace">
          <section className="panel source">
            <div className="bar">
              <button className={'tab ' + (!cargo ? 'active' : '')} onClick={() => setFile('lib.rs')}>
                <img width={17} src="/rust.svg" alt="" />
                lib.rs{p.dirty && p.contract && <i className="changed" />}
              </button>
              <button className={'tab ' + (cargo ? 'active' : '')} onClick={() => setFile('Cargo.toml')}>
                <FileCog />
                Cargo.toml
              </button>
              <div className="spacer" />
              <CopyButton label="Copy code" value={code} />
              <div className="dropdown">
                <button
                  className="icon"
                  title="Editor settings"
                  aria-label="Editor settings"
                  onClick={() => toggle('editor')}
                >
                  <Settings2 />
                </button>
                {menu === 'editor' && (
                  <div className="menu preferences">
                    <div className="row">
                      Font size
                      <button
                        className="icon"
                        title="Decrease font size"
                        disabled={fontSize <= 11}
                        onClick={() => resize(fontSize - 1)}
                      >
                        <ZoomOut />
                      </button>
                      {fontSize}px
                      <button
                        className="icon"
                        title="Increase font size"
                        disabled={fontSize >= 21}
                        onClick={() => resize(fontSize + 1)}
                      >
                        <ZoomIn />
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <button
                className="icon"
                title={full ? 'Exit expanded view' : 'Expand editor'}
                aria-label={full ? 'Exit expanded view' : 'Expand editor'}
                onClick={() => setFull(!full)}
              >
                {full ? <Minimize2 /> : <Maximize2 />}
              </button>
            </div>
            <Editor
              key={file}
              text={code}
              readOnly={cargo}
              issues={p.issues}
              onText={p.edit}
              onReady={(v) => (editor.current = v)}
              onCursor={setCursor}
            />
          </section>
          <section className={'panel console ' + (collapsed ? 'collapsed' : '')}>
            <div className="bar">
              <button
                className={'tab ' + (consoleTab === 'Console' ? 'active' : '')}
                onClick={() => {
                  tab('Console')
                  collapse(false)
                }}
              >
                <Terminal />
                Console
              </button>
              <button
                className={'tab ' + (consoleTab === 'Problems' ? 'active' : '')}
                onClick={() => {
                  tab('Problems')
                  collapse(false)
                }}
              >
                Problems <small className={p.issues.length ? 'failed' : ''}>{p.issues.length}</small>
              </button>
              <div className="spacer" />
              <button
                className="icon"
                title="Clear console"
                aria-label="Clear console"
                onClick={p.clear}
              >
                <Trash2 />
              </button>
              <button
                className="icon"
                title={collapsed ? 'Expand console' : 'Collapse console'}
                aria-label={collapsed ? 'Expand console' : 'Collapse console'}
                onClick={() => collapse(!collapsed)}
              >
                {collapsed ? <ChevronUp /> : <ChevronDown />}
              </button>
            </div>
            {!collapsed && (
              <div className="output" ref={bottom} role="log">
                {consoleTab === 'Console' ? (
                  p.logs.length ? (
                    p.logs.map((log, i) => (
                      <div className="line" key={i}>
                        <time>{clock(log.time)}</time>
                        {log.tone === 'ok' ? (
                          <CircleCheck className="success" />
                        ) : log.tone === 'error' ? (
                          <CircleAlert className="failed" />
                        ) : (
                          <Terminal className="quiet" />
                        )}
                        <span
                          className={
                            log.tone === 'error'
                              ? 'failed'
                              : log.text.startsWith('Ready')
                                ? 'accent'
                                : ''
                          }
                        >
                          {log.text}
                        </span>
                      </div>
                    ))
                  ) : (
                    <span className="quiet">Console cleared</span>
                  )
                ) : p.issues.length ? (
                  p.issues.map((issue, i) => (
                    <button key={i} className="issue" onClick={() => jump(issue.line, issue.column)}>
                      {issue.level === 'error' ? <CircleAlert className="failed" /> : <TriangleAlert />}
                      {issue.line && (
                        <b>
                          lib.rs:{issue.line}:{issue.column}
                        </b>
                      )}{' '}
                      {issue.message}
                    </button>
                  ))
                ) : (
                  <span className="quiet">No compiler problems</span>
                )}
              </div>
            )}
          </section>
        </div>
        <Inspector p={p} />
      </main>
      <footer className="row">
        <button className="network" onClick={() => setModal('network')}>
          {p.preview ? (
            <>
              <MonitorPlay />
              Browser preview<span>Local WASM</span>
            </>
          ) : (
            <>
              <i className={p.contract ? 'live' : ''} />
              Labcoat Network<span>Regtest</span>
            </>
          )}
        </button>
        <div className="spacer" />
        <span className="save">
          {cargo ? (
            'Read only'
          ) : p.hasSaved ? (
            <>
              <Check />
              Saved locally
            </>
          ) : (
            'Unsaved'
          )}
        </span>
        <span className="cursor">{cursor}</span>
        <span className="encoding">UTF-8</span>
        <span>{cargo ? 'TOML' : 'Rust'}</span>
      </footer>
      {modal === 'about' && (
        <Modal title={example.name} close={() => setModal('')}>
          <p>{example.about}</p>
          <p>{example.tryIt}</p>
          <button
            className="primary"
            onClick={() => {
              setModal('')
              setMobile('Code')
              jump(Math.max(1, p.source.split('\n').findIndex((l) => l.includes(example.line)) + 1))
            }}
          >
            Find {example.find}
          </button>
        </Modal>
      )}
      {modal === 'restore' && (
        <Modal title={'Restore ' + example.name + '?'} close={() => setModal('')}>
          <p>
            Replace edits to {example.name} with the original source. Other examples keep their drafts.
            Running it starts a fresh regtest chain.
          </p>
          <div className="actions">
            <button className="secondary" onClick={() => setModal('')}>
              Cancel
            </button>
            <button
              className="secondary"
              onClick={() => {
                setModal('')
                setFile('lib.rs')
                p.edit(example.source)
              }}
            >
              Restore only
            </button>
            <button
              className="primary"
              onClick={() => {
                setModal('')
                setFile('lib.rs')
                p.restore()
              }}
            >
              Restore and run
            </button>
          </div>
        </Modal>
      )}
      {modal === 'network' && (
        <Modal title="Where your contract runs" close={() => setModal('')}>
          <p>
            <b>Browser preview</b> runs the bundled example’s precompiled WebAssembly in a temporary
            worker on your device. No chain, wallet, or real transactions are involved. Editing the
            example ends the preview.
          </p>
          <p>
            <b>Run on regtest</b> sends your Rust source to the compiler. Keep secrets out of the
            playground. Each run uses a private Labcoat regtest sandbox with a funded test wallet. No
            real bitcoin is spent.{' '}
            {import.meta.env.VITE_HOSTED === '1'
              ? 'Sessions expire after 5 idle minutes or when the shared 20-minute runtime ends. Each IP can make 5 runs and 40 API requests per minute.'
              : 'Sandboxes expire after 30 minutes of inactivity.'}
          </p>
          <p>
            Each example has a local draft. A successful deployment replaces the previous chain in this
            tab, including its transaction history.
          </p>
          <button
            disabled={!!p.busy}
            className="primary"
            onClick={() => {
              setModal('')
              p.run()
            }}
          >
            Run in fresh sandbox
          </button>
        </Modal>
      )}
      {notice && <div className="notice">{notice}</div>}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
