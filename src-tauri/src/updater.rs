//! Updates, as Kitab and Plugged do them.
//!
//! **Check** (`check_latest`): ask three places at once for the latest
//! release, and the newest answer wins, so one of them being down, busy or
//! behind doesn't matter: Porter's website (`porter.t21.dev/latest.json`, no
//! request limit), GitHub's API (limits requests per address) and where
//! github.com's latest-release page redirects to (no limit, only the number).
//! The requests carry nothing about the user or their ports.
//!
//! **Install** (`download_update`, then on exit): download the release's file
//! for this computer from GitHub, check it against the release's
//! `SHA256SUMS.txt`, and keep it ready. It goes in once Porter exits (Restart
//! now exits and opens the new version), so nothing is replaced while Porter
//! runs:
//!
//! - Windows, installed with the setup program (`uninstall.exe` beside the
//!   exe): the new setup runs silently over it, after Windows' administrator
//!   prompt (Porter is in Program Files).
//! - Windows, the portable zip (a `portable` file beside the exe): the new
//!   files are copied over the old ones; `data\` stays. Only where Porter can
//!   write.
//! - macOS: the new `Porter.app` from the release's disk image replaces the
//!   running one where it is.
//! - Linux, the AppImage: the new AppImage takes the old file's place.
//!
//! Elsewhere `method()` is `None` and Download opens the release page: the
//! MSI, Scoop and Homebrew (whose package manager would lose track of a copy
//! that replaced itself), .deb and .rpm. The Microsoft Store and Flatpak
//! bring their own updates and don't check at all.
//!
//! Everything goes through the system's `curl` (Windows 10 1803 and later,
//! macOS, Linux): no HTTP or TLS stack in the app, and the system's own
//! certificate store.

use serde::Serialize;
use sha2::{Digest, Sha256};
use std::cmp::Ordering;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

const REPO: &str = "https://github.com/t21dev/porter-app";
const RELEASES_PAGE: &str = "https://github.com/t21dev/porter-app/releases/latest";
const LATEST_API: &str = "https://api.github.com/repos/t21dev/porter-app/releases/latest";
const SITE_LATEST: &str = "https://porter.t21.dev/latest.json";
const DOWNLOADS: &str = "https://github.com/t21dev/porter-app/releases/download";
/// The check's answers are a few kilobytes.
const MAX_ANSWER: &str = "1048576";
/// Larger than any Porter download will be.
const MAX_DOWNLOAD: &str = "524288000";
const USER_AGENT: &str = "User-Agent: Porter";

// ─── the check ──────────────────────────────────────────────────────────────

/// A published release.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Release {
    /// "0.9.2", without the tag's "v".
    pub version: String,
    /// The release's page on GitHub.
    pub url: String,
    /// The release notes (Markdown), or empty.
    pub notes: String,
    /// "2026-12-02", or empty.
    pub published: String,
}

/// Compare dotted versions ("v1.2.3", "1.2.3-beta.1"): numbers part by part,
/// and a pre-release sorts before the release it leads to.
pub fn compare_versions(a: &str, b: &str) -> Ordering {
    fn split(v: &str) -> (Vec<u64>, Option<&str>) {
        let v = v.trim().trim_start_matches(['v', 'V']);
        let v = v.split('+').next().unwrap_or(v);
        let (core, pre) = match v.split_once('-') {
            Some((c, p)) => (c, Some(p)),
            None => (v, None),
        };
        (
            core.split('.')
                .map(|n| n.trim().parse().unwrap_or(0))
                .collect(),
            pre,
        )
    }
    let (na, pa) = split(a);
    let (nb, pb) = split(b);
    for i in 0..na.len().max(nb.len()) {
        let (x, y) = (
            na.get(i).copied().unwrap_or(0),
            nb.get(i).copied().unwrap_or(0),
        );
        if x != y {
            return x.cmp(&y);
        }
    }
    match (pa, pb) {
        (None, None) => Ordering::Equal,
        (None, Some(_)) => Ordering::Greater,
        (Some(_), None) => Ordering::Less,
        (Some(x), Some(y)) => x.cmp(y),
    }
}

/// A version as Porter's tags carry it: digits first, then only letters,
/// digits and `.-+`. Safe in a URL and a file name.
fn clean_version(v: &str) -> Option<String> {
    let v = v.trim().trim_start_matches(['v', 'V']);
    (v.starts_with(|c: char| c.is_ascii_digit())
        && v.len() <= 40
        && v.chars()
            .all(|c| c.is_ascii_alphanumeric() || ".-+".contains(c)))
    .then(|| v.to_string())
}

/// Only a page of the project's own releases is ever opened.
fn own_page(url: String) -> String {
    if url.starts_with(&format!("{REPO}/releases/")) {
        url
    } else {
        RELEASES_PAGE.to_string()
    }
}

fn text(v: &serde_json::Value, key: &str) -> String {
    v.get(key)
        .and_then(|x| x.as_str())
        .unwrap_or("")
        .to_string()
}

fn parse_github(json: &str) -> Result<Release, String> {
    let v: serde_json::Value =
        serde_json::from_str(json).map_err(|_| "GitHub sent something unexpected".to_string())?;
    let version = clean_version(&text(&v, "tag_name")).ok_or("GitHub has no release yet")?;
    // The body also has the checksums note: keep only what comes before it.
    let body = text(&v, "body");
    let notes = body
        .split("\n## SHA-256 checksums")
        .next()
        .unwrap_or("")
        .trim()
        .to_string();
    Ok(Release {
        version,
        url: own_page(text(&v, "html_url")),
        notes,
        published: text(&v, "published_at").chars().take(10).collect(),
    })
}

/// The website's `latest.json`: `{"version", "published", "url", "notes"}`.
fn parse_site(json: &str) -> Result<Release, String> {
    let v: serde_json::Value = serde_json::from_str(json).map_err(|_| String::new())?;
    Ok(Release {
        version: clean_version(&text(&v, "version")).ok_or_else(String::new)?,
        url: own_page(text(&v, "url")),
        notes: text(&v, "notes"),
        published: text(&v, "published").chars().take(10).collect(),
    })
}

/// github.com's latest-release page redirects to `…/releases/tag/v0.9.2`.
fn release_from_page(url: &str) -> Option<Release> {
    let tag = url.strip_prefix(&format!("{REPO}/releases/tag/"))?;
    Some(Release {
        version: clean_version(tag)?,
        url: url.to_string(),
        notes: String::new(),
        published: String::new(),
    })
}

/// The newest answer, one with notes first when two give the same version;
/// the first real error when none came.
fn newest(answers: Vec<Result<Release, String>>) -> Result<Release, String> {
    let mut error = None;
    let mut best: Option<Release> = None;
    for a in answers {
        match a {
            Ok(r) => {
                let better =
                    best.as_ref()
                        .is_none_or(|b| match compare_versions(&r.version, &b.version) {
                            Ordering::Greater => true,
                            Ordering::Equal => b.notes.is_empty() && !r.notes.is_empty(),
                            Ordering::Less => false,
                        });
                if better {
                    best = Some(r);
                }
            }
            Err(e) if error.is_none() && !e.is_empty() => error = Some(e),
            Err(_) => {}
        }
    }
    best.ok_or_else(|| {
        error.unwrap_or_else(|| {
            "Couldn't check for updates. Check the connection and try again.".into()
        })
    })
}

/// Ask all three places at once. Blocks for up to ~15 s.
pub fn fetch_latest() -> Result<Release, String> {
    let (site, github, page) = std::thread::scope(|s| {
        let site = s.spawn(|| get(SITE_LATEST, "application/json"));
        let page = s.spawn(|| redirect_of(RELEASES_PAGE));
        let github = get(LATEST_API, "application/vnd.github+json");
        (
            site.join().unwrap_or(Err(0)),
            github,
            page.join().unwrap_or(None),
        )
    });
    let site = site.map_err(|_| String::new()).and_then(|j| parse_site(&j));
    let page = page
        .and_then(|u| release_from_page(&u))
        .ok_or_else(String::new);
    let github = match github {
        Ok(j) => parse_github(&j),
        Err(403 | 429) => {
            Err("GitHub is busy and asked Porter to wait. Try again in an hour.".into())
        }
        Err(404) => Err("GitHub has no release yet".into()),
        Err(_) => Err("Couldn't check for updates. Check the connection and try again.".into()),
    };
    newest(vec![github, site, page])
}

/// The system's curl, by full path on Windows, so a `curl.exe` in the working
/// folder is never the one that runs.
fn curl() -> std::process::Command {
    #[cfg(windows)]
    let exe = std::env::var_os("SystemRoot")
        .map(|r| PathBuf::from(r).join("System32").join("curl.exe"))
        .filter(|p| p.is_file())
        .unwrap_or_else(|| "curl".into());
    #[cfg(target_os = "macos")]
    let exe = PathBuf::from("/usr/bin/curl");
    #[cfg(not(any(windows, target_os = "macos")))]
    let exe = PathBuf::from("curl");
    let mut cmd = std::process::Command::new(exe);
    no_window(&mut cmd);
    cmd
}

/// GET `url`; the HTTP error status (or 0) when it fails.
fn get(url: &str, accept: &str) -> Result<String, u16> {
    let out = curl()
        .args([
            "--silent",
            "--show-error",
            "--fail",
            "--location",
            "--proto",
            "=https",
        ])
        .args(["--max-time", "15", "--max-filesize", MAX_ANSWER])
        .args(["-H", &format!("Accept: {accept}"), "-H", USER_AGENT, url])
        .output()
        .map_err(|_| 0u16)?;
    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr);
        return Err(err
            .split("error: ")
            .nth(1)
            .and_then(|t| t.get(..3))
            .and_then(|n| n.parse().ok())
            .unwrap_or(0));
    }
    Ok(String::from_utf8_lossy(&out.stdout).into_owned())
}

/// Where `url` redirects to, without following it.
fn redirect_of(url: &str) -> Option<String> {
    let out = curl()
        .args([
            "--silent",
            "--head",
            "--proto",
            "=https",
            "--max-time",
            "15",
        ])
        .args([
            "-H",
            USER_AGENT,
            "--write-out",
            "\nPORTER-REDIRECT:%{redirect_url}",
            url,
        ])
        .output()
        .ok()?;
    let text = String::from_utf8_lossy(&out.stdout);
    let target = text.rsplit_once("PORTER-REDIRECT:")?.1.trim().to_string();
    (!target.is_empty()).then_some(target)
}

// ─── installing ─────────────────────────────────────────────────────────────

/// How this copy of Porter can install an update.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Method {
    /// Windows: run the release's setup program silently.
    WindowsSetup { exe: PathBuf },
    /// Windows, the portable zip: copy the new files over this folder.
    WindowsPortable { exe: PathBuf, dir: PathBuf },
    /// macOS: replace this `.app` bundle with the release's.
    MacBundle { app: PathBuf },
    /// Linux: replace this AppImage file with the release's.
    AppImage { file: PathBuf },
}

impl Method {
    /// For the frontend: which kind, so it can word the setting.
    pub fn kind(&self) -> &'static str {
        match self {
            Method::WindowsSetup { .. } => "setup",
            Method::WindowsPortable { .. } => "portable",
            Method::MacBundle { .. } => "mac",
            Method::AppImage { .. } => "appimage",
        }
    }
}

/// How this copy can update itself, or `None` (then Download opens the
/// release page). Worked out once.
pub fn method() -> Option<Method> {
    static METHOD: std::sync::OnceLock<Option<Method>> = std::sync::OnceLock::new();
    METHOD
        .get_or_init(|| {
            if crate::commands::is_store_package() || std::env::var_os("FLATPAK_ID").is_some() {
                return None;
            }
            if cfg!(target_os = "linux") {
                return appimage_method(&PathBuf::from(std::env::var_os("APPIMAGE")?));
            }
            let exe = std::env::current_exe().ok()?;
            method_for(&strip_verbatim(&std::fs::canonicalize(&exe).unwrap_or(exe)))
        })
        .clone()
}

fn method_for(exe: &Path) -> Option<Method> {
    let text = exe.to_string_lossy().to_lowercase().replace('\\', "/");
    if cfg!(windows) {
        let dir = exe.parent()?;
        // Scoop has `scoop update porter`.
        if text.contains("/scoop/apps/") {
            return None;
        }
        if dir.join("portable").is_file() {
            return writable(dir).then(|| Method::WindowsPortable {
                exe: exe.to_path_buf(),
                dir: dir.to_path_buf(),
            });
        }
        // The setup program's uninstaller; the MSI has none (and is left to
        // Download).
        dir.join("uninstall.exe")
            .is_file()
            .then(|| Method::WindowsSetup {
                exe: exe.to_path_buf(),
            })
    } else if cfg!(target_os = "macos") {
        // …/Porter.app/Contents/MacOS/porter-app
        let app = exe.parent()?.parent()?.parent()?;
        if app.extension().is_none_or(|e| e != "app") {
            return None;
        }
        // Homebrew has `brew upgrade --cask porter-app`.
        if [
            "/opt/homebrew/Caskroom/porter-app",
            "/usr/local/Caskroom/porter-app",
        ]
        .iter()
        .any(|p| Path::new(p).is_dir())
        {
            return None;
        }
        writable(app.parent()?).then(|| Method::MacBundle {
            app: app.to_path_buf(),
        })
    } else {
        None
    }
}

/// `\\?\C:\…` as `C:\…`, which PowerShell and robocopy take.
fn strip_verbatim(p: &Path) -> PathBuf {
    let s = p.to_string_lossy();
    match s.strip_prefix(r"\\?\") {
        Some(rest) if !rest.starts_with("UNC\\") => PathBuf::from(rest),
        _ => p.to_path_buf(),
    }
}

fn appimage_method(file: &Path) -> Option<Method> {
    let name = file.file_name()?.to_string_lossy().to_lowercase();
    if !name.ends_with(".appimage") || !file.is_file() || !cfg!(target_arch = "x86_64") {
        return None;
    }
    writable(file.parent()?).then(|| Method::AppImage {
        file: file.to_path_buf(),
    })
}

fn writable(dir: &Path) -> bool {
    let probe = dir.join(".porter-update-probe");
    let ok = std::fs::write(&probe, b"").is_ok();
    let _ = std::fs::remove_file(&probe);
    ok
}

/// The release file for this computer.
pub fn asset_name(version: &str, method: &Method) -> String {
    match method {
        Method::WindowsSetup { .. } => format!("Porter_{version}_x64-setup.exe"),
        Method::WindowsPortable { .. } => format!("Porter_{version}_x64_portable.zip"),
        Method::MacBundle { .. } => {
            let arch = if cfg!(target_arch = "aarch64") {
                "aarch64"
            } else {
                "x64"
            };
            format!("Porter_{version}_{arch}.dmg")
        }
        Method::AppImage { .. } => format!("Porter_{version}_amd64.AppImage"),
    }
}

/// The checksum for `name` in a `SHA256SUMS.txt`.
pub fn checksum_for<'a>(sums: &'a str, name: &str) -> Option<&'a str> {
    sums.lines().find_map(|line| {
        let mut parts = line.split_whitespace();
        let hash = parts.next()?;
        let file = parts.next()?.trim_start_matches('*');
        (file == name && hash.len() == 64 && hash.bytes().all(|b| b.is_ascii_hexdigit()))
            .then_some(hash)
    })
}

/// The update waiting for Porter to exit: what to run, and whether to open
/// Porter again afterwards.
struct Staged {
    method: Method,
    payload: PathBuf,
    relaunch: bool,
}

static STAGED: Mutex<Option<Staged>> = Mutex::new(None);

/// Download, check and unpack `version`. Blocks for as long as the download
/// takes.
pub fn download(version: &str) -> Result<(), String> {
    let method = method().ok_or("This copy of Porter can't install updates itself")?;
    let version = clean_version(version).ok_or("The release's version number looks wrong")?;
    let dir = std::env::temp_dir().join("porter-update");
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).map_err(|_| "Couldn't make a folder for the download")?;
    let name = asset_name(&version, &method);
    let base = format!("{DOWNLOADS}/v{version}");

    let sums_path = dir.join("SHA256SUMS.txt");
    fetch(&format!("{base}/SHA256SUMS.txt"), &sums_path)?;
    let sums = std::fs::read_to_string(&sums_path)
        .map_err(|_| "The release's checksums couldn't be read")?;
    let want = checksum_for(&sums, &name)
        .ok_or_else(|| format!("The release has no checksum for {name}"))?
        .to_ascii_lowercase();

    let file = dir.join(&name);
    fetch(&format!("{base}/{name}"), &file)?;
    if sha256_file(&file)? != want {
        let _ = std::fs::remove_file(&file);
        return Err("The download didn't match its checksum, so it wasn't installed".into());
    }
    let payload = match &method {
        Method::WindowsSetup { .. } => file,
        Method::WindowsPortable { .. } => unpack_zip(&file, &dir)?,
        Method::MacBundle { .. } => unpack_dmg(&file, &dir)?,
        Method::AppImage { .. } => {
            make_executable(&file)?;
            file
        }
    };
    if let Ok(mut s) = STAGED.lock() {
        *s = Some(Staged {
            method,
            payload,
            relaunch: false,
        });
    }
    Ok(())
}

/// Restart now: open the new version once it's installed.
pub fn relaunch_after_install() {
    if let Ok(mut s) = STAGED.lock() {
        if let Some(staged) = s.as_mut() {
            staged.relaunch = true;
        }
    }
}

/// Porter is exiting: start installing the staged update, if there is one.
pub fn install_staged() {
    let Some(staged) = STAGED.lock().ok().and_then(|mut s| s.take()) else {
        return;
    };
    if let Err(e) = spawn_installer(&staged) {
        eprintln!("Porter: couldn't start installing the update: {e}");
    }
}

fn fetch(url: &str, to: &Path) -> Result<(), String> {
    let out = curl()
        .args([
            "--silent",
            "--show-error",
            "--fail",
            "--location",
            "--proto",
            "=https",
        ])
        .args([
            "--max-time",
            "900",
            "--max-filesize",
            MAX_DOWNLOAD,
            "-H",
            USER_AGENT,
            "--output",
        ])
        .arg(to)
        .arg(url)
        .output()
        .map_err(|_| "Couldn't download (curl isn't available)".to_string())?;
    if out.status.success() {
        Ok(())
    } else {
        Err("The download failed. Check the connection and try again.".into())
    }
}

fn sha256_file(path: &Path) -> Result<String, String> {
    use std::io::Read;
    let mut f = std::fs::File::open(path).map_err(|_| "The download couldn't be read")?;
    let mut hasher = Sha256::new();
    let mut buf = vec![0u8; 1 << 16];
    loop {
        let n = f
            .read(&mut buf)
            .map_err(|_| "The download couldn't be read")?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(hasher
        .finalize()
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect())
}

/// The portable zip, unpacked with Windows' own `tar.exe`; its `Porter` folder.
fn unpack_zip(zip: &Path, dir: &Path) -> Result<PathBuf, String> {
    let out = dir.join("unpacked");
    let _ = std::fs::remove_dir_all(&out);
    std::fs::create_dir_all(&out).map_err(|_| "Couldn't make a folder for the update")?;
    let tar = std::env::var_os("SystemRoot")
        .map(|r| PathBuf::from(r).join("System32").join("tar.exe"))
        .filter(|p| p.is_file())
        .ok_or("Couldn't unpack the update (tar isn't available)")?;
    let mut cmd = std::process::Command::new(tar);
    cmd.arg("-xf").arg(zip).arg("-C").arg(&out);
    no_window(&mut cmd);
    let ok = cmd.status().is_ok_and(|s| s.success());
    let _ = std::fs::remove_file(zip);
    let app = out.join("Porter");
    if ok && app.join("Porter.exe").is_file() {
        Ok(app)
    } else {
        Err("The update couldn't be unpacked".into())
    }
}

fn make_executable(file: &Path) -> Result<(), String> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(file, std::fs::Permissions::from_mode(0o755))
            .map_err(|_| "The update couldn't be made runnable".to_string())
    }
    #[cfg(not(unix))]
    {
        let _ = file;
        Ok(())
    }
}

fn unpack_dmg(dmg: &Path, dir: &Path) -> Result<PathBuf, String> {
    let mount = dir.join("mnt");
    let _ = std::fs::create_dir_all(&mount);
    let attached = std::process::Command::new("/usr/bin/hdiutil")
        .args([
            "attach",
            "-nobrowse",
            "-readonly",
            "-noautoopen",
            "-quiet",
            "-mountpoint",
        ])
        .arg(&mount)
        .arg(dmg)
        .status()
        .is_ok_and(|s| s.success());
    if !attached {
        return Err("The disk image couldn't be opened".into());
    }
    let app = dir.join("Porter.app");
    let copied = std::process::Command::new("/usr/bin/ditto")
        .arg(mount.join("Porter.app"))
        .arg(&app)
        .status()
        .is_ok_and(|s| s.success());
    let _ = std::process::Command::new("/usr/bin/hdiutil")
        .args(["detach", "-quiet"])
        .arg(&mount)
        .status();
    let _ = std::fs::remove_file(dmg);
    if copied && app.join("Contents").is_dir() {
        Ok(app)
    } else {
        Err("The new version couldn't be copied out of the disk image".into())
    }
}

/// Windows setup helper: wait for Porter to exit, run the setup silently (it
/// asks for administrator permission; Porter itself doesn't), open Porter
/// again if asked, as the user.
const SETUP_HELPER: &str = "$p = Get-Process -Id $env:PORTER_PID -ErrorAction SilentlyContinue; \
if ($p) { $p.WaitForExit(60000) | Out-Null }; \
Start-Process -FilePath $env:PORTER_SETUP -ArgumentList '/S' -Wait; \
Remove-Item -LiteralPath $env:PORTER_SETUP -ErrorAction SilentlyContinue; \
if ($env:PORTER_RELAUNCH -eq '1') { Start-Process -FilePath $env:PORTER_EXE }";

/// Windows portable helper: wait, copy the new files over the old ones
/// (robocopy retries a file still in use; /E never deletes, so `data\`
/// stays; /IS /IT replace files whose size and time match), open Porter.
const PORTABLE_HELPER: &str = "$p = Get-Process -Id $env:PORTER_PID -ErrorAction SilentlyContinue; \
if ($p) { $p.WaitForExit(60000) | Out-Null }; \
& (Join-Path $env:SystemRoot 'System32\\robocopy.exe') $env:PORTER_NEW $env:PORTER_DIR /E /IS /IT /R:30 /W:1 /NFL /NDL /NJH /NJS /NP | Out-Null; \
if ($LASTEXITCODE -lt 8) { Remove-Item -LiteralPath $env:PORTER_NEW -Recurse -Force -ErrorAction SilentlyContinue }; \
if ($env:PORTER_RELAUNCH -eq '1') { Start-Process -FilePath $env:PORTER_EXE }";

/// AppImage helper. Arguments: pid, new file, installed file, relaunch.
const APPIMAGE_HELPER: &str = r#"pid=$1; new=$2; file=$3; relaunch=$4
while kill -0 "$pid" 2>/dev/null; do sleep 0.2; done
next="$file.porter-update"
if cp -f "$new" "$next" && chmod 755 "$next" && mv -f "$next" "$file"; then rm -f "$new"; else rm -f "$next"; exit 1; fi
[ "$relaunch" = 1 ] && setsid "$file" >/dev/null 2>&1 < /dev/null &
exit 0"#;

/// macOS helper: the old bundle is moved aside first and put back if the
/// swap fails. Arguments: pid, new bundle, installed bundle, relaunch.
const MAC_HELPER: &str = r#"pid=$1; new=$2; app=$3; relaunch=$4
while kill -0 "$pid" 2>/dev/null; do sleep 0.2; done
dir=$(dirname "$app"); next="$dir/.Porter-update.app"; old="$dir/.Porter-old.app"
rm -rf "$next" "$old"
/usr/bin/ditto "$new" "$next" || exit 1
/usr/bin/xattr -cr "$next" 2>/dev/null
if mv "$app" "$old"; then
  if mv "$next" "$app"; then rm -rf "$old"; else mv "$old" "$app"; rm -rf "$next"; exit 1; fi
else
  rm -rf "$next"; exit 1
fi
rm -rf "$new"
[ "$relaunch" = 1 ] && /usr/bin/open "$app"
exit 0"#;

fn spawn_installer(staged: &Staged) -> std::io::Result<()> {
    let pid = std::process::id().to_string();
    let relaunch = if staged.relaunch { "1" } else { "0" };
    let sh = |script: &str, target: &Path| {
        std::process::Command::new("/bin/sh")
            .arg("-c")
            .arg(script)
            .arg("porter-update")
            .arg(&pid)
            .arg(&staged.payload)
            .arg(target)
            .arg(relaunch)
            .spawn()
            .map(|_| ())
    };
    match &staged.method {
        Method::WindowsSetup { exe } => powershell(SETUP_HELPER)
            .env("PORTER_PID", &pid)
            .env("PORTER_SETUP", &staged.payload)
            .env("PORTER_EXE", exe)
            .env("PORTER_RELAUNCH", relaunch)
            .spawn()
            .map(|_| ()),
        Method::WindowsPortable { exe, dir } => powershell(PORTABLE_HELPER)
            .env("PORTER_PID", &pid)
            .env("PORTER_NEW", &staged.payload)
            .env("PORTER_DIR", dir)
            .env("PORTER_EXE", exe)
            .env("PORTER_RELAUNCH", relaunch)
            .spawn()
            .map(|_| ()),
        Method::MacBundle { app } => sh(MAC_HELPER, app),
        Method::AppImage { file } => sh(APPIMAGE_HELPER, file),
    }
}

fn powershell(script: &str) -> std::process::Command {
    let exe = std::env::var_os("SystemRoot")
        .map(|r| {
            PathBuf::from(r)
                .join("System32")
                .join("WindowsPowerShell")
                .join("v1.0")
                .join("powershell.exe")
        })
        .unwrap_or_else(|| "powershell.exe".into());
    let mut cmd = std::process::Command::new(exe);
    cmd.args([
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-WindowStyle",
        "Hidden",
        "-Command",
        script,
    ]);
    no_window(&mut cmd);
    cmd
}

#[cfg_attr(not(windows), allow(unused_variables))]
fn no_window(cmd: &mut std::process::Command) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
}

// ─── commands ───────────────────────────────────────────────────────────────

/// The running version. Debug builds can pretend to be another with
/// PORTER_PRETEND_VERSION=0.9.0, to try an update locally.
fn running_version() -> String {
    #[cfg(debug_assertions)]
    if let Ok(v) = std::env::var("PORTER_PRETEND_VERSION") {
        return v;
    }
    env!("CARGO_PKG_VERSION").to_string()
}

#[derive(Serialize)]
pub struct Check {
    /// The version running.
    pub current: String,
    pub latest: Release,
    pub available: bool,
}

/// The update check. Store and Flatpak copies never call it.
#[tauri::command]
pub async fn check_latest() -> Result<Check, String> {
    let latest = tauri::async_runtime::spawn_blocking(fetch_latest)
        .await
        .map_err(|e| e.to_string())??;
    let current = running_version();
    let available = compare_versions(&latest.version, &current) == Ordering::Greater;
    Ok(Check {
        current,
        latest,
        available,
    })
}

/// How this copy installs updates ("setup", "portable", "mac", "appimage"),
/// or null when it can't.
#[tauri::command]
pub fn update_method() -> Option<&'static str> {
    method().map(|m| m.kind())
}

/// Download and check `version`; it installs when Porter exits.
#[tauri::command]
pub async fn download_update(version: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || download(&version))
        .await
        .map_err(|e| e.to_string())?
}

/// Restart now: exit, install the downloaded update, open the new version.
#[tauri::command]
pub fn restart_to_update(app: tauri::AppHandle) {
    relaunch_after_install();
    app.exit(0);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn versions_compare_by_number_and_pre_release() {
        assert_eq!(compare_versions("0.10.0", "0.9.9"), Ordering::Greater);
        assert_eq!(compare_versions("v0.9.1", "0.9.1"), Ordering::Equal);
        assert_eq!(compare_versions("0.9.2-beta.1", "0.9.2"), Ordering::Less);
    }

    #[test]
    fn the_newest_answer_wins_and_errors_only_when_none_came() {
        let site = parse_site(r#"{"version":"0.9.2","url":"https://evil.example","notes":"- x"}"#)
            .unwrap();
        assert_eq!(site.url, RELEASES_PAGE);
        let page =
            release_from_page("https://github.com/t21dev/porter-app/releases/tag/v0.9.3").unwrap();
        let busy: Result<Release, String> = Err("busy".into());
        assert_eq!(
            newest(vec![busy.clone(), Ok(site), Ok(page)])
                .unwrap()
                .version,
            "0.9.3"
        );
        assert_eq!(newest(vec![busy, Err(String::new())]).unwrap_err(), "busy");
        assert!(release_from_page("https://evil.example/releases/tag/v9.9.9").is_none());
        assert!(
            release_from_page("https://github.com/t21dev/porter-app/releases/tag/v1;rm").is_none()
        );
        assert!(parse_site("<html>").is_err());
    }

    #[test]
    fn github_notes_stop_before_the_checksums() {
        let json = serde_json::json!({
            "tag_name": "v0.9.2",
            "html_url": "https://github.com/t21dev/porter-app/releases/tag/v0.9.2",
            "body": "### Added\n- Updates\n\n## SHA-256 checksums\nabc",
            "published_at": "2026-12-02T10:00:00Z",
        })
        .to_string();
        let r = parse_github(&json).unwrap();
        assert_eq!(
            (r.version.as_str(), r.notes.as_str(), r.published.as_str()),
            ("0.9.2", "### Added\n- Updates", "2026-12-02")
        );
    }

    #[test]
    fn asset_names_match_the_release() {
        let setup = Method::WindowsSetup {
            exe: "Porter.exe".into(),
        };
        assert_eq!(asset_name("0.9.1", &setup), "Porter_0.9.1_x64-setup.exe");
        let portable = Method::WindowsPortable {
            exe: "Porter.exe".into(),
            dir: ".".into(),
        };
        assert_eq!(
            asset_name("0.9.1", &portable),
            "Porter_0.9.1_x64_portable.zip"
        );
        assert!(asset_name(
            "0.9.1",
            &Method::MacBundle {
                app: "Porter.app".into()
            }
        )
        .ends_with(".dmg"));
        assert_eq!(
            asset_name("0.9.1", &Method::AppImage { file: "p".into() }),
            "Porter_0.9.1_amd64.AppImage"
        );
    }

    #[test]
    fn checksums_are_found_by_file_name() {
        let a = "a".repeat(64);
        let sums = format!("{a}  Porter_0.9.1_x64-setup.exe\nshort  Porter_0.9.1_x64.dmg\n");
        assert_eq!(
            checksum_for(&sums, "Porter_0.9.1_x64-setup.exe"),
            Some(a.as_str())
        );
        assert_eq!(checksum_for(&sums, "Porter_0.9.1_x64.dmg"), None);
    }

    #[test]
    fn odd_versions_are_refused() {
        assert_eq!(clean_version("v0.9.1").as_deref(), Some("0.9.1"));
        assert!(clean_version("../../x").is_none());
        assert!(clean_version("0.9.1/x").is_none());
    }

    #[cfg(windows)]
    #[test]
    fn installed_and_portable_copies_are_told_apart() {
        let dir = std::env::temp_dir().join(format!("porter-method-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let exe = dir.join("Porter.exe");
        // Neither (an MSI install, or a build in target\): Download.
        assert_eq!(method_for(&exe), None);
        std::fs::write(dir.join("uninstall.exe"), b"").unwrap();
        assert_eq!(
            method_for(&exe),
            Some(Method::WindowsSetup { exe: exe.clone() })
        );
        std::fs::write(dir.join("portable"), b"").unwrap();
        assert_eq!(
            method_for(&exe),
            Some(Method::WindowsPortable {
                exe: exe.clone(),
                dir: dir.clone()
            })
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// Downloads a real release's portable zip and unpacks it. By hand:
    /// `cargo test --manifest-path src-tauri/Cargo.toml -- --ignored real_portable`
    #[cfg(windows)]
    #[test]
    #[ignore]
    fn a_real_portable_release_unpacks() {
        let dir = std::env::temp_dir().join("porter-update-test");
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let name = "Porter_0.9.1_x64_portable.zip";
        let base = format!("{DOWNLOADS}/v0.9.1");
        fetch(&format!("{base}/SHA256SUMS.txt"), &dir.join("sums")).unwrap();
        let sums = std::fs::read_to_string(dir.join("sums")).unwrap();
        fetch(&format!("{base}/{name}"), &dir.join(name)).unwrap();
        assert_eq!(
            sha256_file(&dir.join(name)).unwrap(),
            checksum_for(&sums, name).unwrap()
        );
        let app = unpack_zip(&dir.join(name), &dir).unwrap();
        assert!(app.join("portable").is_file());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
