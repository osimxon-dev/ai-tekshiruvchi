mod token;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_http::init())
        .invoke_handler(tauri::generate_handler![token::load_token, token::save_token, token::clear_token])
        .run(tauri::generate_context!())
        .expect("Ilova ishga tushmadi");
}
