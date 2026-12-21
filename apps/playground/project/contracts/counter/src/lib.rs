use alkanes_runtime::{
    declare_alkane, message::MessageDispatch,
    runtime::AlkaneResponder, storage::StoragePointer,
};
use alkanes_support::response::CallResponse;
use anyhow::{anyhow, Result};
use metashrew_support::{
    compat::to_arraybuffer_layout, index_pointer::KeyValuePointer,
};

// Change the step and run again to try a new counter.
const STEP: u128 = 1;

#[derive(Default)]
pub struct Counter(());

#[derive(MessageDispatch)]
enum CounterMessage {
    #[opcode(0)]
    Initialize,

    #[opcode(1)]
    #[returns(u128)]
    Increment,

    #[opcode(2)]
    #[returns(u128)]
    Decrement,

    #[opcode(3)]
    #[returns(u128)]
    Reset,

    #[opcode(20)]
    #[returns(u128)]
    GetCount,
}

impl Counter {
    fn initialize(&self) -> Result<CallResponse> {
        self.observe_initialization()?;
        self.set_count(0)
    }

    fn increment(&self) -> Result<CallResponse> {
        let next = self
            .count()
            .checked_add(STEP)
            .ok_or_else(|| anyhow!("counter overflow"))?;
        self.set_count(next)
    }

    fn decrement(&self) -> Result<CallResponse> {
        self.set_count(self.count().saturating_sub(STEP))
    }

    fn reset(&self) -> Result<CallResponse> {
        self.set_count(0)
    }

    fn count(&self) -> u128 {
        StoragePointer::from_keyword("/count").get_value::<u128>()
    }

    fn set_count(&self, value: u128) -> Result<CallResponse> {
        StoragePointer::from_keyword("/count").set_value(value);
        self.get_count()
    }

    fn get_count(&self) -> Result<CallResponse> {
        let ctx = self.context()?;
        let mut response =
            CallResponse::forward(&ctx.incoming_alkanes);
        response.data = self.count().to_le_bytes().to_vec();
        Ok(response)
    }
}

impl AlkaneResponder for Counter {}

declare_alkane! {
    impl AlkaneResponder for Counter {
        type Message = CounterMessage;
    }
}
