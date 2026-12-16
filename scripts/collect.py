from pathlib import Path
import shutil
import os
import subprocess
import zipfile

out = Path("release-assets")
out.mkdir(exist_ok=True)
target = os.environ["XEN_TARGET"]
version = os.environ["VERSION"]
root = Path("src-tauri/target") / target / "release"
bundles = root / "bundle"
prefix = f"Xen-{version}-"

def copy(filename, name):
    # The restored Cargo cache can contain installers from previous releases.
    # Only sign files with the exact version and architecture we just built.
    source = bundles / filename
    if source.stat().st_size < 1000000:
        raise ValueError("Unexpectedly small package")
    shutil.copyfile(source, out/(prefix+name))

if "windows" in target:
    copy(f"nsis/Xen_{version}_x64-setup.exe", "windows-x64-setup.exe")
    with zipfile.ZipFile(out/(prefix+"windows-x64.zip"), "w", zipfile.ZIP_DEFLATED) as z:
        z.write(root/"xen.exe", "Xen.exe")
        z.write(root/"xen-infer.exe", "xen-infer.exe")
        for f in Path("src-tauri/resources").iterdir():
            z.write(f, "resources/"+f.name)
elif "apple" in target:
    arch = "arm64" if target.startswith("aarch64") else "x64"
    bundle_arch = "aarch64" if arch == "arm64" else arch
    copy(f"dmg/Xen_{version}_{bundle_arch}.dmg", f"macos-{arch}.dmg")
    subprocess.run(["tar","-czf",str(out/(prefix+f"macos-{arch}.app.tar.gz")),"-C",str(bundles/"macos"),"Xen.app"], check=True)
else:
    copy(f"deb/Xen_{version}_amd64.deb", "linux-x64.deb")
    copy(f"rpm/Xen-{version}-1.x86_64.rpm", "linux-x64.rpm")
    copy(f"appimage/Xen_{version}_amd64.AppImage", "linux-x64.AppImage")
