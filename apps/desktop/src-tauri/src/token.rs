//! Desktop tokeni faqat OS kalit saqlagichida turadi (localStorage yoki fayl emas).

use keyring::{Entry, Error};

const SERVICE: &str = "uz.hujjatyordamchi.desktop";
const ACCOUNT: &str = "token";

/// Keyring chaqiruvlari bloklovchi, shuning uchun asosiy oqimdan tashqarida bajariladi.
async fn with_entry<T: Send + 'static>(
    action: impl FnOnce(Entry) -> keyring::Result<T> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(move || Entry::new(SERVICE, ACCOUNT).and_then(action))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn load_token() -> Result<Option<String>, String> {
    with_entry(|entry| match entry.get_password() {
        Ok(token) => Ok(Some(token)),
        Err(Error::NoEntry) => Ok(None),
        Err(e) => Err(e),
    })
    .await
}

#[tauri::command]
pub async fn save_token(token: String) -> Result<(), String> {
    with_entry(move |entry| entry.set_password(&token)).await
}

#[tauri::command]
pub async fn clear_token() -> Result<(), String> {
    with_entry(|entry| match entry.delete_credential() {
        Ok(()) | Err(Error::NoEntry) => Ok(()),
        Err(e) => Err(e),
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Haqiqiy kalit saqlagichini talab qiladi: `cargo test -- --ignored`.
    #[test]
    #[ignore]
    fn keyring_roundtrip() {
        let entry = Entry::new(SERVICE, "test").unwrap();
        entry.set_password("sinov").unwrap();
        assert_eq!(entry.get_password().unwrap(), "sinov");
        entry.delete_credential().unwrap();
        assert!(matches!(entry.get_password(), Err(Error::NoEntry)));
    }
}
