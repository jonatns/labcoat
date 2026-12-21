use alkanes_runtime::{
    declare_alkane, message::MessageDispatch,
    runtime::AlkaneResponder, storage::StoragePointer,
};
use alkanes_support::response::CallResponse;
use anyhow::{anyhow, Result};
use metashrew_support::{
    compat::to_arraybuffer_layout, index_pointer::KeyValuePointer,
};

// Two operands per call. A failed calculation keeps the last result.
#[derive(Default)]
pub struct Calculator(());

#[derive(MessageDispatch)]
enum CalculatorMessage {
    #[opcode(0)]
    Initialize,

    #[opcode(1)]
    #[returns(u128)]
    Add { a: u128, b: u128 },

    #[opcode(2)]
    #[returns(u128)]
    Multiply { a: u128, b: u128 },

    #[opcode(3)]
    #[returns(u128)]
    Divide { dividend: u128, divisor: u128 },

    #[opcode(20)]
    #[returns(u128)]
    GetCount,
}

impl Calculator {
    fn initialize(&self) -> Result<CallResponse> {
        self.observe_initialization()?;
        self.get_count()
    }

    fn add(&self, a: u128, b: u128) -> Result<CallResponse> {
        self.save(
            a.checked_add(b)
                .ok_or_else(|| anyhow!("sum overflow"))?,
        )
    }

    fn multiply(&self, a: u128, b: u128) -> Result<CallResponse> {
        self.save(
            a.checked_mul(b)
                .ok_or_else(|| anyhow!("product overflow"))?,
        )
    }

    fn divide(
        &self,
        dividend: u128,
        divisor: u128,
    ) -> Result<CallResponse> {
        // Integer division discards the remainder.
        self.save(
            dividend
                .checked_div(divisor)
                .ok_or_else(|| anyhow!("division by zero"))?,
        )
    }

    fn save(&self, result: u128) -> Result<CallResponse> {
        StoragePointer::from_keyword("/result").set_value(result);
        self.get_count()
    }

    fn get_count(&self) -> Result<CallResponse> {
        let result = StoragePointer::from_keyword("/result")
            .get_value::<u128>();
        let mut response = CallResponse::forward(
            &self.context()?.incoming_alkanes,
        );
        response.data = result.to_le_bytes().to_vec();
        Ok(response)
    }
}

impl AlkaneResponder for Calculator {}

declare_alkane! {
    impl AlkaneResponder for Calculator {
        type Message = CalculatorMessage;
    }
}
