//! API keys of the AI providers, kept in the system's credential store (ADR-056): Secret Service
//! (KWallet, GNOME Keyring) on Linux, Credential Manager on Windows. Never a file, never the
//! settings, never an export, never a log, and **never back to the page**: it types a key once,
//! and from then on only says which provider to call; the request is signed here.
//!
//! A key is bound to the address it was typed for (its origin): a request to another origin
//! does not carry it, so a page that has gone wrong cannot send a key to a server of its choice.
//! And a key does not travel in clear over the network: plain `http` is for this machine and
//! the private network only.

use std::collections::HashMap;
use std::net::IpAddr;
use std::sync::Mutex;

use reqwest::Url;
use serde::{Deserialize, Serialize};

/// The service name under which the system lists our keys.
const SERVICE: &str = "io.github.patboudrum.TomeTerminal";

/// The providers that have a key. (Ollama has none: it asks for nothing.)
const PROVIDERS: [&str; 2] = ["openai", "openrouter"];

/// More than any key; the limit keeps a mistake (a pasted file) out of the store.
const MAX_KEY: usize = 2048;

/// Where keys are kept. Errors are codes: `unavailable` (no store, locked, refused) or `failed`.
pub trait KeyStore: Send + Sync {
    fn get(&self, account: &str) -> Result<Option<String>, &'static str>;
    fn set(&self, account: &str, secret: &str) -> Result<(), &'static str>;
    fn delete(&self, account: &str) -> Result<(), &'static str>;
}

/// What is kept for one provider.
#[derive(Serialize, Deserialize)]
struct Saved {
    origin: String,
    key: String,
}

// Not `Debug`: a key must not end up in a log by accident.

/// What the page is told about a key, never the key.
#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum State {
    None,
    Saved,
    /// A key is kept, but for another address: it is not sent here.
    OtherAddress,
    Unavailable,
}

pub struct Keys(Box<dyn KeyStore>);

fn account(provider: &str) -> Result<String, &'static str> {
    PROVIDERS
        .contains(&provider)
        .then(|| format!("ai:{provider}"))
        .ok_or("failed")
}

/// `scheme://host:port`, which is what a key is bound to.
fn origin(url: &Url) -> String {
    url.origin().ascii_serialization()
}

/// This machine or a machine of the private network: the places where a key may travel in clear.
pub fn is_private(url: &Url) -> bool {
    let Some(host) = url.host_str() else {
        return false;
    };
    // IPv6 hosts come in brackets.
    match host.trim_matches(['[', ']']).parse::<IpAddr>() {
        Ok(ip) => is_private_ip(ip),
        Err(_) => {
            let name = host.to_ascii_lowercase();
            name == "localhost" || name.ends_with(".localhost")
        }
    }
}

fn is_private_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(ip) => ip.is_loopback() || ip.is_private() || ip.is_link_local(),
        IpAddr::V6(ip) => {
            // `::ffff:a.b.c.d` is the address of an IPv4 machine.
            if let Some(v4) = ip.to_ipv4_mapped() {
                return is_private_ip(IpAddr::V4(v4));
            }
            let first = ip.segments()[0];
            ip.is_loopback() || first & 0xfe00 == 0xfc00 || first & 0xffc0 == 0xfe80
        }
    }
}

/// A key is visible ASCII, as the services give them: nothing that could end a header line.
fn check_key(key: &str) -> Result<(), &'static str> {
    if key.is_empty()
        || key.len() > MAX_KEY
        || !key.bytes().all(|byte| (0x21..=0x7e).contains(&byte))
    {
        return Err("invalidKey");
    }
    Ok(())
}

impl Keys {
    pub fn new(store: Box<dyn KeyStore>) -> Self {
        Self(store)
    }

    /// The system's credential store.
    pub fn system() -> Self {
        Self::new(Box::new(System))
    }

    pub fn in_memory() -> Self {
        Self::new(Box::new(Memory::default()))
    }

    fn read(&self, account: &str) -> Result<Option<Saved>, &'static str> {
        match self.0.get(account)? {
            None => Ok(None),
            // A blob that is not ours is as good as no key: the player enters it again.
            Some(blob) => Ok(serde_json::from_str(&blob).ok()),
        }
    }

    pub fn status(&self, provider: &str, url: &str) -> Result<State, &'static str> {
        let url = crate::ai::check_url(url)?;
        Ok(match self.read(&account(provider)?) {
            Err(_) => State::Unavailable,
            Ok(None) => State::None,
            Ok(Some(saved)) if saved.origin == origin(&url) => State::Saved,
            Ok(Some(_)) => State::OtherAddress,
        })
    }

    /// Keeps `key` for `provider` at the address `url` (replacing the one it had).
    pub fn save(&self, provider: &str, url: &str, key: &str) -> Result<(), &'static str> {
        let account = account(provider)?;
        let url = crate::ai::check_url(url)?;
        if url.scheme() == "http" && !is_private(&url) {
            return Err("insecureKey");
        }
        check_key(key)?;
        let blob = serde_json::to_string(&Saved {
            origin: origin(&url),
            key: key.to_owned(),
        })
        .map_err(|_| "failed")?;
        self.0.set(&account, &blob)
    }

    /// Forgets the key; none is not an error.
    pub fn clear(&self, provider: &str) -> Result<(), &'static str> {
        self.0.delete(&account(provider)?)
    }

    /// The value of the `Authorization` header for a request, if `provider` has a key: `Ok(None)`
    /// when it does not (or when the store cannot be read: a server that asks for no key must
    /// work without a credential store), an error when the key must not go to this address.
    pub fn authorization(&self, provider: &str, url: &Url) -> Result<Option<String>, &'static str> {
        let Ok(Some(saved)) = self.read(&account(provider)?) else {
            return Ok(None);
        };
        if saved.origin != origin(url) {
            return Err("keyOrigin");
        }
        if url.scheme() == "http" && !is_private(url) {
            return Err("insecureKey");
        }
        Ok(Some(format!("Bearer {}", saved.key)))
    }
}

/// Keys in memory, for the tests and the smoke test (a build machine may have no credential store).
#[derive(Default)]
struct Memory(Mutex<HashMap<String, String>>);

impl KeyStore for Memory {
    fn get(&self, account: &str) -> Result<Option<String>, &'static str> {
        Ok(self.0.lock().map_err(|_| "failed")?.get(account).cloned())
    }

    fn set(&self, account: &str, secret: &str) -> Result<(), &'static str> {
        self.0
            .lock()
            .map_err(|_| "failed")?
            .insert(account.to_owned(), secret.to_owned());
        Ok(())
    }

    fn delete(&self, account: &str) -> Result<(), &'static str> {
        self.0.lock().map_err(|_| "failed")?.remove(account);
        Ok(())
    }
}

/// The credential store of the system. It is looked for on first use, once.
pub struct System;

fn open_store() -> Result<(), &'static str> {
    static STORE: std::sync::OnceLock<Result<(), &'static str>> = std::sync::OnceLock::new();
    *STORE.get_or_init(|| {
        #[cfg(target_os = "windows")]
        let made = windows_native_keyring_store::Store::new();
        #[cfg(all(unix, not(target_os = "macos")))]
        let made = zbus_secret_service_keyring_store::Store::new();
        #[cfg(any(target_os = "windows", all(unix, not(target_os = "macos"))))]
        return made
            .map(|store| keyring_core::set_default_store(store))
            .map_err(|_| "unavailable");
        #[cfg(not(any(target_os = "windows", all(unix, not(target_os = "macos")))))]
        Err("unavailable")
    })
}

fn entry(account: &str) -> Result<keyring_core::Entry, &'static str> {
    open_store()?;
    keyring_core::Entry::new(SERVICE, account).map_err(|_| "unavailable")
}

/// What a failure of the store means for the player: it is not there, or locked, or refuses.
fn code(error: &keyring_core::Error) -> &'static str {
    use keyring_core::Error;
    match error {
        Error::NoStorageAccess(_) | Error::PlatformFailure(_) | Error::NoDefaultStore => {
            "unavailable"
        }
        _ => "failed",
    }
}

impl KeyStore for System {
    fn get(&self, account: &str) -> Result<Option<String>, &'static str> {
        match entry(account)?.get_password() {
            Ok(secret) => Ok(Some(secret)),
            Err(keyring_core::Error::NoEntry) => Ok(None),
            Err(error) => Err(code(&error)),
        }
    }

    fn set(&self, account: &str, secret: &str) -> Result<(), &'static str> {
        entry(account)?.set_password(secret).map_err(|e| code(&e))
    }

    fn delete(&self, account: &str) -> Result<(), &'static str> {
        match entry(account)?.delete_credential() {
            Ok(()) | Err(keyring_core::Error::NoEntry) => Ok(()),
            Err(error) => Err(code(&error)),
        }
    }
}

/// Whether the system's store works, by writing, reading and deleting a throwaway entry.
pub fn probe_system() -> Result<(), &'static str> {
    let account = format!("probe-{}", std::process::id());
    let store = System;
    store.set(&account, "probe")?;
    let read = store.get(&account);
    store.delete(&account)?;
    match read? {
        Some(secret) if secret == "probe" => Ok(()),
        _ => Err("failed"),
    }
}

#[tauri::command]
pub fn ai_key_status(
    keys: tauri::State<'_, Keys>,
    provider: String,
    url: String,
) -> Result<State, String> {
    keys.status(&provider, &url).map_err(String::from)
}

#[tauri::command]
pub fn ai_key_save(
    keys: tauri::State<'_, Keys>,
    provider: String,
    url: String,
    key: String,
) -> Result<(), String> {
    keys.save(&provider, &url, &key).map_err(String::from)
}

#[tauri::command]
pub fn ai_key_clear(keys: tauri::State<'_, Keys>, provider: String) -> Result<(), String> {
    keys.clear(&provider).map_err(String::from)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn keys() -> Keys {
        Keys::in_memory()
    }

    fn url(text: &str) -> Url {
        Url::parse(text).expect("an address")
    }

    #[test]
    fn a_key_is_kept_for_a_provider_and_an_address() {
        let keys = keys();
        let base = "https://openrouter.ai/api/v1";
        assert_eq!(keys.status("openrouter", base), Ok(State::None));
        keys.save("openrouter", base, "sk-or-abc123").unwrap();
        assert_eq!(keys.status("openrouter", base), Ok(State::Saved));
        // The status is the same wherever under the same origin.
        assert_eq!(
            keys.status("openrouter", "https://openrouter.ai/other"),
            Ok(State::Saved)
        );
        // Another provider has its own.
        assert_eq!(keys.status("openai", base), Ok(State::None));
        keys.clear("openrouter").unwrap();
        assert_eq!(keys.status("openrouter", base), Ok(State::None));
        // Forgetting what is not there is not an error.
        assert_eq!(keys.clear("openrouter"), Ok(()));
    }

    #[test]
    fn a_new_key_replaces_the_old_one() {
        let keys = keys();
        let base = "http://localhost:1234/v1";
        keys.save("openai", base, "one").unwrap();
        keys.save("openai", base, "two").unwrap();
        assert_eq!(
            keys.authorization("openai", &url(base)),
            Ok(Some("Bearer two".to_owned()))
        );
    }

    #[test]
    fn a_request_carries_the_key_only_to_the_address_it_was_typed_for() {
        let keys = keys();
        keys.save("openai", "https://api.example.org/v1", "sk-1")
            .unwrap();
        assert_eq!(
            keys.authorization("openai", &url("https://api.example.org/v1/models")),
            Ok(Some("Bearer sk-1".to_owned()))
        );
        for elsewhere in [
            "https://evil.example.com/v1/models",
            "https://api.example.org:8443/v1/models",
            "http://api.example.org/v1/models",
            "https://api.example.org.evil.com/v1",
            "https://sub.api.example.org/v1",
        ] {
            assert_eq!(
                keys.authorization("openai", &url(elsewhere)),
                Err("keyOrigin"),
                "{elsewhere}"
            );
        }
        assert_eq!(
            keys.status("openai", "https://evil.example.com/v1"),
            Ok(State::OtherAddress)
        );
    }

    #[test]
    fn no_key_means_no_header_and_no_error() {
        let keys = keys();
        assert_eq!(
            keys.authorization("openai", &url("http://localhost:1234/v1")),
            Ok(None)
        );
        // Ollama has no key at all, and asking for it is a mistake of the caller.
        assert_eq!(
            keys.authorization("ollama", &url("http://localhost:11434")),
            Err("failed")
        );
        assert_eq!(
            keys.save("ollama", "http://localhost:11434", "x"),
            Err("failed")
        );
    }

    #[test]
    fn a_key_does_not_travel_in_clear_beyond_the_private_network() {
        let keys = keys();
        for public in [
            "http://example.org/v1",
            "http://8.8.8.8/v1",
            "http://lmstudio.local/v1",
        ] {
            assert_eq!(
                keys.save("openai", public, "sk"),
                Err("insecureKey"),
                "{public}"
            );
        }
        for private in [
            "http://localhost:1234/v1",
            "http://127.0.0.1:1234/v1",
            "http://192.168.1.20:1234/v1",
            "http://10.0.0.5/v1",
            "http://172.16.3.4/v1",
            "http://169.254.1.1/v1",
            "http://[::1]:1234/v1",
            "http://[fd12:3456::1]/v1",
            "http://[fe80::1]/v1",
            "http://[::ffff:192.168.1.1]/v1",
            "http://llm.localhost/v1",
        ] {
            assert_eq!(keys.save("openai", private, "sk"), Ok(()), "{private}");
        }
        for public in [
            "http://172.32.0.1/v1",
            "http://[2001:db8::1]/v1",
            "http://[::ffff:8.8.8.8]/v1",
        ] {
            assert_eq!(
                keys.save("openai", public, "sk"),
                Err("insecureKey"),
                "{public}"
            );
        }
    }

    #[test]
    fn a_key_that_was_saved_cannot_be_sent_in_clear_even_if_the_store_was_written_by_hand() {
        let store = Memory::default();
        let blob = serde_json::to_string(&Saved {
            origin: "http://example.org".into(),
            key: "sk".into(),
        })
        .unwrap();
        store.set("ai:openai", &blob).unwrap();
        let keys = Keys::new(Box::new(store));
        assert_eq!(
            keys.authorization("openai", &url("http://example.org/v1")),
            Err("insecureKey")
        );
    }

    #[test]
    fn only_a_key_that_can_be_a_header_is_kept() {
        let keys = keys();
        let base = "http://localhost:1234/v1";
        for bad in [
            "",
            "has space",
            "line\nbreak",
            "tab\t",
            "é",
            "\u{7f}",
            &"k".repeat(MAX_KEY + 1),
        ] {
            assert_eq!(keys.save("openai", base, bad), Err("invalidKey"), "{bad:?}");
        }
        assert_eq!(keys.save("openai", base, &"k".repeat(MAX_KEY)), Ok(()));
        // A bad address is refused before anything is kept.
        assert_eq!(keys.save("openai", "ftp://x", "sk"), Err("invalidUrl"));
        assert_eq!(keys.status("openai", "nonsense"), Err("invalidUrl"));
    }

    #[test]
    fn what_is_in_the_store_and_is_not_ours_counts_as_no_key() {
        let store = Memory::default();
        store.set("ai:openai", "not json").unwrap();
        let keys = Keys::new(Box::new(store));
        assert_eq!(
            keys.status("openai", "http://localhost/v1"),
            Ok(State::None)
        );
        assert_eq!(
            keys.authorization("openai", &url("http://localhost/v1")),
            Ok(None)
        );
    }

    struct Broken;

    impl KeyStore for Broken {
        fn get(&self, _: &str) -> Result<Option<String>, &'static str> {
            Err("unavailable")
        }
        fn set(&self, _: &str, _: &str) -> Result<(), &'static str> {
            Err("unavailable")
        }
        fn delete(&self, _: &str) -> Result<(), &'static str> {
            Err("unavailable")
        }
    }

    #[test]
    fn without_a_store_the_player_is_told_and_keyless_servers_still_work() {
        let keys = Keys::new(Box::new(Broken));
        let base = "http://localhost:1234/v1";
        assert_eq!(keys.status("openai", base), Ok(State::Unavailable));
        assert_eq!(keys.save("openai", base, "sk"), Err("unavailable"));
        assert_eq!(keys.clear("openai"), Err("unavailable"));
        // No credential store is no reason to refuse a server that asks for no key.
        assert_eq!(keys.authorization("openai", &url(base)), Ok(None));
    }

    #[test]
    fn a_key_never_shows_in_what_the_page_is_told() {
        let keys = keys();
        keys.save("openai", "http://localhost:1234/v1", "sk-SECRET")
            .unwrap();
        let said =
            serde_json::to_string(&keys.status("openai", "http://localhost:1234/v1").unwrap())
                .unwrap();
        assert_eq!(said, "\"saved\"");
    }
}
