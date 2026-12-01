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
