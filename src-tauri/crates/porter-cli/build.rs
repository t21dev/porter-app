//! Windows: embeds the version block (version.rc) in porter.exe.

fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    println!("cargo:rerun-if-changed=version.rc");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") {
        return;
    }
    let v = |key: &str| std::env::var(key).unwrap_or_else(|_| "0".into());
    let defines = [
        format!("PORTER_V1={}", v("CARGO_PKG_VERSION_MAJOR")),
        format!("PORTER_V2={}", v("CARGO_PKG_VERSION_MINOR")),
        format!("PORTER_V3={}", v("CARGO_PKG_VERSION_PATCH")),
        format!("PORTER_VERSION=\"{}\"", v("CARGO_PKG_VERSION")),
    ];
    embed_resource::compile("version.rc", &defines)
        .manifest_required()
        .expect("embedding the version block failed");
}
