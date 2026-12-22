//! Raw WASM interface, without wasm-bindgen glue, so cySync's TypeScript can load it the same
//! way in a Web Worker and in Node (CLI, jest), from both its ESM and CommonJS builds.
//!
//! JS side (see src/utils/zshield in coin-support-zcash):
//! - `zshield_alloc(len) -> ptr`: room for the request; write its UTF-8 bytes there.
//! - `zshield_build(ptr, len) -> result`: takes ownership of the request buffer. The result is
//!   1 status byte (0 ok, 1 error), a 4-byte LE length, then that many UTF-8 bytes: the result
//!   JSON or the error text.
//! - `zshield_free(result, 5 + length)`: frees the result.
//! - `zshield_warm_up()`: builds the proving key ahead of the first send.
//! - Import `env.zshield_random(ptr, len)`: must fill the bytes from crypto.getRandomValues.

use std::alloc::{Layout, alloc, dealloc};

#[link(wasm_import_module = "env")]
unsafe extern "C" {
    fn zshield_random(ptr: *mut u8, len: usize);
}

// getrandom 0.4 "custom" backend (build.sh sets --cfg getrandom_backend="custom")
#[unsafe(no_mangle)]
unsafe extern "Rust" fn __getrandom_v03_custom(
    dest: *mut u8,
    len: usize,
) -> Result<(), getrandom::Error> {
    unsafe { zshield_random(dest, len) };
    Ok(())
}

fn layout(len: usize) -> Layout {
    Layout::from_size_align(len, 1).expect("buffer size")
}

#[unsafe(no_mangle)]
pub extern "C" fn zshield_alloc(len: usize) -> *mut u8 {
    if len == 0 {
        return std::ptr::null_mut();
    }
    unsafe { alloc(layout(len)) }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn zshield_free(ptr: *mut u8, len: usize) {
    if !ptr.is_null() && len > 0 {
        unsafe { dealloc(ptr, layout(len)) };
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn zshield_warm_up() {
    crate::warm_up();
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn zshield_build(ptr: *mut u8, len: usize) -> *mut u8 {
    let result = if ptr.is_null() || len == 0 {
        Err("empty request")
    } else {
        let request = unsafe { std::slice::from_raw_parts(ptr, len) }.to_vec();
        unsafe { zshield_free(ptr, len) };
        std::str::from_utf8(&request)
            .map_err(|_| "request is not UTF-8")
            .and_then(crate::build)
    };
    let (status, body) = match &result {
        Ok(json) => (0u8, json.as_bytes()),
        Err(e) => (1u8, e.as_bytes()),
    };
    let size = 5 + body.len();
    let out = zshield_alloc(size);
    let buf = unsafe { std::slice::from_raw_parts_mut(out, size) };
    buf[0] = status;
    buf[1..5].copy_from_slice(&(body.len() as u32).to_le_bytes());
    buf[5..].copy_from_slice(body);
    out
}
