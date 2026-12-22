use crate::{log, menu_bar};
use std::path::{Path, PathBuf};
use tauri::AppHandle;

#[derive(Debug, PartialEq)]
pub enum LinkOutcome {
    Linked { dest: PathBuf, kept: Option<PathBuf> },
    AlreadyLinked { dest: PathBuf },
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

fn is_executable_file(path: &Path) -> bool {
    let Ok(meta) = std::fs::metadata(path) else {
        return false;
    };
    if !meta.is_file() {
        return false;
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        meta.permissions().mode() & 0o111 != 0
    }
    #[cfg(not(unix))]
    {
        true
    }
}

fn same_cli(a: &Path, b: &Path) -> bool {
    match (std::fs::canonicalize(a), std::fs::canonicalize(b)) {
        (Ok(left), Ok(right)) => left == right,
        _ => false,
    }
}

pub fn earlier_cli_on_path(dest: &Path, target: &Path, path_env: &str) -> Option<PathBuf> {
    let dir = dest.parent()?;
    let want = dir.to_string_lossy();
    let trimmed = want.trim_end_matches('/');
    for entry in path_env.split(':') {
        if entry.is_empty() {
            continue;
        }
        if entry.trim_end_matches('/') == trimmed {
            return None;
        }
        let candidate = Path::new(entry).join("keyloom");
        if is_executable_file(&candidate) {
            if same_cli(&candidate, dest) || same_cli(&candidate, target) {
                return None;
            }
            return Some(candidate);
        }
    }
    None
}

pub fn is_linked_to(dest: &Path, target: &Path) -> bool {
    match std::fs::read_link(dest) {
        Ok(existing) => existing == target,
        Err(_) => false,
    }
}

pub fn install_symlink(dest: &Path, target: &Path) -> LinkOutcome {
    if !target.is_file() {
        return LinkOutcome::MissingBundledCli;
    }
    let Some(parent) = dest.parent() else {
        return LinkOutcome::Failed("invalid destination path".into());
    };
    if is_linked_to(dest, target) {
        return LinkOutcome::AlreadyLinked { dest: dest.to_path_buf() };
    }
    if let Err(err) = std::fs::create_dir_all(parent) {
        return LinkOutcome::Failed(format!("could not create {}: {err}", parent.display()));
    }
    let kept = match std::fs::symlink_metadata(dest) {
        Ok(found) if found.is_symlink() => None,
        Ok(found) if found.is_file() => Some(parent.join("keyloom.old")),
        Ok(_) => return LinkOutcome::Failed(format!("{} is a folder, not a program.", dest.display())),
        Err(_) => None,
    };
    if let Some(old) = &kept {
        if std::fs::symlink_metadata(old).is_ok() {
            return LinkOutcome::Failed(format!("{} is another copy of keyloom, and {} already exists. Remove one of them first.", dest.display(), old.display()));
        }
    }
    let staging = parent.join(format!(".keyloom.link.{}", std::process::id()));
    let _ = std::fs::remove_file(&staging);
    #[cfg(unix)]
    if let Err(err) = std::os::unix::fs::symlink(target, &staging) {
        return LinkOutcome::Failed(format!("could not create symlink: {err}"));
    }
    if let Some(old) = &kept {
        if let Err(err) = std::fs::rename(dest, old) {
            let _ = std::fs::remove_file(&staging);
            return LinkOutcome::Failed(format!("could not keep {}: {err}", dest.display()));
        }
    }
    if let Err(err) = std::fs::rename(&staging, dest) {
        let _ = std::fs::remove_file(&staging);
        if let Some(old) = &kept {
            let _ = std::fs::rename(old, dest);
        }
        return LinkOutcome::Failed(format!("could not replace {}: {err}", dest.display()));
    }
    LinkOutcome::Linked { dest: dest.to_path_buf(), kept }
}

pub fn path_advice(dest: &Path, target: &Path, shell_path: Option<&str>) -> String {
    let dir = dest.parent().unwrap_or(dest);
    match shell_path {
        Some(path) if dir_on_path(dir, path) => {
            if let Some(other) = earlier_cli_on_path(dest, target, path) {
                format!(
                    "Another `keyloom` comes first at {}. Put {} earlier in your PATH, or run {}.",
                    other.display(),
                    dir.display(),
                    dest.display()
                )
            } else {
                "Open a new terminal and run `keyloom`.".into()
            }
        }
        Some(path) => {
            if let Some(other) = earlier_cli_on_path(dest, target, path) {
                format!(
                    "Another `keyloom` is on your PATH at {}. Put {} before it in your PATH, or run {}.",
                    other.display(),
                    dir.display(),
                    dest.display()
                )
            } else {
                format!("Add {} to your PATH to run `keyloom` in a terminal.", dir.display())
            }
        }
        None => format!("Open a new terminal and run `keyloom`. If it isn't found, add {} to your PATH.", dir.display()),
    }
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
    let shell_path = crate::login_path::shell_path();
    match install_symlink(&dest, &target) {
        LinkOutcome::Linked { dest, kept } => {
            let advice = path_advice(&dest, &target, shell_path.as_deref());
            log::say(app, &format!("linked CLI at {}", dest.display()));
            let body = match kept {
                Some(old) => format!("{advice} The copy that was there is now {}.", old.display()),
                None => advice,
            };
            menu_bar::notify(app, "Command-line tool installed", &body);
            true
        }
        LinkOutcome::AlreadyLinked { dest } => {
            let advice = path_advice(&dest, &target, shell_path.as_deref());
            menu_bar::notify(app, "Command-line tool is ready", &format!("Linked at {}. {advice}", dest.display()));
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

        assert_eq!(install_symlink(&dest, &app_bin), LinkOutcome::Linked { dest: dest.clone(), kept: None });
        assert!(is_linked_to(&dest, &app_bin));
        assert_eq!(install_symlink(&dest, &app_bin), LinkOutcome::AlreadyLinked { dest: dest.clone() });

        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn a_separately_installed_cli_is_kept_and_never_overwritten() {
        let root = std::env::temp_dir().join(format!("keyloom-cli-kept-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let app_bin = root.join("app/keyloom");
        std::fs::create_dir_all(app_bin.parent().unwrap()).unwrap();
        std::fs::write(&app_bin, b"app").unwrap();
        let dest = root.join("bin/keyloom");
        std::fs::create_dir_all(dest.parent().unwrap()).unwrap();
        std::fs::write(&dest, b"mine").unwrap();
        let old = root.join("bin/keyloom.old");

        assert_eq!(install_symlink(&dest, &app_bin), LinkOutcome::Linked { dest: dest.clone(), kept: Some(old.clone()) });
        assert_eq!(std::fs::read(&old).unwrap(), b"mine");
        assert!(is_linked_to(&dest, &app_bin));

        std::fs::remove_file(&dest).unwrap();
        std::fs::write(&dest, b"newer").unwrap();
        assert!(matches!(install_symlink(&dest, &app_bin), LinkOutcome::Failed(_)));
        assert_eq!(std::fs::read(&dest).unwrap(), b"newer");
        assert_eq!(std::fs::read(&old).unwrap(), b"mine");

        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn path_advice_only_claims_what_the_shell_answered() {
        let root = std::env::temp_dir().join(format!("keyloom-cli-advice-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let first = root.join("first");
        let second = root.join("second");
        let app_bin = root.join("app/keyloom");
        std::fs::create_dir_all(&first).unwrap();
        std::fs::create_dir_all(&second).unwrap();
        std::fs::create_dir_all(app_bin.parent().unwrap()).unwrap();
        std::fs::write(&app_bin, b"#!/bin/sh\n").unwrap();
        let dest = second.join("keyloom");
        assert_eq!(install_symlink(&dest, &app_bin), LinkOutcome::Linked { dest: dest.clone(), kept: None });

        let path_with_second = format!("{}:{}", first.display(), second.display());
        assert_eq!(path_advice(&dest, &app_bin, Some(&path_with_second)), "Open a new terminal and run `keyloom`.");
        assert!(path_advice(&dest, &app_bin, Some(&first.display().to_string())).starts_with(&format!("Add {}", second.display())));
        assert!(path_advice(&dest, &app_bin, None).contains("If it isn't found"));

        let shadow = first.join("keyloom");
        std::fs::write(&shadow, b"#!/bin/sh\n").unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&shadow, std::fs::Permissions::from_mode(0o755)).unwrap();
        }
        let shadowed = path_advice(&dest, &app_bin, Some(&path_with_second));
        assert!(shadowed.contains(&shadow.display().to_string()));
        assert!(shadowed.contains(&dest.display().to_string()));

        std::fs::remove_file(&shadow).unwrap();
        #[cfg(unix)]
        std::os::unix::fs::symlink(&app_bin, &shadow).unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&app_bin, std::fs::Permissions::from_mode(0o755)).unwrap();
        }
        assert_eq!(path_advice(&dest, &app_bin, Some(&path_with_second)), "Open a new terminal and run `keyloom`.");

        let middle = root.join("middle");
        std::fs::create_dir_all(&middle).unwrap();
        let other = middle.join("keyloom");
        std::fs::write(&other, b"#!/bin/sh\n").unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&other, std::fs::Permissions::from_mode(0o755)).unwrap();
        }
        let alias_first_path = format!("{}:{}:{}", first.display(), middle.display(), second.display());
        assert_eq!(path_advice(&dest, &app_bin, Some(&alias_first_path)), "Open a new terminal and run `keyloom`.");

        let _ = std::fs::remove_dir_all(&root);
    }
}
