//! Builds an unsigned v6 Zcash transaction: transparent inputs -> Ironwood output(s)
//! (+ transparent change). The Ironwood bundle is proven and signed here; the X1 signs the
//! transparent inputs later.
//!
//! Ported from testing_ground/zcash-tools/zshield (the server's builder) to run as WASM in
//! cySync, so the recipient, amount and memo stay on the user's machine.
//!
//! Request JSON:
//!   {"network": "main" | "test", "branch_id": "42e13092", "expiry_height": N,
//!    "inputs": [{"txid", "vout", "value", "script_pubkey"}],
//!    "t_outputs": [{"value", "script_pubkey"}],
//!    "ironwood_outputs": [{"address": "u1...", "value": N, "memo": "text"}]}
//! Result JSON: unsigned_tx (empty scriptSigs), txid, one transparent sighash per input,
//!   ironwood_actions, ironwood_notes [{action_index, rseed}].
//!
//! Branch id: used as a plain number. zcash_protocol's BranchId only lists the ids known when
//! the crate was released, so the ZIP 244 hashes and the header field are written here, and
//! an upgrade that only changes the id needs no new build. A wrong id moves no funds: the
//! branch-id grant (409), the X1 and the node reject it. When the crate knows the id, its
//! hashes are compared with ours.
//!
//! Errors are fixed strings: they never quote the request (recipient, amount, memo).

use std::cell::OnceCell;

use blake2b_simd::Params;
use orchard::{
    builder::{Builder, BundleType, InProgress, Unauthorized, Unproven},
    bundle::{BundleVersion, TxVersion as OrchardTxVersion},
    circuit::ProvingKey,
    value::NoteValue,
};
use rand::{rand_core::UnwrapErr, rngs::SysRng};
use serde_json::{Value, json};
use transparent::{
    address::Script,
    bundle::{self as tb, OutPoint, TxIn, TxOut},
    sighash::{SighashType, SignableInput as TSignable, TransparentSigningContext},
};
use zcash_address::unified::{self, Container, Encoding};
use zcash_primitives::transaction::{
    Authorization, Authorized, TransactionData,
    sighash::{PrecomputedSighashData, SignableInput},
};
use zcash_protocol::{
    consensus::{BlockHeight, BranchId, NetworkType},
    value::{ZatBalance, Zatoshis},
};
use zcash_script::script::Code;

#[cfg(target_arch = "wasm32")]
mod wasm;

type Res<T> = Result<T, &'static str>;
type IronwoodBundle = orchard::Bundle<InProgress<Unproven, Unauthorized>, ZatBalance>;

const SEQUENCE: u32 = 0xFFFF_FFFF;
const LOCK_TIME: u32 = 0;
const SIGHASH_ALL: u8 = 0x01;
// ZIP 229 v6 header and version group id
const V6_HEADER: u32 = 0x8000_0006;
const V6_VERSION_GROUP_ID: u32 = 0xD884_B698;

/// Whole-tx authorization state while the crate computes sighashes: unsigned transparent,
/// unproven Ironwood. The spent coins go to the sighash separately (TransparentSigningContext).
struct Unsigned;
impl Authorization for Unsigned {
    type TransparentAuth = tb::EffectsOnly;
    type SaplingAuth = sapling::bundle::Authorized; // never present
    type OrchardAuth = InProgress<Unproven, Unauthorized>;
}

/// A transparent coin being spent, as ZIP 244 hashes it.
struct Coin {
    prevout: [u8; 36], // txid (internal order) || vout LE
    value: u64,
    script: Vec<u8>,
}

fn text<'a>(v: &'a Value, err: &'static str) -> Res<&'a str> {
    v.as_str().ok_or(err)
}

fn number(v: &Value, err: &'static str) -> Res<u64> {
    v.as_u64().ok_or(err)
}

fn list<'a>(v: &'a Value, err: &'static str) -> Res<&'a Vec<Value>> {
    v.as_array().ok_or(err)
}

fn script_bytes(v: &Value) -> Res<Vec<u8>> {
    hex::decode(text(v, "bad script")?).map_err(|_| "bad script")
}

fn zat(v: &Value) -> Res<Zatoshis> {
    Zatoshis::from_u64(number(v, "bad amount")?).map_err(|_| "amount out of range")
}

fn txid_internal(v: &Value) -> Res<[u8; 32]> {
    let mut b: [u8; 32] = hex::decode(text(v, "bad txid")?)
        .map_err(|_| "bad txid")?
        .try_into()
        .map_err(|_| "bad txid")?;
    b.reverse();
    Ok(b)
}

fn branch_id(v: &Value) -> Res<u32> {
    let s = text(v, "bad branch id")?;
    if s.len() != 8 || !s.bytes().all(|c| c.is_ascii_hexdigit()) {
        return Err("bad branch id");
    }
    u32::from_str_radix(s, 16).map_err(|_| "bad branch id")
}

fn orchard_receiver(ua: &str, network: NetworkType) -> Res<orchard::Address> {
    let (net, _rev, addr) = unified::Address::decode(ua).map_err(|_| "not a unified address")?;
    if net != network {
        return Err("recipient is on the wrong network");
    }
    addr.items()
        .into_iter()
        .find_map(|r| match r {
            unified::Receiver::Orchard(b) => {
                Option::from(orchard::Address::from_raw_address_bytes(&b))
            }
            _ => None,
        })
        // Ironwood shares the Orchard receiver (zcash_client_backend wallet.rs)
        .ok_or("unified address has no Orchard/Ironwood receiver")
}

fn memo_bytes(text: Option<&str>) -> Res<[u8; 512]> {
    let mut m = [0u8; 512];
    match text {
        None | Some("") => m[0] = 0xF6, // ZIP 302 "no memo"
        Some(t) => {
            if t.len() > 512 {
                return Err("memo longer than 512 bytes");
            }
            m[..t.len()].copy_from_slice(t.as_bytes());
        }
    }
    Ok(m)
}

fn blake(personal: &[u8; 16], parts: &[&[u8]]) -> [u8; 32] {
    let mut state = Params::new().hash_length(32).personal(personal).to_state();
    for p in parts {
        state.update(p);
    }
    let mut out = [0u8; 32];
    out.copy_from_slice(state.finalize().as_bytes());
    out
}

fn compact_size(n: usize) -> Vec<u8> {
    match n {
        0..=0xFC => vec![n as u8],
        0xFD..=0xFFFF => [&[0xFD][..], &(n as u16).to_le_bytes()].concat(),
        _ => [&[0xFE][..], &(n as u32).to_le_bytes()].concat(),
    }
}

/// ZIP 244 txid and SIGHASH_ALL digests of a v6 transaction with transparent inputs and
/// outputs, no Sapling or Orchard, and an Ironwood bundle, with the branch id as a plain
/// number (https://zips.z.cash/zip-0244). Mirrors cySync's src/utils/transaction.ts, which
/// is checked against mainnet transactions.
struct Zip244 {
    branch_id: u32,
    header: [u8; 32],
    prevouts: [u8; 32],
    amounts: [u8; 32],
    scripts: [u8; 32],
    sequence: [u8; 32],
    outputs: [u8; 32],
    ironwood: [u8; 32],
}

impl Zip244 {
    fn new(
        branch_id: u32,
        expiry: u32,
        coins: &[Coin],
        outputs: &[(u64, Vec<u8>)],
        ironwood: [u8; 32],
    ) -> Self {
        let (mut prevouts, mut amounts, mut scripts, mut sequence) = (vec![], vec![], vec![], vec![]);
        for c in coins {
            prevouts.extend_from_slice(&c.prevout);
            // i64 LE; amounts are at most MAX_MONEY, so the u64 bytes are the same
            amounts.extend_from_slice(&c.value.to_le_bytes());
            scripts.extend(compact_size(c.script.len()));
            scripts.extend_from_slice(&c.script);
            sequence.extend_from_slice(&SEQUENCE.to_le_bytes());
        }
        let mut outs = vec![];
        for (value, script) in outputs {
            outs.extend_from_slice(&value.to_le_bytes());
            outs.extend(compact_size(script.len()));
            outs.extend_from_slice(script);
        }
        Zip244 {
            branch_id,
            header: blake(
                b"ZTxIdHeadersHash",
                &[
                    &V6_HEADER.to_le_bytes(),
                    &V6_VERSION_GROUP_ID.to_le_bytes(),
                    &branch_id.to_le_bytes(),
                    &LOCK_TIME.to_le_bytes(),
                    &expiry.to_le_bytes(),
                ],
            ),
            prevouts: blake(b"ZTxIdPrevoutHash", &[&prevouts]),
            amounts: blake(b"ZTxTrAmountsHash", &[&amounts]),
            scripts: blake(b"ZTxTrScriptsHash", &[&scripts]),
            sequence: blake(b"ZTxIdSequencHash", &[&sequence]),
            outputs: blake(b"ZTxIdOutputsHash", &[&outs]),
            ironwood,
        }
    }

    fn root(&self, transparent: &[u8; 32]) -> [u8; 32] {
        let mut personal = [0u8; 16];
        personal[..12].copy_from_slice(b"ZcashTxHash_");
        personal[12..].copy_from_slice(&self.branch_id.to_le_bytes());
        blake(
            &personal,
            &[
                &self.header,
                transparent,
                &blake(b"ZTxIdSaplingHash", &[]),
                &blake(b"ZTxIdOrchardH_v6", &[]),
                &self.ironwood,
            ],
        )
    }

    /// Internal byte order; reverse for display.
    fn txid(&self) -> [u8; 32] {
        self.root(&blake(
            b"ZTxIdTranspaHash",
            &[&self.prevouts, &self.sequence, &self.outputs],
        ))
    }

    fn signature_digest(&self, txin: &[u8; 32]) -> [u8; 32] {
        self.root(&blake(
            b"ZTxIdTranspaHash",
            &[
                &[SIGHASH_ALL],
                &self.prevouts,
                &self.amounts,
                &self.scripts,
                &self.sequence,
                &self.outputs,
                txin,
            ],
        ))
    }

    /// Signed by the Ironwood binding and dummy spend signatures.
    fn shielded_sighash(&self) -> [u8; 32] {
        self.signature_digest(&blake(b"Zcash___TxInHash", &[]))
    }

    fn transparent_sighash(&self, coin: &Coin) -> [u8; 32] {
        self.signature_digest(&blake(
            b"Zcash___TxInHash",
            &[
                &coin.prevout,
                &coin.value.to_le_bytes(),
                &compact_size(coin.script.len()),
                &coin.script,
                &SEQUENCE.to_le_bytes(),
            ],
        ))
    }
}

/// The crate's own sighashes, for an id it knows: one per transparent input, then the shielded one.
fn crate_sighashes(
    branch_id: BranchId,
    expiry: u32,
    prevouts: &[OutPoint],
    amounts: &[Zatoshis],
    scripts: &[Script],
    vout: &[TxOut<Zatoshis>],
    ironwood: IronwoodBundle,
) -> Res<(Vec<[u8; 32]>, [u8; 32])> {
    let coins = TransparentSigningContext::new(
        prevouts
            .iter()
            .cloned()
            .zip(amounts.iter().zip(scripts).map(|(v, s)| TxOut::new(*v, s.clone())))
            .collect(),
        vec![],
    );
    let t_unsigned = tb::Bundle::from_legacy_parts(
        prevouts
            .iter()
            .map(|p| TxIn::from_parts(p.clone(), (), SEQUENCE))
            .collect(),
        vout.to_vec(),
        tb::EffectsOnly,
    );
    let tx: TransactionData<Unsigned> = TransactionData::from_parts_v6(
        branch_id,
        LOCK_TIME,
        BlockHeight::from(expiry),
        Some(t_unsigned),
        None,
        None,
        Some(ironwood),
    );
    let pre = PrecomputedSighashData::new_zip244_with_context(tx, &(), &coins)
        .map_err(|_| "zip244 precompute failed")?;
    let t = pre.tx().transparent_bundle().ok_or("transparent bundle missing")?;
    let mut sighashes = vec![];
    for k in 0..prevouts.len() {
        let s = &scripts[k];
        let si = TSignable::from_parts(t, SighashType::ALL, k, s, s, amounts[k])
            .map_err(|_| "transparent signable input")?;
        let h = pre
            .signature_hash(&SignableInput::Transparent(si))
            .map_err(|_| "transparent sighash")?;
        sighashes.push(*AsRef::<[u8; 32]>::as_ref(&h));
    }
    let h = pre
        .signature_hash(&SignableInput::Shielded)
        .map_err(|_| "shielded sighash")?;
    Ok((sighashes, *AsRef::<[u8; 32]>::as_ref(&h)))
}

thread_local! {
    // Built once per WASM instance (worker): building it is a large part of the first send
    static PROVING_KEY: OnceCell<ProvingKey> = const { OnceCell::new() };
}

fn with_proving_key<T>(f: impl FnOnce(&ProvingKey) -> T) -> T {
    PROVING_KEY.with(|cell| {
        f(cell.get_or_init(|| ProvingKey::build(BundleVersion::ironwood_v3().circuit_version())))
    })
}

/// Builds the proving key ahead of the first send, so that send waits less.
pub fn warm_up() {
    with_proving_key(|_| ());
}

pub fn build(request: &str) -> Res<String> {
    let req: Value = serde_json::from_str(request).map_err(|_| "request is not JSON")?;
    let mut rng = UnwrapErr(SysRng);

    let network = match req["network"].as_str() {
        Some("main") => NetworkType::Main,
        Some("test") => NetworkType::Test,
        _ => return Err("unknown network"),
    };
    let branch_id = branch_id(&req["branch_id"])?;
    let known = BranchId::try_from(branch_id).ok();
    let expiry = u32::try_from(number(&req["expiry_height"], "bad expiry height")?)
        .map_err(|_| "bad expiry height")?;

    // Anchor: the empty Ironwood tree. Valid for an outputs-only bundle: the dummy spends are
    // value 0, so the circuit skips their Merkle path (mainnet tx 129800a3…, block 3662776).
    let anchor = orchard::Anchor::empty_tree();

    // Ironwood bundle: outputs only.
    let version = BundleVersion::ironwood_v3();
    let mut ob = Builder::new(BundleType::DEFAULT, version, version.default_flags(), anchor)
        .map_err(|_| "could not start the Ironwood bundle")?;
    // Throwaway ovk: lets us recover each output's rseed below for the X1's on-device
    // check, then is dropped. Privacy is as with no ovk (nobody keeps the key).
    let mut ovk_bytes = [0u8; 32];
    rand::Rng::fill_bytes(&mut rng, &mut ovk_bytes);
    let ovk = orchard::keys::OutgoingViewingKey::from(ovk_bytes);
    let shielded_outputs = list(&req["ironwood_outputs"], "bad ironwood outputs")?;
    for o in shielded_outputs {
        ob.add_output(
            Some(ovk.clone()),
            orchard_receiver(text(&o["address"], "bad address")?, network)?,
            NoteValue::from_raw(number(&o["value"], "bad amount")?),
            memo_bytes(o["memo"].as_str())?,
        )
        .map_err(|_| "could not add an Ironwood output")?;
    }
    let (ironwood, meta) = ob
        .build::<ZatBalance>(&mut rng)
        .map_err(|_| "could not build the Ironwood bundle")?
        .ok_or("no Ironwood outputs given")?;
    let n_actions = ironwood.actions().len();

    // Per declared output: its action and rseed, so the X1 can recompute cmx/epk.
    let ironwood_notes = (0..shielded_outputs.len())
        .map(|n| {
            let idx = meta.output_action_index(n).ok_or("output action index")?;
            let (note, _, _) = ironwood
                .recover_output_with_ovk(idx, &ovk)
                .ok_or("recover output with ovk")?;
            Ok(json!({"action_index": idx, "rseed": hex::encode(note.rseed().as_bytes())}))
        })
        .collect::<Res<Vec<_>>>()?;

    // Transparent part.
    let ins = list(&req["inputs"], "bad inputs")?;
    if ins.is_empty() {
        return Err("no transparent inputs");
    }
    let (mut coins, mut prevouts, mut amounts, mut scripts) = (vec![], vec![], vec![], vec![]);
    for i in ins {
        let txid = txid_internal(&i["txid"])?;
        let vout = u32::try_from(number(&i["vout"], "bad vout")?).map_err(|_| "bad vout")?;
        let value = zat(&i["value"])?;
        let script = script_bytes(&i["script_pubkey"])?;
        let mut prevout = [0u8; 36];
        prevout[..32].copy_from_slice(&txid);
        prevout[32..].copy_from_slice(&vout.to_le_bytes());
        coins.push(Coin {
            prevout,
            value: value.into_u64(),
            script: script.clone(),
        });
        prevouts.push(OutPoint::new(txid, vout));
        amounts.push(value);
        scripts.push(Script(Code(script)));
    }
    let (mut outs, mut vout) = (vec![], vec![]);
    for o in list(&req["t_outputs"], "bad transparent outputs")? {
        let value = zat(&o["value"])?;
        let script = script_bytes(&o["script_pubkey"])?;
        outs.push((value.into_u64(), script.clone()));
        vout.push(TxOut::new(value, Script(Code(script))));
    }

    // Sighashes with the plain branch id: one per transparent input, plus the shielded one
    // for the binding signature.
    let ironwood_digest: [u8; 32] = ironwood
        .commitment(OrchardTxVersion::V6)
        .map_err(|_| "Ironwood digest")?
        .into();
    let zip244 = Zip244::new(branch_id, expiry, &coins, &outs, ironwood_digest);
    let sighashes: Vec<[u8; 32]> = coins.iter().map(|c| zip244.transparent_sighash(c)).collect();
    let shielded = zip244.shielded_sighash();
    let mut txid = zip244.txid();
    txid.reverse();
    let txid = hex::encode(txid);

    if let Some(id) = known {
        let (crate_t, crate_s) = crate_sighashes(
            id,
            expiry,
            &prevouts,
            &amounts,
            &scripts,
            &vout,
            ironwood.clone(),
        )?;
        if crate_t != sighashes || crate_s != shielded {
            return Err("sighash differs from zcash_primitives");
        }
    }

    // Prove (Halo 2, the slow part) and add the binding + dummy spend signatures.
    let ironwood = with_proving_key(|pk| {
        ironwood
            .create_proof(pk, &mut rng)
            .map_err(|_| "Ironwood proof failed")?
            .apply_signatures(&mut rng, shielded, &[])
            .map_err(|_| "Ironwood signatures failed")
    })?;

    // Serialize with empty scriptSigs; cySync fills them in (they don't affect the txid).
    // The crate needs a BranchId it knows; the real id goes into the header afterwards.
    let placeholder = known.unwrap_or(BranchId::Nu8);
    let t_empty = tb::Bundle::from_legacy_parts(
        prevouts
            .into_iter()
            .map(|p| TxIn::<tb::Authorized>::from_parts(p, Script::default(), SEQUENCE))
            .collect(),
        vout,
        tb::Authorized,
    );
    let tx = TransactionData::<Authorized>::from_parts_v6(
        placeholder,
        LOCK_TIME,
        BlockHeight::from(expiry),
        Some(t_empty),
        None,
        None,
        Some(ironwood),
    )
    .freeze()
    .map_err(|_| "could not finish the transaction")?;
    let mut raw = vec![];
    tx.write(&mut raw).map_err(|_| "could not write the transaction")?;

    // ZIP 229 header: header, nVersionGroupId, nConsensusBranchId
    let expected = [
        V6_HEADER.to_le_bytes(),
        V6_VERSION_GROUP_ID.to_le_bytes(),
        u32::from(placeholder).to_le_bytes(),
    ]
    .concat();
    if raw.get(..12) != Some(&expected[..]) {
        return Err("unexpected transaction layout");
    }
    raw[8..12].copy_from_slice(&branch_id.to_le_bytes());
    if known.is_some() && tx.txid().to_string() != txid {
        return Err("txid differs from zcash_primitives");
    }

    Ok(json!({
        "unsigned_tx": hex::encode(raw),
        "txid": txid,
        "sighashes": sighashes.iter().map(hex::encode).collect::<Vec<_>>(),
        "ironwood_actions": n_actions,
        "ironwood_notes": ironwood_notes,
    })
    .to_string())
}
