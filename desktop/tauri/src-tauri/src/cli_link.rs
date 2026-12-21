use crate::{log, menu_bar};
use std::path::{Path, PathBuf};
use tauri::AppHandle;

#[derive(Debug, PartialEq)]
pub enum LinkOutcome {
    Linked { dest: PathBuf, target: PathBuf, on_path: bool },
    AlreadyLinked { dest: PathBuf, on_path: bool },
    MissingBundledCli,
    Failed(String),
}

pub fn default_link_path() -> Option<PathBuf> {
    std::env::var_os("HOME").map(|home| PathBuf::from(home).join(".local/bin/keyloom"))
}

pub fn bundled_cli_path() -> Option<PathBuf> {
    let exe = std::env::current_exe().ok()?;
    let candidate = exe.parent()?.join("keyloom");
    if candidate.is_file() && candidate != exe {
        return Some(candidate);
    }
    None
}

pub fn dir_on_path(dir: &Path, path_env: &str) -> bool {
    let want = dir.to_string_lossy();
    let trimmed = want.trim_end_matches('/');
    path_env.split(':').any(|entry| entry.trim_end_matches('/') == trimmed)
}

pub fn is_linked_to(dest: &Path, target: &Path) -> bool {
    match std::fs::read_link(dest) {
        Ok(existing) => existing == target,
        Err(_) => false,
    }
}

pub fn install_symlink(dest: &Path, target: &Path, path_env: &str) -> LinkOutcome {
    if !target.is_file() {
        return LinkOutcome::MissingBundledCli;
    }
    let Some(parent) = dest.parent() else {
        return LinkOutcome::Failed("invalid destination path".into());
    };
    let on_path = dir_on_path(parent, path_env);
    if is_linked_to(dest, target) {
        return LinkOutcome::AlreadyLinked { dest: dest.to_path_buf(), on_path };
    }
    if let Err(err) = std::fs::create_dir_all(parent) {
        return LinkOutcome::Failed(format!("could not create {}: {err}", parent.display()));
    }
    let staging = parent.join(format!(".keyloom.link.{}", std::process::id()));
    let _ = std::fs::remove_file(&staging);
    #[cfg(unix)]
    if let Err(err) = std::os::unix::fs::symlink(target, &staging) {
        return LinkOutcome::Failed(format!("could not create symlink: {err}"));
    }
    if let Err(err) = std::fs::rename(&staging, dest) {
        let _ = std::fs::remove_file(&staging);
        return LinkOutcome::Failed(format!("could not replace {}: {err}", dest.display()));
    }
    LinkOutcome::Linked { dest: dest.to_path_buf(), target: target.to_path_buf(), on_path }
}

pub fn label_for_current() -> &'static str {
    if let (Some(dest), Some(target)) = (default_link_path(), bundled_cli_path()) {
        if is_linked_to(&dest, &target) {
            return "Command-line tool installed";
        }
    }
    "Install command-line tool"
}

pub fn install_from_menu(app: &AppHandle) -> bool {
    let Some(dest) = default_link_path() else {
        menu_bar::notify(app, "Could not install command-line tool", "HOME is not set.");
        return false;
    };
    let Some(target) = bundled_cli_path() else {
        menu_bar::notify(app, "Could not install command-line tool", "Bundled keyloom binary was not found in this app.");
        return false;
    };
    let path_env = crate::login_path::resolve()
        .path
        .or_else(|| std::env::var("PATH").ok())
        .unwrap_or_default();
    match install_symlink(&dest, &target, &path_env) {
        LinkOutcome::Linked { dest, on_path, .. } => {
            log::say(app, &format!("linked CLI at {}", dest.display()));
            let body = if on_path {
                format!("Run `keyloom` from your terminal ({}).", dest.display())
            } else {
                format!("Linked at {}. Add {} to your PATH to run `keyloom` in a terminal.", dest.display(), dest.parent().map(|p| p.display().to_string()).unwrap_or_default())
            };
            menu_bar::notify(app, "Command-line tool installed", &body);
            true
        }
        LinkOutcome::AlreadyLinked { dest, on_path } => {
            let body = if on_path {
                format!("Already linked at {}.", dest.display())
            } else {
                format!("Already linked at {}. Add its folder to your PATH to run `keyloom`.", dest.display())
            };
            menu_bar::notify(app, "Command-line tool is ready", &body);
            true
        }
        LinkOutcome::MissingBundledCli => {
            menu_bar::notify(app, "Could not install command-line tool", "Bundled keyloom binary was not found.");
            false
        }
        LinkOutcome::Failed(reason) => {
            log::say(app, &format!("CLI link failed: {reason}"));
            menu_bar::notify(app, "Could not install command-line tool", &reason);
            false
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dir_on_path_matches_with_or_without_trailing_slash() {
        let dir = Path::new("/Users/bk/.local/bin");
        assert!(dir_on_path(dir, "/opt/homebrew/bin:/Users/bk/.local/bin:/usr/bin"));
        assert!(dir_on_path(dir, "/Users/bk/.local/bin/:/usr/bin"));
        assert!(!dir_on_path(dir, "/opt/homebrew/bin:/usr/bin"));
    }

    #[test]
    fn install_symlink_creates_and_detects_existing_link() {
        let root = std::env::temp_dir().join(format!("keyloom-cli-link-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let app_bin = root.join("app/keyloom");
        std::fs::create_dir_all(app_bin.parent().unwrap()).unwrap();
        std::fs::write(&app_bin, b"#!/bin/sh\n").unwrap();
        let dest = root.join("bin/keyloom");

        let first = install_symlink(&dest, &app_bin, &root.join("bin").to_string_lossy());
        assert_eq!(first, LinkOutcome::Linked { dest: dest.clone(), target: app_bin.clone(), on_path: true });
        assert!(is_linked_to(&dest, &app_bin));

        let second = install_symlink(&dest, &app_bin, "/usr/bin");
        assert_eq!(second, LinkOutcome::AlreadyLinked { dest: dest.clone(), on_path: false });

        let _ = std::fs::remove_dir_all(&root);
    }
}
