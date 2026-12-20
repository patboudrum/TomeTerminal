//! Network access of the AI providers (ADR-054, ADR-055). The page never opens a connection
//! itself: the CSP keeps `connect-src` closed, and the keys of phase 8.3 will be added here, on
//! the native side, so that they never reach the page.
//!
//! Two doors: a bounded GET (`ai_get`) and a POST whose answer comes back in pieces
//! (`ai_stream`, stopped by `ai_cancel`). Both: `http` or `https`, no credentials in the address,
//! no redirect followed, a delay, a size limit. What an answer means is the business of the
//! TypeScript providers.

use std::collections::{HashMap, HashSet};
use std::sync::Mutex;
use std::time::Duration;

use futures_util::future::{AbortHandle, Abortable};
use reqwest::{redirect, Client, Url};
use serde::Serialize;
use tauri::ipc::Channel;
use tauri::WebviewWindow;

use crate::keys::Keys;

/// An answer of a provider is a list of models or a few words; far above that is not one. The
/// same bound holds for everything one stream says.
pub const MAX_BODY: usize = 8 * 1024 * 1024;

/// What of a refused request is read to tell why: an error message is short.
const MAX_ERROR_BODY: usize = 16 * 1024;

/// Shorter than this is a mistake of the caller; longer, a request that hangs for good.
const MIN_TIMEOUT_MS: u64 = 200;
const MAX_TIMEOUT_MS: u64 = 120_000;

/// Connecting is quick or never: a model that thinks is not a connection that waits.
const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Reply {
    pub status: u16,
    pub body: String,
}

/// What a stream tells the page, in this order: `head` once, `text` as many times as needed,
/// then `end` once if nothing went wrong (the command's own answer may come before the last
/// messages of a channel: only `end` says that all of them are there).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum StreamEvent {
    Head { status: u16 },
    Text { text: String },
    End,
}

/// The address to call, or `invalidUrl`: `http` or `https`, a host, no credentials, no query, no
/// fragment.
pub fn check_url(raw: &str) -> Result<Url, &'static str> {
    let url = Url::parse(raw).map_err(|_| "invalidUrl")?;
    let plain = matches!(url.scheme(), "http" | "https")
        && url.host_str().is_some_and(|host| !host.is_empty())
        && url.username().is_empty()
        && url.password().is_none()
        && url.query().is_none()
        && url.fragment().is_none();
    if plain {
        Ok(url)
    } else {
        Err("invalidUrl")
    }
}

pub fn clamp_timeout(milliseconds: u64) -> Duration {
    Duration::from_millis(milliseconds.clamp(MIN_TIMEOUT_MS, MAX_TIMEOUT_MS))
}

/// What a failed connection says on the way down, for a failure of the secure channel: a
/// certificate that is refused (expired, unknown issuer, another name) or a server that does not
/// speak TLS where `https` was written.
fn is_tls(error: &reqwest::Error) -> bool {
    let mut cause = std::error::Error::source(error);
    while let Some(next) = cause {
        let text = next.to_string().to_lowercase();
        if ["certificate", "corrupt message", "handshake", "tls"]
            .iter()
            .any(|word| text.contains(word))
        {
            return true;
        }
        cause = next.source();
    }
    false
}

/// `timeout`, `offline` (nothing accepted the connection) and `tls` are told apart from the rest
/// because the player is told different things.
fn classify(error: &reqwest::Error) -> &'static str {
    if error.is_timeout() {
        "timeout"
    } else if error.is_connect() && is_tls(error) {
        "tls"
    } else if error.is_connect() {
        "offline"
    } else {
        "failed"
    }
}

/// `timeout`: how long a whole GET may take, or how long a stream may say nothing.
fn client(url: &Url, timeout: Duration, whole: bool) -> Result<Client, &'static str> {
    let builder = Client::builder()
        // A redirect would send the request to an address nobody checked.
        .redirect(redirect::Policy::none())
        .connect_timeout(CONNECT_TIMEOUT.min(timeout))
        .user_agent("TomeTerminal");
    let builder = if whole {
        builder.timeout(timeout)
    } else {
        builder.read_timeout(timeout)
    };
    // The system proxy would carry a request of this machine's own network somewhere else; a
    // service on the Internet may be reached through the one the system gives.
    let builder = if url.scheme() == "http" {
        builder.no_proxy()
    } else {
        builder
    };
    builder.build().map_err(|_| "failed")
}

/// Adds the key (an `Authorization` value) to a request. The header is marked sensitive, so that
/// nothing that prints a request (a debug log, an error) shows it.
fn authorize(
    request: reqwest::RequestBuilder,
    auth: Option<&str>,
) -> Result<reqwest::RequestBuilder, &'static str> {
    let Some(auth) = auth else {
        return Ok(request);
    };
    let mut value = reqwest::header::HeaderValue::from_str(auth).map_err(|_| "failed")?;
    value.set_sensitive(true);
    Ok(request.header(reqwest::header::AUTHORIZATION, value))
}

/// The key to send to `raw` for `provider`, if it has one. `keyOrigin` and `insecureKey` say why a
/// key that exists is not sent; the request is not made without it, since the server would answer
/// "unauthorized" and the player would not know why.
fn key_for(keys: &Keys, provider: Option<&str>, raw: &str) -> Result<Option<String>, &'static str> {
    match provider {
        None => Ok(None),
        Some(provider) => keys.authorization(provider, &check_url(raw)?),
    }
}

/// Errors are codes the page translates: `invalidUrl`, `offline`, `timeout`, `tls`, `tooLarge`,
/// `badResponse` (not text) and `failed`. A status other than 2xx is **not** an error here.
pub async fn fetch(
    raw: &str,
    timeout: Duration,
    auth: Option<&str>,
) -> Result<Reply, &'static str> {
    let url = check_url(raw)?;
    let mut response = authorize(client(&url, timeout, true)?.get(url), auth)?
        .send()
        .await
        .map_err(|e| classify(&e))?;
    let status = response.status().as_u16();
    if response
        .content_length()
        .is_some_and(|length| length > MAX_BODY as u64)
    {
        return Err("tooLarge");
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|e| classify(&e))? {
        if bytes.len() + chunk.len() > MAX_BODY {
            return Err("tooLarge");
        }
        bytes.extend_from_slice(&chunk);
    }
    let body = String::from_utf8(bytes).map_err(|_| "badResponse")?;
    Ok(Reply { status, body })
}

/// Cuts what is complete text off `pending`; a character that is cut in two by the end of a
/// piece waits for the next one. Bytes that can never be text are `badResponse`.
fn take_text(pending: &mut Vec<u8>) -> Result<String, &'static str> {
    match std::str::from_utf8(pending) {
        Ok(text) => {
            let text = text.to_owned();
            pending.clear();
            Ok(text)
        }
        Err(error) if error.error_len().is_none() => {
            let text = String::from_utf8_lossy(&pending[..error.valid_up_to()]).into_owned();
            pending.drain(..error.valid_up_to());
            Ok(text)
        }
        Err(_) => Err("badResponse"),
    }
}

/// POSTs `body` (JSON text) and hands every piece of the answer to `emit`, which says whether to
/// go on (`false`: the page is gone). `idle` is how long the server may say nothing. A status
/// other than 2xx is told by `head`, followed by what the server says, cut short: the page
/// decides what it means.
pub async fn stream(
    raw: &str,
    body: String,
    idle: Duration,
    auth: Option<&str>,
    mut emit: impl FnMut(StreamEvent) -> bool,
) -> Result<(), &'static str> {
    let url = check_url(raw)?;
    let request = client(&url, idle, false)?
        .post(url)
        .header("Content-Type", "application/json")
        .header(
            "Accept",
            "text/event-stream, application/x-ndjson, application/json",
        )
        .body(body);
    let mut response = authorize(request, auth)?
        .send()
        .await
        .map_err(|e| classify(&e))?;
    let status = response.status().as_u16();
    let refused = !response.status().is_success();
    if !emit(StreamEvent::Head { status }) {
        return Err("cancelled");
    }
    let limit = if refused { MAX_ERROR_BODY } else { MAX_BODY };
    let (mut total, mut pending) = (0_usize, Vec::new());
    while let Some(chunk) = response.chunk().await.map_err(|e| classify(&e))? {
        total += chunk.len();
        if total > limit {
            // An error message is cut short; a stream that goes on for ever is not one.
            if refused {
                break;
            }
            return Err("tooLarge");
        }
        pending.extend_from_slice(&chunk);
        let text = take_text(&mut pending)?;
        if !text.is_empty() && !emit(StreamEvent::Text { text }) {
            return Err("cancelled");
        }
    }
    // Something left over is a character that never ended.
    if !pending.is_empty() && !refused {
        return Err("badResponse");
    }
    emit(StreamEvent::End);
    Ok(())
}

/// Streams that are under way, and the ones that were stopped before they were under way.
#[derive(Default)]
struct StreamTable {
    running: HashMap<String, AbortHandle>,
    /// A stop can overtake its stream (two messages, two tasks): it waits here for it. The page
    /// only stops streams it has started, so this stays empty or very small; it is bounded all
    /// the same.
    early: HashSet<String>,
}

const MAX_EARLY: usize = 64;

/// The streams under way, so that the page can stop one. Keyed by window and number: two
/// windows count from the same start.
#[derive(Default)]
pub struct Streams(Mutex<StreamTable>);

impl Streams {
    fn key(window: &str, id: u32) -> String {
        format!("{window}:{id}")
    }

    /// `false` when the stream was stopped before it began: it must not run.
    fn begin(&self, key: String, handle: AbortHandle) -> bool {
        let Ok(mut table) = self.0.lock() else {
            return true;
        };
        if table.early.remove(&key) {
            return false;
        }
        table.running.insert(key, handle);
        true
    }

    fn end(&self, key: &str) {
        if let Ok(mut table) = self.0.lock() {
            table.running.remove(key);
        }
    }

    /// `true` for a stream that was running. One that is not (yet, or any more) is remembered
    /// for the moment it starts, if it does.
    pub fn cancel(&self, window: &str, id: u32) -> bool {
        let key = Self::key(window, id);
        let Ok(mut table) = self.0.lock() else {
            return false;
        };
        if let Some(handle) = table.running.remove(&key) {
            handle.abort();
            return true;
        }
        if table.early.len() >= MAX_EARLY {
            table.early.clear();
        }
        table.early.insert(key);
        false
    }
}

#[tauri::command]
pub async fn ai_get(
    keys: tauri::State<'_, Keys>,
    url: String,
    timeout_ms: u64,
    provider: Option<String>,
) -> Result<Reply, String> {
    let auth = key_for(&keys, provider.as_deref(), &url)?;
    fetch(&url, clamp_timeout(timeout_ms), auth.as_deref())
        .await
        .map_err(String::from)
}

/// Runs the stream numbered `id` of this window; ends with `Ok` when the server is done and
/// `cancelled` when `ai_cancel` (or the page going away) stopped it.
#[tauri::command]
#[allow(clippy::too_many_arguments)] // Tauri injects four of them; the page sends the rest by name.
pub async fn ai_stream(
    window: WebviewWindow,
    streams: tauri::State<'_, Streams>,
    keys: tauri::State<'_, Keys>,
    id: u32,
    url: String,
    body: String,
    idle_ms: u64,
    provider: Option<String>,
    on_event: Channel<StreamEvent>,
) -> Result<(), String> {
    let auth = key_for(&keys, provider.as_deref(), &url)?;
    let key = Streams::key(window.label(), id);
    let (handle, registration) = AbortHandle::new_pair();
    if !streams.begin(key.clone(), handle) {
        return Err("cancelled".into());
    }
    let work = stream(
        &url,
        body,
        clamp_timeout(idle_ms),
        auth.as_deref(),
        |event| on_event.send(event).is_ok(),
    );
    let outcome = Abortable::new(work, registration).await;
    streams.end(&key);
    match outcome {
        Ok(result) => result.map_err(String::from),
        Err(_) => Err("cancelled".into()),
    }
}

/// Stops a stream of this window; one that is already over is left alone.
#[tauri::command]
pub fn ai_cancel(window: WebviewWindow, streams: tauri::State<'_, Streams>, id: u32) -> bool {
    streams.cancel(window.label(), id)
}

#[cfg(test)]
mod tests {
    use std::io::{Read, Write};
    use std::net::TcpListener;

    use super::*;

    /// Answers every connection with `answer` after `delay`, on a free port of this machine.
    fn serve(answer: Vec<u8>, delay: Duration) -> String {
        let listener = TcpListener::bind("127.0.0.1:0").expect("a free port");
        let address = format!("http://{}", listener.local_addr().expect("an address"));
        std::thread::spawn(move || {
            for stream in listener.incoming().flatten() {
                let mut stream = stream;
                let answer = answer.clone();
                std::thread::spawn(move || {
                    let mut request = [0_u8; 2048];
                    let _ = stream.read(&mut request);
                    std::thread::sleep(delay);
                    let _ = stream.write_all(&answer);
                });
            }
        });
        address
    }

    fn http(status: &str, headers: &str, body: &[u8]) -> Vec<u8> {
        let mut answer =
            format!("HTTP/1.1 {status}\r\n{headers}Connection: close\r\n\r\n").into_bytes();
        answer.extend_from_slice(body);
        answer
    }

    fn get(address: &str, path: &str) -> Result<Reply, &'static str> {
        tauri::async_runtime::block_on(fetch(
            &format!("{address}{path}"),
            Duration::from_secs(5),
            None,
        ))
    }

    #[test]
    fn only_a_plain_http_address_is_accepted() {
        for good in [
            "http://localhost:11434",
            "http://127.0.0.1:1234/v1",
            "http://[::1]:11434",
        ] {
            assert!(check_url(good).is_ok(), "{good}");
        }
        for bad in [
            "",
            "localhost:11434",
            "ftp://localhost",
            "file:///etc/passwd",
            "http://user@localhost",
            "http://user:secret@localhost",
            "http://localhost?key=1",
            "http://localhost/#top",
            "http://",
            "javascript:alert(1)",
        ] {
            assert_eq!(check_url(bad).err(), Some("invalidUrl"), "{bad}");
        }
    }

    #[test]
    fn the_delay_stays_within_bounds() {
        assert_eq!(clamp_timeout(0), Duration::from_millis(200));
        assert_eq!(clamp_timeout(3_000), Duration::from_secs(3));
        assert_eq!(clamp_timeout(u64::MAX), Duration::from_secs(120));
    }

    #[test]
    fn a_json_answer_comes_back_with_its_status() {
        let body = br#"{"version":"0.1"}"#;
        let address = serve(
            http("200 OK", "Content-Type: application/json\r\n", body),
            Duration::ZERO,
        );
        let reply = get(&address, "/api/version").expect("a reply");
        assert_eq!(reply.status, 200);
        assert_eq!(reply.body.as_bytes(), body);
    }

    #[test]
    fn a_status_other_than_ok_is_an_answer_not_an_error() {
        let address = serve(http("404 Not Found", "", b"nope"), Duration::ZERO);
        let reply = get(&address, "/x").expect("a reply");
        assert_eq!((reply.status, reply.body.as_str()), (404, "nope"));
    }

    #[test]
    fn a_redirect_is_not_followed() {
        let target = serve(http("200 OK", "", b"elsewhere"), Duration::ZERO);
        let address = serve(
            http("302 Found", &format!("Location: {target}/\r\n"), b""),
            Duration::ZERO,
        );
        let reply = get(&address, "/").expect("a reply");
        assert_eq!(reply.status, 302);
        assert_eq!(reply.body, "");
    }

    #[test]
    fn nothing_listening_is_offline() {
        let address = {
            let listener = TcpListener::bind("127.0.0.1:0").expect("a free port");
            format!("http://{}", listener.local_addr().expect("an address"))
        };
        assert_eq!(get(&address, "/").err(), Some("offline"));
    }

    #[test]
    fn a_server_that_hangs_is_a_timeout() {
        let address = serve(http("200 OK", "", b"late"), Duration::from_secs(3));
        let started = std::time::Instant::now();
        let outcome =
            tauri::async_runtime::block_on(fetch(&address, Duration::from_millis(300), None));
        assert_eq!(outcome.err(), Some("timeout"));
        assert!(started.elapsed() < Duration::from_secs(2));
    }

    #[test]
    fn a_body_over_the_limit_is_refused_whether_announced_or_not() {
        let announced = serve(
            http(
                "200 OK",
                &format!("Content-Length: {}\r\n", MAX_BODY + 1),
                b"short",
            ),
            Duration::ZERO,
        );
        assert_eq!(get(&announced, "/").err(), Some("tooLarge"));
        let unannounced = serve(
            http("200 OK", "", &vec![b'a'; MAX_BODY + 1]),
            Duration::ZERO,
        );
        assert_eq!(get(&unannounced, "/").err(), Some("tooLarge"));
        let exact = serve(http("200 OK", "", &vec![b'a'; MAX_BODY]), Duration::ZERO);
        assert_eq!(get(&exact, "/").expect("a reply").body.len(), MAX_BODY);
    }

    #[test]
    fn something_that_is_not_text_is_refused() {
        let address = serve(http("200 OK", "", &[0xff, 0xfe, 0x00]), Duration::ZERO);
        assert_eq!(get(&address, "/").err(), Some("badResponse"));
    }

    #[test]
    fn something_that_is_not_http_fails() {
        let address = serve(b"\x00garbage\r\n\r\n".to_vec(), Duration::ZERO);
        assert_eq!(get(&address, "/").err(), Some("failed"));
    }

    #[test]
    fn a_bad_address_is_refused_before_any_connection() {
        let outcome = tauri::async_runtime::block_on(fetch(
            "ftp://example.org",
            Duration::from_secs(1),
            None,
        ));
        assert_eq!(outcome.err(), Some("invalidUrl"));
    }

    // ---- streams ----

    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::Arc;

    enum Part {
        Bytes(Vec<u8>),
        Wait(u64),
    }

    /// Answers `head`, then writes the parts one by one; `gone` becomes true once the client has
    /// hung up (a write that fails, or a read that returns).
    fn serve_parts(head: &str, parts: Vec<Part>) -> (String, Arc<AtomicBool>) {
        let listener = TcpListener::bind("127.0.0.1:0").expect("a free port");
        let address = format!("http://{}", listener.local_addr().expect("an address"));
        let gone = Arc::new(AtomicBool::new(false));
        let (flag, head) = (gone.clone(), head.to_owned());
        std::thread::spawn(move || {
            let Ok((mut stream, _)) = listener.accept() else {
                return;
            };
            let mut request = [0_u8; 4096];
            let _ = stream.read(&mut request);
            let _ = stream
                .write_all(format!("HTTP/1.1 {head}\r\nConnection: close\r\n\r\n").as_bytes());
            let _ = stream.flush();
            for part in parts {
                match part {
                    Part::Wait(ms) => std::thread::sleep(Duration::from_millis(ms)),
                    Part::Bytes(bytes) => {
                        if stream
                            .write_all(&bytes)
                            .and_then(|()| stream.flush())
                            .is_err()
                        {
                            flag.store(true, Ordering::SeqCst);
                            return;
                        }
                    }
                }
            }
        });
        (address, gone)
    }

    fn bytes(text: &str) -> Part {
        Part::Bytes(text.as_bytes().to_vec())
    }

    fn run(address: &str, idle: Duration) -> (Vec<StreamEvent>, Result<(), &'static str>) {
        let mut seen = Vec::new();
        let outcome =
            tauri::async_runtime::block_on(stream(address, "{}".into(), idle, None, |event| {
                seen.push(event);
                true
            }));
        (seen, outcome)
    }

    fn text_of(events: &[StreamEvent]) -> String {
        events
            .iter()
            .filter_map(|event| match event {
                StreamEvent::Text { text } => Some(text.as_str()),
                StreamEvent::Head { .. } | StreamEvent::End => None,
            })
            .collect()
    }

    #[test]
    fn a_stream_tells_its_status_then_its_text_in_order() {
        let (address, _) = serve_parts(
            "200 OK",
            vec![
                bytes("data: un\n\n"),
                Part::Wait(50),
                bytes("data: deux\n\n"),
            ],
        );
        let (events, outcome) = run(&address, Duration::from_secs(5));
        assert_eq!(outcome, Ok(()));
        assert_eq!(events[0], StreamEvent::Head { status: 200 });
        assert_eq!(text_of(&events), "data: un\n\ndata: deux\n\n");
        assert_eq!(events.last(), Some(&StreamEvent::End));
    }

    #[test]
    fn a_character_cut_between_two_pieces_is_put_back_together() {
        let word = "élan 🐉".as_bytes().to_vec();
        // Every byte alone: each multi-byte character is cut at every possible place.
        let parts = word
            .iter()
            .flat_map(|byte| [Part::Bytes(vec![*byte]), Part::Wait(5)])
            .collect();
        let (address, _) = serve_parts("200 OK", parts);
        let (events, outcome) = run(&address, Duration::from_secs(5));
        assert_eq!(outcome, Ok(()));
        assert_eq!(text_of(&events), "élan 🐉");
    }

    #[test]
    fn a_refusal_comes_with_its_status_and_what_the_server_says() {
        let (address, _) = serve_parts(
            "401 Unauthorized",
            vec![bytes(r#"{"error":{"message":"no key"}}"#)],
        );
        let (events, outcome) = run(&address, Duration::from_secs(5));
        assert_eq!(outcome, Ok(()));
        assert_eq!(events[0], StreamEvent::Head { status: 401 });
        assert_eq!(text_of(&events), r#"{"error":{"message":"no key"}}"#);
    }

    #[test]
    fn what_a_refusal_says_is_cut_short() {
        let (address, _) = serve_parts(
            "500 Oops",
            vec![Part::Bytes(vec![b'x'; MAX_ERROR_BODY * 3])],
        );
        let (events, outcome) = run(&address, Duration::from_secs(5));
        assert_eq!(outcome, Ok(()));
        assert!(text_of(&events).len() <= MAX_ERROR_BODY);
    }

    #[test]
    fn a_server_that_goes_quiet_is_a_timeout() {
        let (address, _) = serve_parts("200 OK", vec![bytes("a"), Part::Wait(3_000)]);
        let started = std::time::Instant::now();
        let (events, outcome) = run(&address, Duration::from_millis(300));
        assert_eq!(outcome, Err("timeout"));
        // What came before is not lost.
        assert_eq!(text_of(&events), "a");
        assert!(started.elapsed() < Duration::from_secs(2));
    }

    #[test]
    fn a_stream_that_never_ends_is_stopped_at_the_limit() {
        let (address, _) = serve_parts("200 OK", vec![Part::Bytes(vec![b'a'; MAX_BODY + 1])]);
        let (_, outcome) = run(&address, Duration::from_secs(5));
        assert_eq!(outcome, Err("tooLarge"));
    }

    #[test]
    fn what_is_not_text_is_refused_and_so_is_a_text_that_stops_in_a_character() {
        let (address, _) = serve_parts("200 OK", vec![Part::Bytes(vec![b'a', 0xff, b'b'])]);
        assert_eq!(run(&address, Duration::from_secs(5)).1, Err("badResponse"));
        let (address, _) = serve_parts("200 OK", vec![Part::Bytes(vec![b'a', 0xc3])]);
        assert_eq!(run(&address, Duration::from_secs(5)).1, Err("badResponse"));
    }

    #[test]
    fn a_page_that_is_gone_stops_the_stream_and_the_connection() {
        let (address, gone) = serve_parts(
            "200 OK",
            (0..100)
                .flat_map(|_| [bytes("x"), Part::Wait(20)])
                .collect(),
        );
        let outcome = tauri::async_runtime::block_on(stream(
            &address,
            "{}".into(),
            Duration::from_secs(5),
            None,
            |event| !matches!(event, StreamEvent::Text { .. }),
        ));
        assert_eq!(outcome, Err("cancelled"));
        std::thread::sleep(Duration::from_millis(500));
        assert!(
            gone.load(Ordering::SeqCst),
            "the server saw the client leave"
        );
    }

    #[test]
    fn cancelling_stops_a_stream_at_once_and_closes_the_connection() {
        let (address, gone) = serve_parts(
            "200 OK",
            std::iter::once(bytes("first"))
                .chain((0..200).flat_map(|_| [Part::Wait(25), bytes(".")]))
                .collect(),
        );
        let streams = Streams::default();
        let (handle, registration) = AbortHandle::new_pair();
        assert!(streams.begin(Streams::key("main", 7), handle));
        let started = std::time::Instant::now();
        let outcome = tauri::async_runtime::block_on(async {
            let work = stream(
                &address,
                "{}".into(),
                Duration::from_secs(30),
                None,
                |event| {
                    // Stop as soon as the first text has come.
                    if matches!(event, StreamEvent::Text { .. }) {
                        assert!(streams.cancel("main", 7));
                    }
                    true
                },
            );
            Abortable::new(work, registration).await
        });
        assert!(outcome.is_err(), "the stream was aborted");
        assert!(started.elapsed() < Duration::from_secs(2));
        // Stopping again, or a stream that never was, is not an error.
        assert!(!streams.cancel("main", 7));
        std::thread::sleep(Duration::from_millis(600));
        assert!(
            gone.load(Ordering::SeqCst),
            "the server saw the client leave"
        );
    }

    #[test]
    fn a_stop_that_overtakes_its_stream_is_not_lost() {
        let streams = Streams::default();
        // The stop comes first: nothing runs yet.
        assert!(!streams.cancel("main", 3));
        let (handle, _) = AbortHandle::new_pair();
        assert!(
            !streams.begin(Streams::key("main", 3), handle),
            "the stream must not start"
        );
        // It was used up: the next stream with this number runs.
        let (handle, _) = AbortHandle::new_pair();
        assert!(streams.begin(Streams::key("main", 3), handle));
        // Another window's stream with the same number was not concerned.
        assert!(!streams.cancel("detached-play", 3));
        let (handle, _) = AbortHandle::new_pair();
        assert!(streams.begin(Streams::key("main", 4), handle));
    }

    #[test]
    fn what_is_waiting_for_a_stream_that_never_comes_is_bounded() {
        let streams = Streams::default();
        for id in 0..1000 {
            streams.cancel("main", id);
        }
        assert!(streams.0.lock().unwrap().early.len() <= MAX_EARLY);
    }

    #[test]
    fn streams_of_two_windows_do_not_meet() {
        let streams = Streams::default();
        let (first, _) = AbortHandle::new_pair();
        let (second, _) = AbortHandle::new_pair();
        assert!(streams.begin(Streams::key("main", 1), first));
        assert!(streams.begin(Streams::key("detached-play", 1), second));
        assert!(streams.cancel("detached-play", 1));
        assert!(streams.cancel("main", 1));
    }

    #[test]
    fn a_stream_to_nowhere_says_so() {
        let address = {
            let listener = TcpListener::bind("127.0.0.1:0").expect("a free port");
            format!("http://{}", listener.local_addr().expect("an address"))
        };
        assert_eq!(run(&address, Duration::from_secs(5)).1, Err("offline"));
        assert_eq!(run("ftp://x", Duration::from_secs(5)).1, Err("invalidUrl"));
    }

    #[test]
    fn tls_is_spoken_or_the_request_fails() {
        // A server that speaks plain HTTP behind an https address is not a connection.
        let plain = serve(http("200 OK", "", b"hello"), Duration::ZERO);
        let secure = plain.replacen("http://", "https://", 1);
        let outcome = get(&secure, "/");
        assert_eq!(outcome.err(), Some("tls"));
    }

    /// A server that keeps the text of the first request it gets, and answers `200 {}`.
    fn spy() -> (String, std::sync::mpsc::Receiver<String>) {
        let listener = TcpListener::bind("127.0.0.1:0").expect("a free port");
        let address = format!("http://{}", listener.local_addr().expect("an address"));
        let (sender, receiver) = std::sync::mpsc::channel();
        std::thread::spawn(move || {
            for mut stream in listener.incoming().flatten() {
                let mut request = [0_u8; 4096];
                let read = stream.read(&mut request).unwrap_or(0);
                let _ = sender.send(String::from_utf8_lossy(&request[..read]).into_owned());
                let _ = stream.write_all(
                    b"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{}",
                );
            }
        });
        (address, receiver)
    }

    fn header<'a>(request: &'a str, name: &str) -> Option<&'a str> {
        request.lines().find_map(|line| {
            let (found, value) = line.split_once(':')?;
            found.eq_ignore_ascii_case(name).then(|| value.trim())
        })
    }

    #[test]
    fn a_get_carries_the_key_it_is_given_and_nothing_else_does() {
        let (address, seen) = spy();
        let signed = tauri::async_runtime::block_on(fetch(
            &address,
            Duration::from_secs(5),
            Some("Bearer sk-test"),
        ));
        assert_eq!(signed.map(|reply| reply.status), Ok(200));
        let request = seen
            .recv_timeout(Duration::from_secs(5))
            .expect("a request");
        assert_eq!(header(&request, "authorization"), Some("Bearer sk-test"));

        let plain = tauri::async_runtime::block_on(fetch(&address, Duration::from_secs(5), None));
        assert_eq!(plain.map(|reply| reply.status), Ok(200));
        let request = seen
            .recv_timeout(Duration::from_secs(5))
            .expect("a request");
        assert_eq!(header(&request, "authorization"), None);
    }

    #[test]
    fn a_stream_carries_the_key_too() {
        let (address, seen) = spy();
        let outcome = tauri::async_runtime::block_on(stream(
            &address,
            "{}".into(),
            Duration::from_secs(5),
            Some("Bearer sk-test"),
            |_| true,
        ));
        assert_eq!(outcome, Ok(()));
        let request = seen
            .recv_timeout(Duration::from_secs(5))
            .expect("a request");
        assert!(request.starts_with("POST "));
        assert_eq!(header(&request, "authorization"), Some("Bearer sk-test"));
    }

    #[test]
    fn a_key_that_is_not_a_header_value_is_not_sent() {
        let outcome = tauri::async_runtime::block_on(fetch(
            "http://127.0.0.1:9",
            Duration::from_secs(1),
            Some("Bearer bad\nkey"),
        ));
        assert_eq!(outcome.map(|reply| reply.status), Err("failed"));
    }

    #[test]
    fn the_key_header_is_marked_sensitive_so_that_nothing_prints_it() {
        let request = authorize(
            Client::new().get("http://localhost"),
            Some("Bearer sk-secret"),
        )
        .expect("a request")
        .build()
        .expect("built");
        let value = request
            .headers()
            .get(reqwest::header::AUTHORIZATION)
            .expect("the header");
        assert!(value.is_sensitive());
        assert!(!format!("{request:?}").contains("sk-secret"));
    }

    #[test]
    fn a_key_is_looked_for_only_when_a_provider_is_named() {
        let keys = Keys::in_memory();
        keys.save("openai", "https://api.example.org/v1", "sk-1")
            .expect("saved");
        assert_eq!(key_for(&keys, None, "http://localhost:11434"), Ok(None));
        assert_eq!(
            key_for(&keys, Some("openai"), "https://api.example.org/v1/models"),
            Ok(Some("Bearer sk-1".to_owned()))
        );
        assert_eq!(
            key_for(&keys, Some("openai"), "https://elsewhere.example.org/v1"),
            Err("keyOrigin")
        );
        assert_eq!(
            key_for(&keys, Some("openai"), "nonsense"),
            Err("invalidUrl")
        );
    }
}
