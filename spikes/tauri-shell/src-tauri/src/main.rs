// Throwaway spike backend: fixtures I/O, keychain, Ollama, OpenRouter, screenshot, RSS.
use serde_json::{json, Value};
use std::{path::PathBuf, process::Command, time::Instant};
use tauri::ipc::{InvokeBody, Request, Response};

fn dir(var: &str, default: &str) -> PathBuf {
    PathBuf::from(std::env::var(var).unwrap_or_else(|_| default.into()))
}
const FIX: &str = "/data/Devel/PROJETS_VIBE/TomeTerminal/spikes/fixtures";
const OUT: &str = "/data/Devel/PROJETS_VIBE/TomeTerminal/spikes/tauri-shell/out";

#[tauri::command]
fn read_fixture(name: String) -> Result<Response, String> {
    if !matches!(name.as_str(), "dnd5e-2014" | "cpr" | "dnd2024") {
        return Err("unknown fixture".into());
    }
    std::fs::read(dir("SPIKE_FIXTURES", FIX).join(format!("{name}.pdf")))
        .map(Response::new)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn save_out(req: Request<'_>) -> Result<String, String> {
    let name = req.headers().get("x-name").and_then(|v| v.to_str().ok()).ok_or("no name")?.to_string();
    if name.contains('/') || name.contains("..") { return Err("bad name".into()); }
    let InvokeBody::Raw(bytes) = req.body() else { return Err("expected raw body".into()) };
    let d = dir("SPIKE_OUT", OUT);
    std::fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    let path = d.join(name);
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
fn write_report(content: String) -> Result<(), String> {
    let d = dir("SPIKE_OUT", OUT);
    std::fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    std::fs::write(d.join("report.json"), content).map_err(|e| e.to_string())
}

#[tauri::command]
fn env_info() -> Value {
    let g = |k: &str| std::env::var(k).unwrap_or_default();
    json!({
        "XDG_SESSION_TYPE": g("XDG_SESSION_TYPE"), "XDG_CURRENT_DESKTOP": g("XDG_CURRENT_DESKTOP"),
        "WAYLAND_DISPLAY": g("WAYLAND_DISPLAY"), "GDK_BACKEND": g("GDK_BACKEND"),
        "webkit2gtk": Command::new("pkg-config").args(["--modversion", "webkit2gtk-4.1"]).output()
            .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string()).unwrap_or_default(),
    })
}

fn descendants_rss_mb() -> Value {
    let me = std::process::id();
    let out = Command::new("ps").args(["-eo", "pid=,ppid=,rss=,comm="]).output().map(|o| String::from_utf8_lossy(&o.stdout).to_string()).unwrap_or_default();
    let rows: Vec<(u32, u32, u64, String)> = out.lines().filter_map(|l| {
        let mut it = l.split_whitespace();
        Some((it.next()?.parse().ok()?, it.next()?.parse().ok()?, it.next()?.parse().ok()?, it.next()?.to_string()))
    }).collect();
    let mut set = vec![me];
    loop {
        let n = set.len();
        for r in &rows { if set.contains(&r.1) && !set.contains(&r.0) { set.push(r.0); } }
        if set.len() == n { break; }
    }
    let mut total = 0u64; let mut parts = vec![];
    for r in rows.iter().filter(|r| set.contains(&r.0)) { total += r.2; parts.push(format!("{}:{}MB", r.3, r.2 / 1024)); }
    json!({ "total_mb": total / 1024, "processes": parts })
}

#[tauri::command]
fn snapshot(name: String) -> Value {
    let d = dir("SPIKE_OUT", OUT);
    let _ = std::fs::create_dir_all(&d);
    let path = d.join(format!("{name}.png"));
    let t = Instant::now();
    let r = Command::new("spectacle").args(["-b", "-n", "-f", "-o"]).arg(&path).output();
    json!({ "screenshot": path.to_string_lossy(), "ok": r.map(|o| o.status.success()).unwrap_or(false),
            "ms": t.elapsed().as_millis() as u64, "rss": descendants_rss_mb() })
}

#[tauri::command]
fn keyring_roundtrip() -> Value {
    let secret = "sk-test-NOT-A-REAL-KEY-0123456789";
    let t = Instant::now();
    let run = || -> Result<Value, String> {
        let e = keyring::Entry::new("tome-terminal-spike", "probe").map_err(|e| format!("new: {e}"))?;
        e.set_password(secret).map_err(|e| format!("set: {e}"))?;
        let got = e.get_password().map_err(|e| format!("get: {e}"))?;
        let same = got == secret;
        e.delete_credential().map_err(|e| format!("delete: {e}"))?;
        let gone = matches!(e.get_password(), Err(keyring::Error::NoEntry));
        Ok(json!({ "roundtrip_equal": same, "deleted": gone }))
    };
    match run() {
        Ok(v) => json!({ "ok": true, "detail": v, "ms": t.elapsed().as_millis() as u64 }),
        Err(e) => json!({ "ok": false, "error": e }),
    }
}

#[tauri::command]
async fn ollama_probe() -> Value {
    let c = reqwest::Client::builder().timeout(std::time::Duration::from_secs(120)).user_agent("tome-terminal-spike").build().unwrap();
    let t = Instant::now();
    let tags: Value = match c.get("http://localhost:11434/api/tags").send().await {
        Ok(r) => r.json().await.unwrap_or(json!({})),
        Err(e) => return json!({ "ok": false, "error": format!("unreachable: {e}") }),
    };
    let detect_ms = t.elapsed().as_millis() as u64;
    let mut models: Vec<(String, u64)> = tags["models"].as_array().map(|a| a.iter().filter_map(|m| Some((m["name"].as_str()?.to_string(), m["size"].as_u64()?))).collect()).unwrap_or_default();
    models.sort_by_key(|m| m.1);
    let names: Vec<_> = models.iter().map(|m| m.0.clone()).collect();
    let Some((model, _)) = models.first().cloned() else { return json!({ "ok": true, "models": names, "chat": "no model installed" }) };
    // Streaming chat with the SMALLEST model, tiny prompt, cancelled after a few chunks.
    let t2 = Instant::now();
    let mut resp = match c.post("http://localhost:11434/api/chat").json(&json!({
        "model": model, "stream": true, "options": { "num_predict": 24 },
        "messages": [{ "role": "user", "content": "Say hello in five words." }] })).send().await {
        Ok(r) => r, Err(e) => return json!({ "ok": false, "models": names, "error": format!("chat: {e}") }),
    };
    let status = resp.status().as_u16();
    let (mut chunks, mut first_ms, mut text) = (0, 0u64, String::new());
    while let Ok(Some(chunk)) = resp.chunk().await {
        if chunks == 0 { first_ms = t2.elapsed().as_millis() as u64; }
        chunks += 1;
        for line in String::from_utf8_lossy(&chunk).lines() {
            if let Ok(v) = serde_json::from_str::<Value>(line) { if let Some(s) = v["message"]["content"].as_str() { text.push_str(s); } }
        }
        if chunks >= 6 { break; } // user pressed "Cancel": drop the stream
    }
    drop(resp);
    json!({ "ok": true, "detect_ms": detect_ms, "models": names, "model_used": model, "http": status,
            "chunks_before_cancel": chunks, "first_chunk_ms": first_ms, "partial_text": text })
}

#[tauri::command]
async fn openrouter_probe() -> Value {
    // Public endpoint, no key, no user data: checks reachability + the 401 error path.
    let c = reqwest::Client::builder().timeout(std::time::Duration::from_secs(20)).user_agent("tome-terminal-spike").build().unwrap();
    let t = Instant::now();
    let list = match c.get("https://openrouter.ai/api/v1/models").send().await {
        Ok(r) => { let s = r.status().as_u16(); let v: Value = r.json().await.unwrap_or(json!({})); json!({ "http": s, "models": v["data"].as_array().map(|a| a.len()).unwrap_or(0) }) }
        Err(e) => json!({ "error": e.to_string() }),
    };
    let ms = t.elapsed().as_millis() as u64;
    let nokey = match c.post("https://openrouter.ai/api/v1/chat/completions").json(&json!({ "model": "x", "messages": [] })).send().await {
        Ok(r) => json!({ "http": r.status().as_u16() }), Err(e) => json!({ "error": e.to_string() }),
    };
    json!({ "list_models": list, "list_ms": ms, "chat_without_key": nokey })
}

/// SPIKE_KEEP: "" (auto run, then exit) | "1" (auto run, then stay open and interactive) | "selftest" (interactive code path only, scripted).
#[tauri::command]
fn keep_mode() -> String { std::env::var("SPIKE_KEEP").unwrap_or_default() }

#[tauri::command]
fn dialog_mode() -> bool { std::env::var("SPIKE_DIALOG").is_ok() }

#[tauri::command]
fn exit_app(app: tauri::AppHandle) { app.exit(0) }

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![read_fixture, save_out, write_report, env_info, snapshot, keyring_roundtrip, ollama_probe, openrouter_probe, dialog_mode, keep_mode, exit_app])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
