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

def copy(pattern, name):
    source, = bundles.glob(pattern)
    if source.stat().st_size < 1000000:
        raise ValueError("Unexpectedly small package")
    shutil.copyfile(source, out/(prefix+name))

if "windows" in target:
    copy("nsis/*.exe", "windows-x64-setup.exe")
    with zipfile.ZipFile(out/(prefix+"windows-x64.zip"), "w", zipfile.ZIP_DEFLATED) as z:
        z.write(root/"xen.exe", "Xen.exe")
        z.write(root/"xen-infer.exe", "xen-infer.exe")
        for f in Path("src-tauri/resources").iterdir():
            z.write(f, "resources/"+f.name)
elif "apple" in target:
    arch = "arm64" if target.startswith("aarch64") else "x64"
    copy("dmg/*.dmg", f"macos-{arch}.dmg")
    subprocess.run(["tar","-czf",str(out/(prefix+f"macos-{arch}.app.tar.gz")),"-C",str(bundles/"macos"),"Xen.app"], check=True)
else:
    for ext in ["deb", "rpm", "AppImage"]:
        copy(f"*/*.{ext}", f"linux-x64.{ext}")
