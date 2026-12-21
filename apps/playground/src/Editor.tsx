import { useLayoutEffect, useRef } from 'react'
import {
  EditorView,
  lineNumbers,
  keymap,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
  highlightSpecialChars,
} from '@codemirror/view'
import { EditorState } from '@codemirror/state'
import { history, historyKeymap, defaultKeymap, indentWithTab } from '@codemirror/commands'
import {
  bracketMatching,
  indentOnInput,
  indentUnit,
  StreamLanguage,
  foldGutter,
  foldKeymap,
  syntaxHighlighting,
  HighlightStyle,
} from '@codemirror/language'
import { rust } from '@codemirror/lang-rust'
import { toml } from '@codemirror/legacy-modes/mode/toml'
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search'
import { setDiagnostics } from '@codemirror/lint'
import { tags as t } from '@lezer/highlight'
import type { Issue } from './types'

const colors = HighlightStyle.define([
  { tag: [t.keyword, t.modifier, t.controlKeyword, t.definitionKeyword], color: '#d49afa' },
  { tag: [t.variableName, t.name], color: '#d9dce5' },
  { tag: t.namespace, color: '#a4c5f5' },
  { tag: t.definition(t.variableName), color: '#88ded0' },
  { tag: [t.typeName, t.className, t.standard(t.typeName)], color: '#7fdbcd' },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.macroName], color: '#85bafc' },
  { tag: [t.attributeName, t.meta, t.annotation, t.attributeValue], color: '#95b9fc' },
  { tag: [t.string, t.special(t.string)], color: '#b5e88b' },
  { tag: [t.number, t.bool, t.constant(t.variableName)], color: '#ffb583' },
  { tag: t.comment, color: '#808a99', fontStyle: 'italic' },
  { tag: [t.operator, t.punctuation, t.bracket], color: '#afb6c4' },
])

type Props = {
  text: string
  readOnly: boolean
  issues: Issue[]
  onText: (text: string) => void
  onCursor: (pos: string) => void
  onReady: (view: EditorView) => void
}
export default function Editor(props: Props) {
  const parent = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const latest = useRef(props)
  latest.current = props
  useLayoutEffect(() => {
    const editor = new EditorView({
      doc: props.text,
      parent: parent.current!,
      extensions: [
        EditorView.theme({}, { dark: true }),
        lineNumbers(),
        highlightActiveLineGutter(),
        foldGutter({ openText: '⌄', closedText: '›' }),
        drawSelection(),
        highlightSpecialChars(),
        EditorView.lineWrapping,
        history(),
        bracketMatching(),
        indentOnInput(),
        highlightSelectionMatches(),
        highlightActiveLine(),
        EditorState.tabSize.of(4),
        indentUnit.of('    '),
        EditorState.readOnly.of(props.readOnly),
        props.readOnly ? StreamLanguage.define(toml) : rust(),
        syntaxHighlighting(colors),
        EditorView.contentAttributes.of({
          'aria-label': props.readOnly ? 'Cargo.toml (read only)' : 'Rust source',
          spellcheck: 'false',
        }),
        keymap.of([...defaultKeymap, ...historyKeymap, ...foldKeymap, ...searchKeymap, indentWithTab]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) latest.current.onText(update.state.doc.toString())
          if (update.selectionSet || update.docChanged) {
            const pos = update.state.selection.main.head
            const line = update.state.doc.lineAt(pos)
            latest.current.onCursor('Ln ' + line.number + ', Col ' + (pos - line.from + 1))
          }
        }),
      ],
    })
    view.current = editor
    props.onReady(editor)
    props.onCursor('Ln 1, Col 1')
    return () => editor.destroy()
  }, [])
  useLayoutEffect(() => {
    const editor = view.current!
    if (editor.state.doc.toString() !== props.text)
      editor.dispatch({
        changes: { from: 0, to: editor.state.doc.length, insert: props.text },
        selection: { anchor: 0 },
        scrollIntoView: true,
      })
  }, [props.text])
  useLayoutEffect(() => {
    const editor = view.current!
    if (props.readOnly) return
    editor.dispatch(
      setDiagnostics(
        editor.state,
        props.issues
          .filter((d) => d.line && d.line <= editor.state.doc.lines)
          .map((issue) => {
            const line = editor.state.doc.line(issue.line!)
            const from = Math.min(line.from + (issue.column ?? 1) - 1, line.to)
            return {
              from,
              to: Math.min(from + 5, line.to),
              severity: issue.level,
              message: issue.message,
            }
          }),
      ),
    )
  }, [props.issues])
  return <div className="editor" ref={parent} />
}
