//! `--smoke-test`: start, wait for the frontend to report ready, then exit 0 (or 1).
//! The frontend also exercises the storage layer, in a temporary folder.

use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::State;

use crate::archive::{self, Plan};
use crate::media::{self, Imported};
use crate::paths::Paths;

/// How long the smoke test waits for the frontend before failing.
///
/// Each step of the frontend reports how long it took (`SMOKE_STEP`): the CI log shows how much
/// of this is left.
const TIMEOUT: Duration = Duration::from_secs(120);

/// Set by the frontend: `Ok` once everything works, `Err` with what failed.
static OUTCOME: Mutex<Option<Result<(), String>>> = Mutex::new(None);

pub fn requested() -> bool {
    std::env::args().any(|a| a == "--smoke-test")
}

/// Folder that keeps the smoke test away from the player's settings and campaigns.
pub fn home() -> PathBuf {
    std::env::temp_dir().join(format!("tome-terminal-smoke-{}", std::process::id()))
}

#[tauri::command]
pub fn is_smoke_test() -> bool {
    requested()
}

#[tauri::command]
pub fn app_ready() {
    report(Ok(()));
}

#[tauri::command]
pub fn app_failed(message: String) {
    eprintln!("frontend error: {message}");
    report(Err(message));
}

/// Under `--smoke-test` only: the frontend says how long one of its steps took.
#[tauri::command]
pub fn smoke_step(name: String, milliseconds: u64) {
    if requested() {
        println!("SMOKE_STEP {name}: {milliseconds} ms");
    }
}

/// Under `--smoke-test` only, in place of the file dialog: sends back a PDF of the page's own
/// the way `pick_pdf` does, from a file written and read like a picked one.
#[tauri::command(async)]
pub fn smoke_pick_pdf(name: String, bytes: Vec<u8>) -> Result<tauri::ipc::Response, String> {
    if !requested() {
        return Err("only for the smoke test".into());
    }
    let folder = std::env::temp_dir().join(format!("tome-terminal-pdf-{}", std::process::id()));
    std::fs::create_dir_all(&folder).map_err(|error| error.to_string())?;
    let source = folder.join(name);
    let loaded = std::fs::write(&source, bytes)
        .map_err(|error| error.to_string())
        .and_then(|()| crate::pdf::load(&source).map_err(String::from));
    let _ = std::fs::remove_dir_all(folder);
    loaded.map(tauri::ipc::Response::new)
}

/// Under `--smoke-test` only, in place of the file dialog: imports a picture of our own.
#[tauri::command(async)]
pub fn smoke_add_media(
    paths: State<'_, Paths>,
    campaign: String,
    batch: String,
) -> Result<Imported, String> {
    if !requested() {
        return Err("only for the smoke test".into());
    }
    let source = std::env::temp_dir().join(format!("tome-terminal-{}.png", std::process::id()));
    std::fs::write(&source, include_bytes!("../icons/32x32.png"))
        .map_err(|error| error.to_string())?;
    let imported = media::add(&paths, &campaign, &batch, std::slice::from_ref(&source));
    let _ = std::fs::remove_file(source);
    imported
}

/// Under `--smoke-test` only, in place of the file dialogs: exports a campaign to a temporary
/// zip and imports it as `target`.
#[tauri::command(async)]
pub fn smoke_archive(
    paths: State<'_, Paths>,
    campaign: String,
    target: String,
    plan: Plan,
) -> Result<(), String> {
    if !requested() {
        return Err("only for the smoke test".into());
    }
    let file = std::env::temp_dir().join(format!("tome-terminal-{}.zip", std::process::id()));
    let done = archive::export(&paths, &campaign, &plan, "smoke", "", &file)
        .and_then(|_| archive::import(&paths, &file, &target));
    let _ = std::fs::remove_file(file);
    done
}

/// What the fake Ollama of the smoke test answers (the shape of the real one, as seen on 0.40).
const FAKE_TAGS: &str = r#"{"models":[
  {"name":"élan:7b","model":"élan:7b","modified_at":"2026-11-28T12:25:12.413229549-05:00","size":4123456789,
   "digest":"abc","details":{"family":"llama","parameter_size":"7.2B","quantization_level":"Q4_K_M","context_length":8192},
   "capabilities":["completion","tools"]},
  {"name":"embed:latest","model":"embed:latest","size":274302450,"details":{"family":"bert"},"capabilities":["embedding"]},
  {"name":"old:1b","model":"old:1b","size":1000}]}"#;

const FAKE_MODELS: &str = r#"{"object":"list","data":[
  {"id":"qwen3:8b","object":"model"},
  {"id":"vendor/picture","pricing":{"prompt":"0.000003","completion":"0.000015"},"architecture":{"output_modalities":["image"]}}]}"#;

/// A piece of an answer, and how long to wait before the next one.
type Piece = (&'static [u8], u64);

/// Writes an answer by pieces; stops quietly when the client has left.
fn answer(stream: &mut std::net::TcpStream, status: &str, kind: &str, pieces: &[Piece]) {
    use std::io::Write;
    let head = format!("HTTP/1.1 {status}\r\nContent-Type: {kind}\r\nConnection: close\r\n\r\n");
    if stream.write_all(head.as_bytes()).is_err() {
        return;
    }
    for (bytes, wait) in pieces {
        if stream
            .write_all(bytes)
            .and_then(|()| stream.flush())
            .is_err()
        {
            return;
        }
        std::thread::sleep(Duration::from_millis(*wait));
    }
}

/// One connection of the fake provider: `GET` and `POST`, by path.
fn serve_fake_ai(mut stream: std::net::TcpStream) {
    use std::io::Read;
    let mut request = [0_u8; 4096];
    let read = stream.read(&mut request).unwrap_or(0);
    let head = String::from_utf8_lossy(&request[..read]).into_owned();
    let mut words = head.split_whitespace();
    let (method, path) = (words.next().unwrap_or(""), words.next().unwrap_or(""));
    const JSON: &str = "application/json";
    const NDJSON: &str = "application/x-ndjson";
    const SSE: &str = "text/event-stream";
    // The key of the keychain test: only the page of the smoke test knows it.
    let signed = head
        .lines()
        .any(|line| line.eq_ignore_ascii_case("authorization: bearer sk-smoke"));
    match (method, path) {
        // A server that wants a key: it is told who is asking by the native side alone.
        ("GET" | "POST", path) if path.starts_with("/auth/") && !signed => answer(
            &mut stream,
            "401 Unauthorized",
            JSON,
            &[(br#"{"error":{"message":"No auth credentials found","code":401}}"#, 0)],
        ),
        ("GET", "/auth/v1/models") => answer(&mut stream, "200 OK", JSON, &[(FAKE_MODELS.as_bytes(), 0)]),
        ("POST", "/auth/v1/chat/completions") => answer(
            &mut stream,
            "200 OK",
            SSE,
            &[(b"data: {\"choices\":[{\"delta\":{\"content\":\"Signed\"},\"finish_reason\":\"stop\"}]}\n\ndata: [DONE]\n\n", 0)],
        ),
        ("GET", "/api/version") => answer(&mut stream, "200 OK", JSON, &[(br#"{"version":"0.0.0-smoke"}"#, 0)]),
        ("GET", "/api/tags") => answer(&mut stream, "200 OK", JSON, &[(FAKE_TAGS.as_bytes(), 0)]),
        ("GET", "/v1/models") => answer(&mut stream, "200 OK", JSON, &[(FAKE_MODELS.as_bytes(), 0)]),
        // The accented letter is cut in two between pieces, and so is the last line.
        ("POST", "/api/chat") => answer(
            &mut stream,
            "200 OK",
            NDJSON,
            &[
                (b"{\"message\":{\"content\":\"Bon\"},\"done\":false}\n{\"message\":{\"content\":\"\xc3", 30),
                (b"\xa9t\xc3\xa9\"},\"done\":false}\n{\"message\":{\"content\":\"\"},\"done\":true,", 30),
                (b"\"prompt_eval_count\":12,\"eval_count\":3}\n", 0),
            ],
        ),
        ("POST", "/v1/chat/completions") => answer(
            &mut stream,
            "200 OK",
            SSE,
            &[
                (b": PROCESSING\n\ndata: {\"choices\":[{\"delta\":{\"content\":\"Sal\"}}]}\n\n", 30),
                (b"data: {\"choices\":[{\"delta\":{\"content\":\"ut\"},\"finish_reason\":\"stop\"}]}\n\n", 30),
                (b"data: {\"choices\":[],\"usage\":{\"prompt_tokens\":7,\"completion_tokens\":2}}\n\ndata: [DONE]\n\n", 0),
            ],
        ),
        // Says a word, then goes on for as long as the client listens: the cancel test.
        ("POST", "/slow/api/chat") => {
            let word: Piece = (b"{\"message\":{\"content\":\"lent\"},\"done\":false}\n", 50);
            let pieces = vec![word; 400];
            answer(&mut stream, "200 OK", NDJSON, &pieces);
        }
        ("POST", "/denied/v1/chat/completions") => answer(
            &mut stream,
            "401 Unauthorized",
            JSON,
            &[(br#"{"error":{"message":"No auth credentials found","code":401}}"#, 0)],
        ),
        ("POST", "/broke/v1/chat/completions") => answer(
            &mut stream,
            "429 Too Many Requests",
            JSON,
            &[(br#"{"error":{"message":"Rate limit exceeded"}}"#, 0)],
        ),
        _ => answer(&mut stream, "404 Not Found", JSON, &[(br#"{"error":"not found"}"#, 0)]),
    }
}

/// Addresses of this machine for the smoke test of the AI providers.
#[derive(serde::Serialize)]
pub struct FakeAi {
    /// A server that answers like Ollama and like a server with the API of OpenAI.
    open: String,
    /// An address nothing listens at.
    closed: String,
}

/// Under `--smoke-test` only: a server of this machine that answers like the providers, so that
/// they are exercised through the real native requests.
#[tauri::command]
pub fn smoke_ai() -> Result<FakeAi, String> {
    if !requested() {
        return Err("only for the smoke test".into());
    }
    let address = |listener: &std::net::TcpListener| {
        listener
            .local_addr()
            .map(|address| format!("http://{address}"))
            .map_err(|error| error.to_string())
    };
    let bind = || std::net::TcpListener::bind("127.0.0.1:0").map_err(|error| error.to_string());
    let listener = bind()?;
    let open = address(&listener)?;
    // Bound, read, then dropped: a port that just refused nobody.
    let closed = address(&bind()?)?;
    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            // One thread each: a slow answer must not hold the others.
            std::thread::spawn(move || serve_fake_ai(stream));
        }
    });
    Ok(FakeAi { open, closed })
}

/// Under `--smoke-test` only, and only when `TOME_SMOKE_KEYCHAIN=1` (it may open a dialog of the
/// desktop to unlock a wallet): writes, reads and deletes a throwaway entry in the real credential
/// store of the system, and says how it went. The store may legitimately be missing (a build
/// machine), so this never fails the smoke test.
#[tauri::command(async)]
pub fn smoke_keychain() -> Result<String, String> {
    if !requested() {
        return Err("only for the smoke test".into());
    }
    if std::env::var_os("TOME_SMOKE_KEYCHAIN").is_none_or(|value| value != "1") {
        return Ok("skipped".into());
    }
    let outcome = crate::keys::probe_system().map_or_else(String::from, |()| "ok".into());
    println!("SMOKE_KEYCHAIN {outcome}");
    Ok(outcome)
}

fn report(outcome: Result<(), String>) {
    if let Ok(mut slot) = OUTCOME.lock() {
        slot.get_or_insert(outcome);
    }
}

fn outcome() -> Option<Result<(), String>> {
    OUTCOME.lock().ok().and_then(|slot| slot.clone())
}

pub fn run(app: tauri::AppHandle, temporary_home: Option<&Path>) {
    let deadline = Instant::now() + TIMEOUT;
    let mut result = None;
    while result.is_none() && Instant::now() < deadline {
        std::thread::sleep(Duration::from_millis(200));
        result = outcome();
    }
    if let Some(folder) = temporary_home {
        let _ = std::fs::remove_dir_all(folder);
    }
    match result {
        Some(Ok(())) => {
            println!("SMOKE_OK: window loaded, frontend and storage ready");
            app.exit(0);
        }
        Some(Err(message)) => {
            eprintln!("SMOKE_FAIL: {message}");
            std::process::exit(1);
        }
        None => {
            eprintln!("SMOKE_FAIL: frontend not ready after {TIMEOUT:?}");
            std::process::exit(1);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_first_report_wins() {
        assert_eq!(outcome(), None);
        app_failed("boom".into());
        app_ready();
        assert_eq!(outcome(), Some(Err("boom".into())));
    }
}
