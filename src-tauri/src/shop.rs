//! Nom du garage intégré au logiciel.
//!
//! ⚠️  À MODIFIER AVANT DE COMPILER POUR LE CLIENT ⚠️
//!
//! Ce nom est compilé dans le programme : il n'existe aucun écran pour le
//! changer. Il est imprimé sur chaque facture et chaque garantie, et affiché
//! dans le titre de la fenêtre. Une copie revendue affichera donc toujours le
//! garage d'origine.
//!
//! (English) The shop name is a compile-time constant on purpose: it is the
//! app's anti-resale measure. Change it here, rebuild, and ship the installer.

/// Nom du garage, exactement tel qu'il doit apparaître sur les documents.
pub const SHOP_NAME: &str = "NOM DU GARAGE";

/// Nom de dossier sans caractères interdits par Windows, dérivé du nom du garage.
/// Sert pour `Documents\<nom>\Factures`.
pub fn folder_name() -> String {
    let cleaned: String = SHOP_NAME
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            c if c.is_control() => '_',
            c => c,
        })
        .collect();
    let trimmed = cleaned.trim().trim_end_matches('.').to_string();
    if trimmed.is_empty() {
        "Garage".to_string()
    } else {
        trimmed
    }
}
