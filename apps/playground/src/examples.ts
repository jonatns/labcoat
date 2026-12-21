import manifest from './examples.json'
import counter from '../project/contracts/counter/src/lib.rs?raw'
import token from '../examples/token.rs?raw'
import poll from '../examples/poll.rs?raw'
import calculator from '../examples/calculator.rs?raw'
import counterFile from '../examples/counter.wasm?url'
import tokenFile from '../examples/token.wasm?url'
import pollFile from '../examples/poll.wasm?url'
import calculatorFile from '../examples/calculator.wasm?url'

const descriptions = {
  counter: {
    source: counter,
    url: counterFile,
    label: 'Current count',
    summary: 'Store a value and update it by a fixed step.',
    about:
      'Increment and Decrement change the count by STEP. Decrement stops at zero. Reset clears the count.',
    tryIt: 'Change STEP to 5. Run it on regtest and try Increment.',
    find: 'STEP',
    line: 'const STEP',
  },
  token: {
    source: token,
    url: tokenFile,
    label: 'Minted supply',
    summary: 'Issue tokens up to a fixed supply cap.',
    about:
      'Claim issues 10 test units. Mint takes an amount. Each call returns units of this Alkane to the caller. Anyone can mint until the 1,000-unit cap is reached.',
    tryIt:
      'Try Claim, then Mint 990. One more Claim reverts. The browser shows outgoing transfers without a wallet or blockchain.',
    find: 'CAP',
    line: 'const CAP',
  },
  poll: {
    source: poll,
    url: pollFile,
    label: 'Yes votes (%)',
    summary: 'Track votes and close a poll automatically.',
    about:
      'Vote yes or no. The poll stores the total votes and the yes votes separately. The displayed percentage rounds down. Repeat votes are allowed.',
    tryIt:
      'Vote yes, then no to get 50%. After 10 votes the next vote reverts. Change MAX_VOTES to adjust the limit.',
    find: 'MAX_VOTES',
    line: 'const MAX_VOTES',
  },
  calculator: {
    source: calculator,
    url: calculatorFile,
    label: 'Last result',
    summary: 'Pass two numbers and handle errors.',
    about:
      'Add, Multiply and Divide accept two unsigned 128-bit integers. The contract remembers the last successful result. Division drops the remainder.',
    tryIt: 'Multiply 6 by 7, then divide by zero. The division reverts and the result stays at 42.',
    find: 'divide',
    line: 'fn divide(',
  },
}
export type ExampleId = keyof typeof manifest
export const examples = (Object.keys(descriptions) as ExampleId[]).map((id) => ({
  id,
  name: manifest[id].abi.contract,
  ...descriptions[id],
  ...manifest[id],
}))
export type Example = (typeof examples)[number]
export function readExample() {
  const requested = new URLSearchParams(location.search).get('example')
  return examples.find((e) => e.id === requested) ?? examples[0]
}
