use alkanes_runtime::{
    declare_alkane, message::MessageDispatch,
    runtime::AlkaneResponder, storage::StoragePointer,
};
use alkanes_support::{
    parcel::AlkaneTransfer, response::CallResponse,
};
use anyhow::{ensure, Result};
use metashrew_support::{
    compat::to_arraybuffer_layout, index_pointer::KeyValuePointer,
};

// Open mint for regtest. Anyone may claim up to the remaining cap.
const CAP: u128 = 1_000;
const DROP: u128 = 10;

#[derive(Default)]
pub struct Token(());

#[derive(MessageDispatch)]
enum TokenMessage {
    #[opcode(0)]
    Initialize,

    #[opcode(1)]
    #[returns(u128)]
    Claim,

    #[opcode(2)]
    #[returns(u128)]
    Mint { amount: u128 },

    // The Playground reads this value after every transaction.
    #[opcode(20)]
    #[returns(u128)]
    GetCount,
}

impl Token {
    fn initialize(&self) -> Result<CallResponse> {
        self.observe_initialization()?;
        self.get_count()
    }

    fn claim(&self) -> Result<CallResponse> {
        self.mint(DROP)
    }

    fn mint(&self, amount: u128) -> Result<CallResponse> {
        let ctx = self.context()?;
        let mut supply = StoragePointer::from_keyword("/supply");
        let issued = supply.get_value::<u128>();
        ensure!(amount > 0, "mint amount must be positive");
        ensure!(
            amount <= CAP.saturating_sub(issued),
            "supply cap exceeded"
        );
        supply.set_value(issued + amount);

        // Returning units of our own Alkane ID issues new tokens.
        let mut response = self.get_count()?;
        response.alkanes.pay(AlkaneTransfer {
            id: ctx.myself,
            value: amount,
        });
        Ok(response)
    }

    fn get_count(&self) -> Result<CallResponse> {
        let issued = StoragePointer::from_keyword("/supply")
            .get_value::<u128>();
        let mut response = CallResponse::forward(
            &self.context()?.incoming_alkanes,
        );
        response.data = issued.to_le_bytes().to_vec();
        Ok(response)
    }
}

impl AlkaneResponder for Token {}

declare_alkane! {
    impl AlkaneResponder for Token {
        type Message = TokenMessage;
    }
}
