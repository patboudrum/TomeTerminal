//! Network access of the AI providers (ADR-054). The page never opens a connection itself: the
//! CSP keeps `connect-src` closed, and the keys of phase 8.3 will be added here, on the native
//! side, so that they never reach the page.
//!
//! One bounded GET: only `http`, no credentials in the address, no redirect followed, a delay, a
//! size limit. What the answer means is the business of the TypeScript providers.

use std::time::Duration;

use reqwest::{redirect, Client, Url};
use serde::Serialize;

/// An answer of a provider is a list of models or a few words; far above that is not one.
pub const MAX_BODY: usize = 8 * 1024 * 1024;

/// Shorter than this is a mistake of the caller; longer, a request that hangs for good.
const MIN_TIMEOUT_MS: u64 = 200;
const MAX_TIMEOUT_MS: u64 = 60_000;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Reply {
    pub status: u16,
    pub body: String,
}

/// The address to call, or `invalidUrl`. `https` waits for the phase that brings a TLS stack
/// (8.2): until then it is refused rather than failing later with an obscure message.
pub fn check_url(raw: &str) -> Result<Url, &'static str> {
    let url = Url::parse(raw).map_err(|_| "invalidUrl")?;
    let plain = url.scheme() == "http"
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

/// `timeout` and `offline` (nothing accepted the connection) are told apart from the rest
/// because the player is told different things.
fn classify(error: &reqwest::Error) -> &'static str {
    if error.is_timeout() {
        "timeout"
    } else if error.is_connect() {
        "offline"
    } else {
        "failed"
    }
}

/// Errors are codes the page translates: `invalidUrl`, `offline`, `timeout`, `tooLarge`,
/// `badResponse` (not text) and `failed`. A status other than 2xx is **not** an error here.
pub async fn fetch(raw: &str, timeout: Duration) -> Result<Reply, &'static str> {
    let url = check_url(raw)?;
    let client = Client::builder()
        // A redirect would send the request to an address nobody checked.
        .redirect(redirect::Policy::none())
        // The system proxy would carry a local request to somewhere else.
        .no_proxy()
        .timeout(timeout)
        .user_agent("TomeTerminal")
        .build()
        .map_err(|_| "failed")?;
    let mut response = client.get(url).send().await.map_err(|e| classify(&e))?;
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

#[tauri::command]
pub async fn ai_get(url: String, timeout_ms: u64) -> Result<Reply, String> {
    fetch(&url, clamp_timeout(timeout_ms))
        .await
        .map_err(String::from)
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
        tauri::async_runtime::block_on(fetch(&format!("{address}{path}"), Duration::from_secs(5)))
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
            "https://localhost:11434",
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
        assert_eq!(clamp_timeout(u64::MAX), Duration::from_secs(60));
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
        let outcome = tauri::async_runtime::block_on(fetch(&address, Duration::from_millis(300)));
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
        let outcome =
            tauri::async_runtime::block_on(fetch("https://example.org", Duration::from_secs(1)));
        assert_eq!(outcome.err(), Some("invalidUrl"));
    }
}
