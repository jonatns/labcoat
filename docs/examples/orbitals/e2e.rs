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
