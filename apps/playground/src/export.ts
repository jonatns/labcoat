// Only the tracked, public template files are imported. Build the ZIP locally.
import { strToU8, zipSync } from 'fflate'
import type { Example } from './examples'
import workspace from '../project/Cargo.toml?raw'
import lock from '../project/Cargo.lock?raw'
import manifest from '../project/contracts/counter/Cargo.toml?raw'
import format from '../project/contracts/counter/rustfmt.toml?raw'
import deploy from '../project/deploy.rs?raw'
import labcoat from '../project/labcoat.toml?raw'
import toolchain from '../project/rust-toolchain.toml?raw'
import lib from '../project/src/lib.rs?raw'
import license from '../project/LICENSE?raw'
import readme from '../project/README.md?raw'
import unit from '../project/tests/counter.rs?raw'
import integration from '../project/tests/e2e.rs?raw'
import ignore from '../project/.gitignore?raw'

export function projectArchive(example: Example, source: string) {
  const { id, name, about, tryIt } = example
  const [method, args, expected] = {
    token: ['claim', [], 10],
    poll: ['vote_yes', [], 100],
    calculator: ['multiply', [6, 7], 42],
    counter: ['increment', [], 1],
  }[id] as [string, number[], number]
  const root = 'contracts/' + id + '/'
  const files = {
    'Cargo.toml': workspace,
    'Cargo.lock': lock.replace('name = "counter"', 'name = "' + id + '"'),
    'rust-toolchain.toml': toolchain,
    'labcoat.toml': labcoat,
    'deploy.rs':
      id === 'counter'
        ? deploy
        : `use labcoat::{run, Deployment};

fn main() {
    run(|d: &Deployment| {
        d.contract("${id}", "${id}");
    });
}
`,
    'src/lib.rs': lib,
    [root + 'Cargo.toml']: manifest.replace('"counter"', '"' + id + '"'),
    [root + 'rustfmt.toml']: format,
    [root + 'src/lib.rs']: source,
    LICENSE: license,
    '.gitignore': ignore,
    'README.md':
      id === 'counter'
        ? readme
        : `# ${name}

${about}

${tryIt}

With Labcoat CLI 0.6.0 installed, run the following from this directory.

    labcoat test
    labcoat up
    labcoat plan
    labcoat deploy
    labcoat call ${id} ${method} ${args.join(' ')}
    labcoat simulate ${id} get_count

The tests cover the original example. Update them if you change its behavior.
This project is for Labcoat regtest only.
`,
    ['tests/' + id + '.rs']:
      id === 'counter'
        ? unit
        : `use labcoat_test::ContractHarness;

#[test]
fn example() -> Result<(), Box<dyn std::error::Error>> {
    let mut contract = ContractHarness::for_contract("${id}")?;
    contract.call_method("initialize", &[])?;
    contract.call_method("${method}", &[${args.map((n) => n + 'u128.into()').join(', ')}])?;
    let result = contract.call_method("get_count", &[])?;
    assert_eq!(u128::from_le_bytes(result.data.as_slice().try_into()?), ${expected});
    Ok(())
}
`,
    'tests/e2e.rs':
      id === 'counter'
        ? integration
        : `use labcoat_test::e2e::{Call, E2e};

#[test]
#[ignore = "network e2e — run with labcoat test --e2e"]
fn example_on_network() {
    let e2e = E2e::from_env().unwrap();
    let contract = e2e.contract("${id}").unwrap();
    e2e.call(Call::new(&contract, "${method}")${args.map((n) => '.arg(' + n + ')').join('')})
        .unwrap().success().unwrap();
    assert_eq!(e2e.simulate_uint(&contract, "get_count", &[]).unwrap(), ${expected});
}
`,
  }
  const archive = zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])))
  return new Blob([new Uint8Array(archive)], { type: 'application/zip' })
}
