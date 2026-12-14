use std::{env, fs, path::Path};

/// VITE_API_URL: muhit o'zgaruvchisi yoki apps/desktop/.env (frontend bilan bir manba).
fn api_url() -> Option<String> {
    if let Ok(url) = env::var("VITE_API_URL") {
        return Some(url);
    }
    let dotenv = fs::read_to_string("../.env").ok()?;
    dotenv
        .lines()
        .find_map(|line| line.trim().strip_prefix("VITE_API_URL="))
        .map(|v| v.trim().trim_matches(['"', '\'']).to_string())
}

/// HTTP plaginiga faqat shu bitta backend manziliga ruxsat beradigan capability yozadi.
fn main() {
    println!("cargo:rerun-if-changed=../.env");
    println!("cargo:rerun-if-env-changed=VITE_API_URL");

    let url = api_url().expect("VITE_API_URL kiritilmagan: apps/desktop/.env yarating (.env.example ga qarang)");
    let url = url.trim_end_matches('/');
    let valid = (url.starts_with("https://") || url.starts_with("http://localhost"))
        && !url.contains(['"', '\\', '*', ' ']);
    assert!(valid, "VITE_API_URL https:// (yoki http://localhost) manzil bo'lishi kerak");

    let capability = format!(
        r#"{{
  "identifier": "backend-http",
  "windows": ["main"],
  "permissions": [{{ "identifier": "http:default", "allow": [{{ "url": "{url}/api/*" }}, {{ "url": "{url}/api/*/*" }}] }}]
}}
"#
    );
    let dir = Path::new("capabilities/generated");
    fs::create_dir_all(dir).expect("capabilities/generated yaratilmadi");
    let file = dir.join("backend-http.json");
    // O'zgarmagan bo'lsa yozilmaydi, aks holda `tauri dev` kuzatuvchisi cheksiz qayta quradi
    if fs::read_to_string(&file).ok().as_deref() != Some(capability.as_str()) {
        fs::write(&file, capability).expect("capability yozilmadi");
    }

    tauri_build::build()
}
