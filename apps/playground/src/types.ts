export type Issue = {
  level: 'error' | 'warning'
  line?: number
  column?: number
  message: string
  code?: string
}
export type Method = {
  name: string
  params: { name: string; type: string }[]
  opcode: number
  returns: string
}
export type Receipt = {
  method: string
  time: number
  txid: string
  commitTxid?: string
  commitFee?: number
  fee: number
  traces: unknown[]
  status: string
  before?: string
  after: string
  opcode?: string
}
export type Sandbox = {
  id: string
  hash: string
  wasmHash: string
  size: number
  buildMs: number
  runMs: number
  cached: boolean
  count: string
  alkane: string
  abi: { contract: string; methods: Method[] }
  events: Receipt[]
  diagnostics: Issue[]
}
export type Entry = { time: number; text: string; tone?: 'error' | 'ok' | 'info' | 'warning' }
