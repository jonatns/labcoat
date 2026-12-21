---
title: An NFT collection with orbitals
description: Write a collection that mints every NFT as an Alkane of its own by cloning an orbital template, then mint, inspect, transfer, and test the orbitals on Labcoat Network.
---

:::note[Requires Labcoat 0.6.0 or later]
This tutorial uses `labcoat transfer`, the `Created` and `Returned` lines of
`labcoat call`, and test helpers that `labcoat-test` added in 0.6.0. Check
with `labcoat --version`; the installer gets the latest release, or exactly
this one with `curl -fsSL https://labcoat.sh/install | sh -s -- 0.6.0`.
Create the project with 0.6.0 or later too: `labcoat init` pins
`labcoat-test` to the version of the CLI that ran it.
:::

On Alkanes, an NFT is an Alkane whose supply is exactly one. The convention
for a collection of them is called **orbitals**: a collection contract mints
each NFT by cloning an orbital template into a brand-new Alkane, which mints
its single unit and hands it to the minter.

This tutorial writes both contracts, tests them natively, deploys them on
Labcoat Network, mints a few orbitals, sends one to a second wallet, and ends
with a network test.

Compare the two minting models. In the Token example, select **Claim** twice
to issue more units of the same Alkane. The CLI tutorial below creates a
distinct Alkane for each NFT.

**[Open in Playground](https://play.labcoat.sh/?example=token&mode=browser)**

You need a [Labcoat installation](/docs/getting-started/installation/) of
0.6.0 or later and about twenty minutes. The first build compiles the Alkanes runtime and takes
the longest.

## How the pieces fit

```text
you ──mint_orbital──▶ collection 2:2
                          │ calls [5, 1]: "clone 2:1, then initialize the clone"
                          ▼
                      orbital 2:3            a new Alkane with the template's code
                          │ mints 1 × 2:3
                          ▼
                      collection 2:2         records #0 → 2:3
                          │
you ◀──── 1 × 2:3 ────────┘
```

Two cellpack targets create Alkanes from code that is already on chain. A
call to `[5, n]` clones the contract at `2:n`, and a call to `[6, n]` clones
the one at `4:n`. The clone gets the next free id, `2:<sequence>`, runs the
template's code, and keeps storage of its own. Every orbital is such a
clone, so each one is a separate Alkane that a wallet holds, lists, and
transfers like any other.

The template is deployed once and never initialized itself: it is only the
code the collection copies.

## Create the project

```bash
labcoat init orbits
cd orbits
labcoat new orbital
labcoat new collection
```

Each `labcoat new` adds a contract package under `contracts/` and a host test
under `tests/`. The starter Counter stays in the project; this tutorial does
not use it.

## Write the orbital

Replace `contracts/orbital/src/lib.rs`:

```rust
//! One orbital: an Alkane with a supply of exactly one.
//!
//! The collection clones this contract for every mint and initializes the
//! clone with its index. The clone mints its single unit to the collection,
//! which hands it to the minter. Everything that describes the orbital
//! comes from the collection that minted it.
//!
//! - `0`: initialize with the orbital's index (called by the collection)
//! - `99` name and `100` symbol, copied from the collection at mint
//! - `101` total supply (always 1)
//! - `998` the collection's id, `999` this orbital's index
//! - `1000` image, `1001` content type, `1002` attributes

use alkanes_runtime::{
    declare_alkane, message::MessageDispatch, runtime::AlkaneResponder, storage::StoragePointer,
};
use alkanes_support::{
    cellpack::Cellpack,
    id::AlkaneId,
    parcel::{AlkaneTransfer, AlkaneTransferParcel},
    response::CallResponse,
};
use anyhow::{anyhow, Result};
use metashrew_support::{compat::to_arraybuffer_layout, index_pointer::KeyValuePointer};
use std::sync::Arc;

#[derive(Default)]
pub struct Orbital(());

#[derive(MessageDispatch)]
enum OrbitalMessage {
    #[opcode(0)]
    Initialize { index: u128 },

    #[opcode(99)]
    #[returns(String)]
    GetName,

    #[opcode(100)]
    #[returns(String)]
    GetSymbol,

    #[opcode(101)]
    #[returns(u128)]
    GetTotalSupply,

    #[opcode(998)]
    #[returns(AlkaneId)]
    GetCollectionIdentifier,

    #[opcode(999)]
    #[returns(u128)]
    GetNftIndex,

    #[opcode(1000)]
    #[returns(Vec<u8>)]
    GetData,

    #[opcode(1001)]
    #[returns(String)]
    GetContentType,

    #[opcode(1002)]
    #[returns(String)]
    GetAttributes,
}

impl Orbital {
    fn collection_pointer(&self) -> StoragePointer {
        StoragePointer::from_keyword("/collection")
    }

    fn index_pointer(&self) -> StoragePointer {
        StoragePointer::from_keyword("/index")
    }

    fn name_pointer(&self) -> StoragePointer {
        StoragePointer::from_keyword("/name")
    }

    fn symbol_pointer(&self) -> StoragePointer {
        StoragePointer::from_keyword("/symbol")
    }

    fn collection(&self) -> Result<AlkaneId> {
        let bytes = self.collection_pointer().get();
        if bytes.len() != 32 {
            return Err(anyhow!("this orbital was never minted by a collection"));
        }
        Ok(AlkaneId {
            block: u128::from_le_bytes(bytes[..16].try_into()?),
            tx: u128::from_le_bytes(bytes[16..].try_into()?),
        })
    }

    fn index(&self) -> u128 {
        self.index_pointer().get_value::<u128>()
    }

    fn respond(&self, data: Vec<u8>) -> Result<CallResponse> {
        let context = self.context()?;
        let mut response = CallResponse::forward(&context.incoming_alkanes);
        response.data = data;
        Ok(response)
    }

    /// Ask the collection a read-only question, passing `args` after the
    /// opcode.
    fn ask_collection(&self, opcode: u128, args: &[u128]) -> Result<Vec<u8>> {
        let mut inputs = vec![opcode];
        inputs.extend_from_slice(args);
        let response = self.staticcall(
            &Cellpack {
                target: self.collection()?,
                inputs,
            },
            &AlkaneTransferParcel::default(),
            self.fuel(),
        )?;
        Ok(response.data)
    }

    fn initialize(&self, index: u128) -> Result<CallResponse> {
        self.observe_initialization()?;
        let context = self.context()?;
        // Whoever initializes the clone is its collection.
        self.collection_pointer()
            .set(Arc::new(Vec::<u8>::from(context.caller.clone())));
        self.index_pointer().set_value::<u128>(index);

        // Wallets read a name and symbol with a small fuel budget, too
        // small to ask the collection every time. Copy them now.
        let collection = String::from_utf8(self.ask_collection(99, &[])?)?;
        self.name_pointer()
            .set(Arc::new(format!("{collection} #{index}").into_bytes()));
        self.symbol_pointer()
            .set(Arc::new(self.ask_collection(100, &[])?));

        let mut response = CallResponse::forward(&context.incoming_alkanes);
        response.alkanes.0.push(AlkaneTransfer {
            id: context.myself.clone(),
            value: 1,
        });
        Ok(response)
    }

    fn get_name(&self) -> Result<CallResponse> {
        self.respond(self.name_pointer().get().as_ref().clone())
    }

    fn get_symbol(&self) -> Result<CallResponse> {
        self.respond(self.symbol_pointer().get().as_ref().clone())
    }

    fn get_total_supply(&self) -> Result<CallResponse> {
        self.respond(1u128.to_le_bytes().to_vec())
    }

    fn get_collection_identifier(&self) -> Result<CallResponse> {
        self.respond(self.collection()?.into())
    }

    fn get_nft_index(&self) -> Result<CallResponse> {
        self.respond(self.index().to_le_bytes().to_vec())
    }

    fn get_data(&self) -> Result<CallResponse> {
        self.respond(self.ask_collection(1000, &[self.index()])?)
    }

    fn get_content_type(&self) -> Result<CallResponse> {
        self.respond(self.ask_collection(1001, &[])?)
    }

    fn get_attributes(&self) -> Result<CallResponse> {
        self.respond(self.ask_collection(1002, &[self.index()])?)
    }
}

impl AlkaneResponder for Orbital {}

declare_alkane! {
    impl AlkaneResponder for Orbital {
        type Message = OrbitalMessage;
    }
}
```

Three choices in this contract matter:

- **The caller that initializes a clone is its collection.** The collection
  is the only contract that calls the clone's opcode `0`, so the orbital
  records `context.caller` as its collection and asks it for everything
  else.
- **The name and symbol are copied at mint.** Wallets, the indexer's balance
  view, and `labcoat balance` read opcodes `99` and `100` of every Alkane an
  address holds, with only 100,000 fuel each. Asking the collection costs
  more than that, so a name computed on every read would show up blank.
  Initialization runs with the transaction's full fuel, so that is when the
  orbital asks.
- **Opcodes 998 to 1002 follow the orbital convention.** Marketplaces read
  an orbital's collection (`998`), index (`999`), data (`1000`), content type
  (`1001`), and attributes (`1002`) by number. This orbital forwards the last
  three to its collection, which renders all of them.

## Write the collection

Replace `contracts/collection/src/lib.rs`:

```rust
//! An orbital collection.
//!
//! Every mint clones the orbital template into a new Alkane with a supply
//! of one and hands that unit to the minter. The collection remembers each
//! orbital it minted, and answers for all of them: their image, content
//! type, and attributes.
//!
//! - `0`: initialize with the orbital template and the maximum supply
//! - `77`: mint the next orbital to the caller
//! - `99` name, `100` symbol, `101` orbitals minted, `102` maximum supply
//! - `1000` an orbital's image, `1001` content type, `1002` its attributes
//! - `1003` the id of the orbital with an index

use alkanes_runtime::{
    declare_alkane, message::MessageDispatch, runtime::AlkaneResponder, storage::StoragePointer,
};
use alkanes_support::{
    cellpack::Cellpack, id::AlkaneId, parcel::AlkaneTransferParcel, response::CallResponse,
};
use anyhow::{anyhow, Result};
use metashrew_support::{compat::to_arraybuffer_layout, index_pointer::KeyValuePointer};
use std::sync::Arc;

#[derive(Default)]
pub struct Collection(());

#[derive(MessageDispatch)]
enum CollectionMessage {
    #[opcode(0)]
    Initialize { orbital: AlkaneId, max_supply: u128 },

    #[opcode(77)]
    MintOrbital,

    #[opcode(99)]
    #[returns(String)]
    GetName,

    #[opcode(100)]
    #[returns(String)]
    GetSymbol,

    #[opcode(101)]
    #[returns(u128)]
    GetTotalSupply,

    #[opcode(102)]
    #[returns(u128)]
    GetMaxSupply,

    #[opcode(1000)]
    #[returns(Vec<u8>)]
    GetData { index: u128 },

    #[opcode(1001)]
    #[returns(String)]
    GetContentType,

    #[opcode(1002)]
    #[returns(String)]
    GetAttributes { index: u128 },

    #[opcode(1003)]
    #[returns(AlkaneId)]
    GetOrbital { index: u128 },
}

const COLORS: [(&str, &str); 4] = [
    ("Ember", "#e4572e"),
    ("Tide", "#2e86ab"),
    ("Moss", "#4c9f70"),
    ("Dusk", "#8e6c8a"),
];

fn id_bytes(id: &AlkaneId) -> Arc<Vec<u8>> {
    Arc::new(Vec::<u8>::from(id.clone()))
}

fn id_from(bytes: &[u8]) -> Result<AlkaneId> {
    if bytes.len() != 32 {
        return Err(anyhow!("no such orbital"));
    }
    Ok(AlkaneId {
        block: u128::from_le_bytes(bytes[..16].try_into()?),
        tx: u128::from_le_bytes(bytes[16..].try_into()?),
    })
}

impl Collection {
    fn template_pointer(&self) -> StoragePointer {
        StoragePointer::from_keyword("/template")
    }

    fn max_supply_pointer(&self) -> StoragePointer {
        StoragePointer::from_keyword("/max-supply")
    }

    fn minted_pointer(&self) -> StoragePointer {
        StoragePointer::from_keyword("/minted")
    }

    fn orbital_pointer(&self, index: u128) -> StoragePointer {
        StoragePointer::from_keyword("/orbitals/").select_value::<u128>(index)
    }

    fn minted(&self) -> u128 {
        self.minted_pointer().get_value::<u128>()
    }

    fn respond(&self, data: Vec<u8>) -> Result<CallResponse> {
        let context = self.context()?;
        let mut response = CallResponse::forward(&context.incoming_alkanes);
        response.data = data;
        Ok(response)
    }

    fn require_minted(&self, index: u128) -> Result<()> {
        if index >= self.minted() {
            return Err(anyhow!("orbital #{index} has not been minted"));
        }
        Ok(())
    }

    fn initialize(&self, orbital: AlkaneId, max_supply: u128) -> Result<CallResponse> {
        self.observe_initialization()?;
        if orbital.block != 2 && orbital.block != 4 {
            return Err(anyhow!("the orbital template must be a 2:n or 4:n Alkane"));
        }
        self.template_pointer().set(id_bytes(&orbital));
        self.max_supply_pointer().set_value::<u128>(max_supply);
        self.respond(Vec::new())
    }

    fn mint_orbital(&self) -> Result<CallResponse> {
        let context = self.context()?;
        let index = self.minted();
        if index >= self.max_supply_pointer().get_value::<u128>() {
            return Err(anyhow!("the collection is sold out"));
        }
        let template = id_from(&self.template_pointer().get())?;

        // A call to [5, n] clones 2:n, and one to [6, n] clones 4:n, into a
        // new Alkane. Opcode 0 initializes the clone with its index.
        let factory = AlkaneId {
            block: if template.block == 2 { 5 } else { 6 },
            tx: template.tx,
        };
        let minted = self.call(
            &Cellpack {
                target: factory,
                inputs: vec![0, index],
            },
            &AlkaneTransferParcel::default(),
            self.fuel(),
        )?;

        // The clone returned its single unit to us.
        let orbital = minted
            .alkanes
            .0
            .first()
            .ok_or_else(|| anyhow!("the orbital minted nothing"))?
            .clone();
        self.orbital_pointer(index).set(id_bytes(&orbital.id));
        self.minted_pointer().set_value::<u128>(index + 1);

        // Hand it to the minter, along with anything they sent.
        let mut response = CallResponse::forward(&context.incoming_alkanes);
        response.alkanes.0.push(orbital);
        Ok(response)
    }

    fn get_name(&self) -> Result<CallResponse> {
        self.respond(b"Orbits".to_vec())
    }

    fn get_symbol(&self) -> Result<CallResponse> {
        self.respond(b"ORBIT".to_vec())
    }

    fn get_total_supply(&self) -> Result<CallResponse> {
        self.respond(self.minted().to_le_bytes().to_vec())
    }

    fn get_max_supply(&self) -> Result<CallResponse> {
        let max = self.max_supply_pointer().get_value::<u128>();
        self.respond(max.to_le_bytes().to_vec())
    }

    fn get_data(&self, index: u128) -> Result<CallResponse> {
        self.require_minted(index)?;
        let (_, color) = COLORS[(index % 4) as usize];
        // Each orbital's moon sits a little further around its orbit.
        let angle = (index * 37) % 360;
        let svg = format!(
            "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 100 100\">\
             <rect width=\"100\" height=\"100\" fill=\"#0b0d12\"/>\
             <circle cx=\"50\" cy=\"50\" r=\"30\" fill=\"none\" stroke=\"#3a3f4b\"/>\
             <circle cx=\"50\" cy=\"50\" r=\"10\" fill=\"{color}\"/>\
             <circle cx=\"80\" cy=\"50\" r=\"4\" fill=\"#f5f5f5\" \
             transform=\"rotate({angle} 50 50)\"/></svg>"
        );
        self.respond(svg.into_bytes())
    }

    fn get_content_type(&self) -> Result<CallResponse> {
        self.respond(b"image/svg+xml".to_vec())
    }

    fn get_attributes(&self, index: u128) -> Result<CallResponse> {
        self.require_minted(index)?;
        let (color, _) = COLORS[(index % 4) as usize];
        let attributes = format!("{{\"color\":\"{color}\",\"angle\":{}}}", (index * 37) % 360);
        self.respond(attributes.into_bytes())
    }

    fn get_orbital(&self, index: u128) -> Result<CallResponse> {
        self.require_minted(index)?;
        self.respond(self.orbital_pointer(index).get().as_ref().clone())
    }
}

impl AlkaneResponder for Collection {}

declare_alkane! {
    impl AlkaneResponder for Collection {
        type Message = CollectionMessage;
    }
}
```

`mint_orbital` is the whole mechanism:

1. It turns the template's id into a factory target: `[5, n]` for a `2:n`
   template, `[6, n]` for a `4:n` one.
2. It calls that target with opcode `0` and the next index. The call creates
   the clone and initializes it in one step.
3. The clone answers with its single unit. The collection records the clone's
   id under the index and forwards the unit to the minter.

If anything fails, such as the collection being sold out, the whole call
reverts and no clone is kept.

The images are SVGs the collection draws from the index. An orbital's data
can be any bytes: `1001` tells a viewer how to read them.

## Test it natively

The test harness clones templates the way the chain does. Mount the orbital
as a template with `deploy`, and every call the collection makes to `[5, 1]`
creates a clone at the next id.

Replace `tests/collection.rs`:

```rust
use labcoat_test::{assert_revert_with, AlkaneTransfer, ContractHarness, Value};

/// The orbital template's id in these tests.
const TEMPLATE: (u128, u128) = (2, 1);

fn collection(max_supply: u128) -> Result<ContractHarness, Box<dyn std::error::Error>> {
    let mut collection = ContractHarness::for_contract("collection")?;
    // Make the orbital template callable, so the collection can clone it.
    collection.deploy(TEMPLATE, "orbital")?;
    // An AlkaneId argument is two numbers: block, then tx.
    collection.call_method(
        "initialize",
        &[
            Value::U128(TEMPLATE.0),
            Value::U128(TEMPLATE.1),
            Value::U128(max_supply),
        ],
    )?;
    Ok(collection)
}

#[test]
fn each_mint_clones_a_new_orbital() -> Result<(), Box<dyn std::error::Error>> {
    let mut collection = collection(10)?;

    let first = collection.call_method("mint_orbital", &[])?;
    let second = collection.call_method("mint_orbital", &[])?;

    // Each mint hands the minter one unit of a brand-new Alkane.
    let expected = |tx| AlkaneTransfer {
        block: 2,
        tx,
        value: 1,
    };
    assert_eq!(first.transfers, vec![expected(2)]);
    assert_eq!(second.transfers, vec![expected(3)]);

    // Each clone knows its index.
    assert_eq!(
        collection.storage_value_of((2, 3), b"/index"),
        Some(&1u128.to_le_bytes()[..])
    );
    assert_eq!(
        collection.call_method("get_total_supply", &[])?.data,
        2u128.to_le_bytes()
    );
    Ok(())
}

#[test]
fn stops_at_the_maximum_supply() -> Result<(), Box<dyn std::error::Error>> {
    let mut collection = collection(1)?;
    collection.call_method("mint_orbital", &[])?;
    assert_revert_with(collection.call_method("mint_orbital", &[]), "sold out");
    Ok(())
}

#[test]
fn renders_only_minted_orbitals() -> Result<(), Box<dyn std::error::Error>> {
    let mut collection = collection(10)?;
    assert_revert_with(
        collection.call_method("get_data", &[Value::U128(0)]),
        "not been minted",
    );

    collection.call_method("mint_orbital", &[])?;
    let image = collection.call_method("get_data", &[Value::U128(0)])?;
    assert!(image.data_text().starts_with("<svg"));
    assert_eq!(
        collection
            .call_method("get_attributes", &[Value::U128(0)])?
            .data_text(),
        r#"{"color":"Ember","angle":0}"#
    );
    Ok(())
}
```

Replace `tests/orbital.rs`:

```rust
use labcoat_test::{assert_revert, AlkaneTransfer, ContractHarness, Value};

/// Where these tests deploy the collection the orbital asks.
const COLLECTION: (u128, u128) = (2, 9);

#[test]
fn mints_exactly_one_unit_to_its_collection() -> Result<(), Box<dyn std::error::Error>> {
    let mut orbital = ContractHarness::for_contract("orbital")?;
    orbital.deploy(COLLECTION, "collection")?;
    // The collection is the caller that initializes a clone.
    orbital.context_mut().myself = (2, 10);
    orbital.context_mut().caller = COLLECTION;

    let minted = orbital.call_method("initialize", &[Value::U128(3)])?;
    assert_eq!(
        minted.transfers,
        vec![AlkaneTransfer {
            block: 2,
            tx: 10,
            value: 1
        }]
    );
    assert_revert(orbital.call_method("initialize", &[Value::U128(4)]));

    // Its name comes from the collection.
    assert_eq!(
        orbital.call_method("get_name", &[])?.data_text(),
        "Orbits #3"
    );
    assert_eq!(
        orbital.call_method("get_nft_index", &[])?.data,
        3u128.to_le_bytes()
    );
    Ok(())
}
```

```bash
labcoat test
```

The orbital test plays the collection itself: it mounts the collection
contract at `2:9` and calls the orbital from there, so the orbital copies its
name from a real collection.

## Write the deployment

Replace `deploy.rs`:

```rust
use labcoat::{run, Deployment};

fn main() {
    run(|d: &Deployment| {
        // The template every orbital is cloned from. Reading its index
        // deploys it without initializing it: the template itself never
        // mints anything.
        let orbital = d.contract("orbital", "orbital").init("get_nft_index");

        // The collection clones the template once per mint.
        d.contract("collection", "collection")
            .arg("orbital", orbital.id())
            .arg("max_supply", 100);
    });
}
```

A deploy transaction always calls one method of the new contract. The
orbital's real initializer would make the template an orbital of its own,
so the template deploys with `init("get_nft_index")`, a read-only method,
and stays inert. `orbital.id()` passes the template's id to the collection
once the template has one.

## Deploy

```bash
labcoat up
labcoat plan
labcoat deploy
```

```text
✓ Executed 2 of 2 step(s)

Kind      Name        Outcome   Id   Change
contract  orbital     executed  2:1
contract  collection  executed  2:2
```

## Mint orbitals

```bash
labcoat call collection mint_orbital
```

```text
✓ Call succeeded

Target       2:2
Method       mint_orbital
Opcode       77
Transaction  5bdcd106…
Fee          485 sats
Created      2:3
Returned     1 × 2:3
```

`Created` lists the Alkanes the call created, and `Returned` what the
collection handed back to your wallet: one unit of the new orbital. Mint two
more:

```bash
labcoat call collection mint_orbital
labcoat call collection mint_orbital
```

They are `2:4` and `2:5`. `labcoat trace <txid>` shows each clone being
created and initialized inside the call.

## Look at them

Your wallet holds three Alkanes now. Use the address `labcoat up` printed:

```bash
labcoat balance <your-address>
```

```text
Alkane  Name       Symbol  Balance
2:3     Orbits #0  ORBIT   1
2:4     Orbits #1  ORBIT   1
2:5     Orbits #2  ORBIT   1
```

Ask the collection which Alkane an index is, and ask an orbital about
itself. A clone is not in `labcoat.lock`, so name it by its id; Labcoat reads
its ABI from the chain:

```bash
labcoat simulate collection get_orbital 1
labcoat simulate 2:4 get_name
labcoat simulate 2:4 get_attributes
labcoat simulate 2:4 get_data
```

`get_orbital` returns an `AlkaneId`, which Labcoat shows as `2:4`. The name is
`Orbits #1`, the attributes are `{"color":"Tide","angle":37}`, and the data
is the SVG.

:::tip[Trust an orbital through its collection]
Anyone can deploy a contract that calls itself `Orbits #1`. An orbital is
genuine when its collection vouches for it: read the orbital's
`get_collection_identifier` and `get_nft_index`, then check that the
collection's `get_orbital` for that index returns the same id.
:::

## Give one away

Create a second wallet and send it orbital `2:4`. An orbital moves like any
Alkane, with an amount of `1`:

```bash
labcoat --wallet-file friend.json wallet init
labcoat transfer 2:4 1 <friend-address>
labcoat balance <friend-address>
```

```text
Alkane  Name       Symbol  Balance
2:4     Orbits #1  ORBIT   1
```

A mint can also go straight to another address. `--to` sets the output the
call's Alkanes land on:

```bash
labcoat call collection mint_orbital --to <friend-address>
```

## Test on the network

`labcoat test --e2e` deploys `deploy.rs` on the project's own fresh e2e
network and runs `tests/e2e.rs`. Replace that file:

```rust
use labcoat_test::e2e::{Call, E2e};

#[test]
#[ignore = "network e2e — run with `labcoat test --e2e`"]
fn each_mint_hands_out_a_new_orbital() {
    let e2e = E2e::from_env().unwrap();
    let collection = e2e.contract("collection").unwrap();
    let owner = e2e.project_address().unwrap();

    // The call created one Alkane and returned its single unit to us.
    let minted = e2e
        .call(Call::new(&collection, "mint_orbital"))
        .unwrap()
        .success()
        .unwrap();
    let orbital = minted.created()[0].clone();
    assert_eq!(minted.returned(), vec![(orbital.clone(), 1)]);
    assert_eq!(e2e.balance(&owner, &orbital).unwrap(), 1);
    assert_eq!(
        e2e.simulate_text(&orbital, "get_name", &[]).unwrap(),
        "Orbits #0"
    );

    // Mint the next one straight to another wallet.
    let friend = e2e.wallet("friend", 0.0).unwrap();
    let gift = e2e
        .call(Call::new(&collection, "mint_orbital").to(&friend.address))
        .unwrap()
        .success()
        .unwrap()
        .created()[0]
        .clone();
    assert_ne!(gift, orbital);
    assert_eq!(e2e.balance(&friend.address, &gift).unwrap(), 1);
    assert_eq!(
        e2e.simulate_text(&gift, "get_name", &[]).unwrap(),
        "Orbits #1"
    );

    assert_eq!(
        e2e.simulate_uint(&collection, "get_total_supply", &[])
            .unwrap(),
        2
    );
}
```

```bash
labcoat test --e2e
```

`created()` and `returned()` read the same `Created` and `Returned` lists the
call printed, so a test can follow the orbital a mint produced.

## Going further

- **A reserved template.** Deploy the template with `.reserve(n)` to put it
  at the predictable id `4:n`. The collection already clones a `4:n`
  template with `[6, n]`.
- **Sell an orbital.** `labcoat exchange 2:4 1 <token> 250 --seller-wallet-file
  friend.json` swaps it for 250 units of a token in one transaction; see
  [Tokens and exchanges](/docs/tutorials/token-exchange/).
- **Charge for a mint.** A mint can require a bitcoin payment in the same
  transaction; see [Paying bitcoin in a call](/docs/contracts/#paying-bitcoin-in-a-call).
- **Show them in a browser.** `labcoat generate web` builds a client, and
  `contract("2:4", abi)` reads an orbital that is not in `labcoat.lock`; see
  [Web apps](/docs/web-apps/).

## Clean up

```bash
labcoat down
```

## Next steps

- [Testing](/docs/testing/#templates-and-clones) covers templates and clones in
  the native harness.
- [Deployment scripts](/docs/deployments/) covers `reserve`, `init`, and
  `d.clone_of` for clones a deployment makes itself.
- The [orbitals example](https://github.com/jonatns/labcoat/tree/main/docs/examples/orbitals)
  has this tutorial's finished `deploy.rs` and `tests/e2e.rs`.
