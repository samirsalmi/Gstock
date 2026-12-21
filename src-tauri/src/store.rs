//! Fichier de données chiffré (`garage.dat`).
//!
//! (English summary for readers new to Rust)
//! All the shop's data is one JSON text that the interface sends here. This
//! module encrypts it and writes it to a single file, and reads it back.
//!
//! How the encryption works:
//! 1. A random 32-byte *data key* encrypts the JSON with XChaCha20-Poly1305.
//!    Poly1305 also detects any change to the file (tampering or damage).
//! 2. The data key is itself encrypted ("wrapped") with a *key-encryption key*
//!    derived from the admin username + password using Argon2id, which is slow
//!    on purpose so password guessing is expensive.
//! 3. When login is off, the key-encryption key comes from a secret built into
//!    the program. That stops casual snooping, not a determined expert.
//! 4. Changing the password only re-wraps the data key.
//!
//! File layout (all integers little-endian):
//! ```text
//! "GARAGE01"            8 bytes   magic / format version
//! salt                 16 bytes   Argon2 salt
//! m_cost, t_cost, p    3 x u32    Argon2 parameters
//! auth_enabled          1 byte    0 = login off, 1 = login on
//! username_len          u16       then the username in UTF-8
//! wrap_nonce           24 bytes   nonce used to wrap the data key
//! wrapped_key          48 bytes   data key (32) + authentication tag (16)
//! data_nonce           24 bytes   nonce used for the data
//! ciphertext           rest       JSON + authentication tag
//! ```

use argon2::{Algorithm, Argon2, Params, Version};
use chacha20poly1305::aead::{Aead, KeyInit, Payload};
use chacha20poly1305::{XChaCha20Poly1305, XNonce};
use rand::rngs::OsRng;
use rand::RngCore;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

const MAGIC: &[u8; 8] = b"GARAGE01";

/// Secret used to wrap the data key when login is off.
/// It only prevents someone from reading the file with a text editor.
const BUILT_IN_SECRET: &str = "garage-app/cle-interne/v1/7d1f0c9a5e3b4a26";

/// Argon2id settings recommended by OWASP (19 MiB memory, 2 passes).
const ARGON_M_COST: u32 = 19 * 1024;
const ARGON_T_COST: u32 = 2;
const ARGON_P_COST: u32 = 1;

/// Everything stored before the encrypted data.
#[derive(Clone, Debug)]
pub struct Header {
    pub salt: [u8; 16],
    pub m_cost: u32,
    pub t_cost: u32,
    pub p_cost: u32,
    pub auth_enabled: bool,
    pub username: String,
    pub wrap_nonce: [u8; 24],
    pub wrapped_key: Vec<u8>,
}

/// An unlocked vault: the header plus the data key kept in memory.
#[derive(Clone)]
pub struct Vault {
    pub header: Header,
    data_key: [u8; 32],
}

fn random<const N: usize>() -> [u8; N] {
    let mut out = [0u8; N];
    OsRng.fill_bytes(&mut out);
    out
}

/// Username comparison ignores case and surrounding spaces.
fn normalize_username(username: &str) -> String {
    username.trim().to_lowercase()
}

/// Derives the key-encryption key from username + password (or the built-in secret).
fn derive_kek(header: &Header, username: &str, password: &str) -> Result<[u8; 32], String> {
    let params = Params::new(header.m_cost, header.t_cost, header.p_cost, Some(32))
        .map_err(|e| format!("Paramètres de chiffrement invalides : {e}"))?;
    let argon = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);
    let secret = format!("{}\u{0}{}", normalize_username(username), password);
    let mut kek = [0u8; 32];
    argon
        .hash_password_into(secret.as_bytes(), &header.salt, &mut kek)
        .map_err(|e| format!("Erreur de dérivation de clé : {e}"))?;
    Ok(kek)
}

/// Extra data bound to the wrapped key, so the header can't be swapped piecemeal.
fn wrap_aad(header: &Header) -> Vec<u8> {
    let mut aad = MAGIC.to_vec();
    aad.extend_from_slice(&header.salt);
    aad.push(header.auth_enabled as u8);
    aad.extend_from_slice(normalize_username(&header.username).as_bytes());
    aad
}

fn credentials<'a>(auth_enabled: bool, username: &'a str, password: &'a str) -> (&'a str, &'a str) {
    if auth_enabled {
        (username, password)
    } else {
        ("", BUILT_IN_SECRET)
    }
}

impl Vault {
    /// Creates a new vault with a fresh random data key. Login is off.
    pub fn create() -> Result<Vault, String> {
        let data_key = random::<32>();
        let mut vault = Vault {
            header: Header {
                salt: [0; 16],
                m_cost: ARGON_M_COST,
                t_cost: ARGON_T_COST,
                p_cost: ARGON_P_COST,
                auth_enabled: false,
                username: String::new(),
                wrap_nonce: [0; 24],
                wrapped_key: Vec::new(),
            },
            data_key,
        };
        vault.rewrap(false, "", "")?;
        Ok(vault)
    }

    /// Wraps the data key again under new credentials (new salt and nonce).
    pub fn rewrap(&mut self, auth_enabled: bool, username: &str, password: &str) -> Result<(), String> {
        let mut header = self.header.clone();
        header.salt = random::<16>();
        header.m_cost = ARGON_M_COST;
        header.t_cost = ARGON_T_COST;
        header.p_cost = ARGON_P_COST;
        header.auth_enabled = auth_enabled;
        header.username = if auth_enabled { username.trim().to_string() } else { String::new() };
        header.wrap_nonce = random::<24>();
        let (u, p) = credentials(auth_enabled, username, password);
        let kek = derive_kek(&header, u, p)?;
        let cipher = XChaCha20Poly1305::new((&kek).into());
        let aad = wrap_aad(&header);
        header.wrapped_key = cipher
            .encrypt(XNonce::from_slice(&header.wrap_nonce), Payload { msg: &self.data_key, aad: &aad })
            .map_err(|_| "Erreur de chiffrement de la clé".to_string())?;
        self.header = header;
        Ok(())
    }

    /// Unwraps the data key. Fails with a French message on wrong credentials.
    pub fn unlock(header: Header, username: &str, password: &str) -> Result<Vault, String> {
        let (u, p) = credentials(header.auth_enabled, username, password);
        let kek = derive_kek(&header, u, p)?;
        let cipher = XChaCha20Poly1305::new((&kek).into());
        let aad = wrap_aad(&header);
        let key = cipher
            .decrypt(XNonce::from_slice(&header.wrap_nonce), Payload { msg: &header.wrapped_key, aad: &aad })
            .map_err(|_| "Nom d'utilisateur ou mot de passe incorrect.".to_string())?;
        let mut data_key = [0u8; 32];
        if key.len() != 32 {
            return Err("Fichier de données endommagé.".into());
        }
        data_key.copy_from_slice(&key);
        Ok(Vault { header, data_key })
    }

    /// Checks a password against this vault without changing anything.
    pub fn check_password(&self, password: &str) -> bool {
        if !self.header.auth_enabled {
            return true;
        }
        Vault::unlock(self.header.clone(), &self.header.username, password).is_ok()
    }

    /// Encrypts the JSON and writes the whole file safely (temp file, then rename).
    pub fn save(&self, path: &Path, json: &str) -> Result<(), String> {
        let mut bytes = encode_header(&self.header);
        let nonce = random::<24>();
        let cipher = XChaCha20Poly1305::new((&self.data_key).into());
        let ct = cipher
            .encrypt(XNonce::from_slice(&nonce), Payload { msg: json.as_bytes(), aad: MAGIC })
            .map_err(|_| "Erreur de chiffrement des données".to_string())?;
        bytes.extend_from_slice(&nonce);
        bytes.extend_from_slice(&ct);
        write_atomic(path, &bytes)
    }

    /// Reads and decrypts the data part of the file.
    pub fn load(&self, path: &Path) -> Result<String, String> {
        let bytes = fs::read(path).map_err(|e| format!("Lecture impossible : {e}"))?;
        let (_, rest) = decode_header(&bytes)?;
        if rest.len() < 24 + 16 {
            return Err("Fichier de données endommagé.".into());
        }
        let (nonce, ct) = rest.split_at(24);
        let cipher = XChaCha20Poly1305::new((&self.data_key).into());
        let plain = cipher
            .decrypt(XNonce::from_slice(nonce), Payload { msg: ct, aad: MAGIC })
            .map_err(|_| "Fichier de données endommagé ou modifié.".to_string())?;
        String::from_utf8(plain).map_err(|_| "Fichier de données endommagé.".to_string())
    }
}

fn encode_header(h: &Header) -> Vec<u8> {
    let mut out = MAGIC.to_vec();
    out.extend_from_slice(&h.salt);
    out.extend_from_slice(&h.m_cost.to_le_bytes());
    out.extend_from_slice(&h.t_cost.to_le_bytes());
    out.extend_from_slice(&h.p_cost.to_le_bytes());
    out.push(h.auth_enabled as u8);
    let name = h.username.as_bytes();
    out.extend_from_slice(&(name.len() as u16).to_le_bytes());
    out.extend_from_slice(name);
    out.extend_from_slice(&h.wrap_nonce);
    out.extend_from_slice(&h.wrapped_key);
    out
}

/// Small cursor helper to read the header field by field.
struct Reader<'a> {
    buf: &'a [u8],
    pos: usize,
}

impl<'a> Reader<'a> {
    fn take(&mut self, n: usize) -> Result<&'a [u8], String> {
        if self.pos + n > self.buf.len() {
            return Err("Fichier de données endommagé.".into());
        }
        let s = &self.buf[self.pos..self.pos + n];
        self.pos += n;
        Ok(s)
    }
    fn u32(&mut self) -> Result<u32, String> {
        Ok(u32::from_le_bytes(self.take(4)?.try_into().unwrap()))
    }
}

/// Returns the header and the remaining bytes (nonce + ciphertext).
pub fn decode_header(bytes: &[u8]) -> Result<(Header, &[u8]), String> {
    let mut r = Reader { buf: bytes, pos: 0 };
    if r.take(8)? != MAGIC {
        return Err("Ce fichier n'est pas un fichier de données du garage.".into());
    }
    let salt: [u8; 16] = r.take(16)?.try_into().unwrap();
    let m_cost = r.u32()?;
    let t_cost = r.u32()?;
    let p_cost = r.u32()?;
    let auth_enabled = r.take(1)?[0] == 1;
    let name_len = u16::from_le_bytes(r.take(2)?.try_into().unwrap()) as usize;
    let username = String::from_utf8(r.take(name_len)?.to_vec()).map_err(|_| "Fichier endommagé.".to_string())?;
    let wrap_nonce: [u8; 24] = r.take(24)?.try_into().unwrap();
    let wrapped_key = r.take(48)?.to_vec();
    let header = Header { salt, m_cost, t_cost, p_cost, auth_enabled, username, wrap_nonce, wrapped_key };
    Ok((header, &bytes[r.pos..]))
}

/// Reads only the header (used at start-up to know if login is on).
pub fn read_header(path: &Path) -> Result<Header, String> {
    let bytes = fs::read(path).map_err(|e| format!("Lecture impossible : {e}"))?;
    decode_header(&bytes).map(|(h, _)| h)
}

/// Writes to `file.tmp`, flushes to disk, then renames over the real file,
/// so a power cut never leaves a half-written data file.
fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), String> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| format!("Création du dossier impossible : {e}"))?;
    }
    let tmp: PathBuf = path.with_extension("tmp");
    {
        let mut f = fs::File::create(&tmp).map_err(|e| format!("Écriture impossible : {e}"))?;
        f.write_all(bytes).map_err(|e| format!("Écriture impossible : {e}"))?;
        f.sync_all().map_err(|e| format!("Écriture impossible : {e}"))?;
    }
    fs::rename(&tmp, path).map_err(|e| format!("Enregistrement impossible : {e}"))
}

/// Copies the data file into `backup_dir` with a timestamp and keeps the newest `keep` copies.
pub fn backup(data_file: &Path, backup_dir: &Path, keep: usize) -> Result<PathBuf, String> {
    fs::create_dir_all(backup_dir).map_err(|e| format!("Création du dossier impossible : {e}"))?;
    let stamp = chrono::Local::now().format("%Y-%m-%d_%H-%M-%S");
    let target = backup_dir.join(format!("garage_{stamp}.dat"));
    fs::copy(data_file, &target).map_err(|e| format!("Sauvegarde impossible : {e}"))?;

    let mut files: Vec<PathBuf> = fs::read_dir(backup_dir)
        .map_err(|e| e.to_string())?
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| {
            p.file_name()
                .and_then(|n| n.to_str())
                .map(|n| n.starts_with("garage_") && n.ends_with(".dat"))
                .unwrap_or(false)
        })
        .collect();
    files.sort(); // timestamps sort in date order
    while files.len() > keep {
        let old = files.remove(0);
        let _ = fs::remove_file(old);
    }
    Ok(target)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trip_without_login() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("garage.dat");
        let v = Vault::create().unwrap();
        v.save(&path, r#"{"clients":[]}"#).unwrap();

        let raw = fs::read(&path).unwrap();
        assert!(!String::from_utf8_lossy(&raw).contains("clients"), "data must not be readable");

        let h = read_header(&path).unwrap();
        assert!(!h.auth_enabled);
        let v2 = Vault::unlock(h, "", "").unwrap();
        assert_eq!(v2.load(&path).unwrap(), r#"{"clients":[]}"#);
    }

    #[test]
    fn login_and_wrong_password() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("garage.dat");
        let mut v = Vault::create().unwrap();
        v.rewrap(true, "Admin", "secret123").unwrap();
        v.save(&path, "{}").unwrap();

        let h = read_header(&path).unwrap();
        assert!(h.auth_enabled);
        assert!(Vault::unlock(h.clone(), "admin", "wrong").is_err());
        assert!(Vault::unlock(h.clone(), "other", "secret123").is_err());
        let v2 = Vault::unlock(h, " ADMIN ", "secret123").unwrap();
        assert_eq!(v2.load(&path).unwrap(), "{}");
        assert!(v2.check_password("secret123"));
        assert!(!v2.check_password("nope"));
    }

    #[test]
    fn turning_login_off_keeps_data() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("garage.dat");
        let mut v = Vault::create().unwrap();
        v.rewrap(true, "admin", "pw").unwrap();
        v.save(&path, "[1,2,3]").unwrap();
        v.rewrap(false, "", "").unwrap();
        v.save(&path, "[1,2,3]").unwrap();
        let v2 = Vault::unlock(read_header(&path).unwrap(), "", "").unwrap();
        assert_eq!(v2.load(&path).unwrap(), "[1,2,3]");
    }

    #[test]
    fn tampering_is_detected() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("garage.dat");
        let v = Vault::create().unwrap();
        v.save(&path, "hello world").unwrap();
        let mut raw = fs::read(&path).unwrap();
        let last = raw.len() - 5;
        raw[last] ^= 0xFF;
        fs::write(&path, raw).unwrap();
        assert!(v.load(&path).is_err());
    }

    #[test]
    fn backups_are_rotated() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("garage.dat");
        fs::write(&path, b"x").unwrap();
        let bdir = dir.path().join("sauvegardes");
        fs::create_dir_all(&bdir).unwrap();
        for i in 1..=4 {
            fs::write(bdir.join(format!("garage_2020-01-0{i}_00-00-00.dat")), b"o").unwrap();
        }
        backup(&path, &bdir, 3).unwrap();
        let count = fs::read_dir(&bdir).unwrap().count();
        assert_eq!(count, 3);
    }
}
