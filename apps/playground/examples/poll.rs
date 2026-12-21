use alkanes_runtime::{
    declare_alkane, message::MessageDispatch,
    runtime::AlkaneResponder, storage::StoragePointer,
};
use alkanes_support::response::CallResponse;
use anyhow::{ensure, Result};
use metashrew_support::{
    compat::to_arraybuffer_layout, index_pointer::KeyValuePointer,
};

// Open tally. Repeat votes are allowed until the poll fills up.
const MAX_VOTES: u128 = 10;

#[derive(Default)]
pub struct Poll(());

#[derive(MessageDispatch)]
enum PollMessage {
    #[opcode(0)]
    Initialize,

    #[opcode(1)]
    #[returns(u128)]
    VoteYes,

    #[opcode(2)]
    #[returns(u128)]
    VoteNo,

    #[opcode(20)]
    #[returns(u128)]
    GetCount,
}

impl Poll {
    fn initialize(&self) -> Result<CallResponse> {
        self.observe_initialization()?;
        self.get_count()
    }

    fn vote_yes(&self) -> Result<CallResponse> {
        self.vote(true)
    }

    fn vote_no(&self) -> Result<CallResponse> {
        self.vote(false)
    }

    fn vote(&self, yes: bool) -> Result<CallResponse> {
        let mut total = StoragePointer::from_keyword("/total");
        let votes = total.get_value::<u128>();
        ensure!(votes < MAX_VOTES, "poll is closed");
        total.set_value(votes + 1);
        if yes {
            let mut approvals =
                StoragePointer::from_keyword("/yes");
            let current = approvals.get_value::<u128>();
            approvals.set_value(current + 1);
        }
        self.get_count()
    }

    // Return the percentage of yes votes, rounded down.
    fn get_count(&self) -> Result<CallResponse> {
        let total = StoragePointer::from_keyword("/total")
            .get_value::<u128>();
        let yes = StoragePointer::from_keyword("/yes")
            .get_value::<u128>();
        let percent =
            yes.saturating_mul(100).checked_div(total).unwrap_or(0);
        let mut response = CallResponse::forward(
            &self.context()?.incoming_alkanes,
        );
        response.data = percent.to_le_bytes().to_vec();
        Ok(response)
    }
}

impl AlkaneResponder for Poll {}

declare_alkane! {
    impl AlkaneResponder for Poll {
        type Message = PollMessage;
    }
}
