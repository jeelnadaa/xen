"""Fetch native media tools from pinned upstream distributions."""
import hashlib
import json
import os
from pathlib import Path
import platform
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile

dest = Path("src-tauri/resources")
dest.mkdir(exist_ok=True, parents=True)
wheels = {
    "win_amd64": "02fa47c83703c37df6bfe4896aab339013f62bf02c5ebf2dce6da56af04ffc0a",
    "manylinux2014_x86_64": "c7e46fcec401dd990405049d2e2f475e2b397779df2519b544b8aab515195282",
    "macosx_11_0_arm64": "b1ae3173414b5fc5f538a726c4e48ea97edc0d2cdc11f103afee655c463fa742",
    "macosx_10_9_intel.macosx_10_9_x86_64": "9d2baaf867088508d4a3458e61eeb30e945c4ad8016025545f66c4b5aaef0a61",
}
resolvers = {
    "win32": ("yt-dlp.exe", "4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6"),
    "linux": ("yt-dlp_linux", "57fb976d662123be366065e364f0f4a8924007c2988c7b1ca3b309201333cc7a"),
    "darwin": ("yt-dlp_macos", "1f5896e8d8f6a29c97ce1b9831923284cbe852d086a52b9d7286065e5bbed619"),
}
target = os.getenv("XEN_TARGET", platform.machine())
wheel = {"win32":"win_amd64","linux":"manylinux2014_x86_64","darwin":
    "macosx_11_0_arm64" if target.startswith(("aarch64","arm64")) else "macosx_10_9_intel.macosx_10_9_x86_64"}[sys.platform]
ext = ".exe" if sys.platform == "win32" else ""
def fetch(url, path, sha=None):
    subprocess.run(["curl","-fsSL","--retry","4","--proto","=https",url,"-o",str(path)],check=True)
    if sha and hashlib.sha256(path.read_bytes()).hexdigest()!=sha:
        raise ValueError("Tool checksum mismatch: "+str(path))

with TemporaryDirectory() as tmp:
    temp = Path(tmp)
    fetch("https://pypi.org/pypi/imageio-ffmpeg/0.6.0/json",temp/"meta")
    url=next(a["url"] for a in json.loads((temp/"meta").read_bytes())["urls"] if a["filename"].endswith(wheel+".whl"))
    fetch(url,temp/"wheel",wheels[wheel])
    ff=dest/("ffmpeg"+ext)
    with ZipFile(temp/"wheel") as z:
        binary=next(n for n in z.namelist() if "/binaries/ffmpeg-" in n)
        ff.write_bytes(z.read(binary))
    file,sha=resolvers[sys.platform]
    fetch("https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/"+file,temp/"bin",sha)
    yt=dest/("yt-dlp"+ext)
    yt.write_bytes((temp/"bin").read_bytes())
    fetch("https://raw.githubusercontent.com/FFmpeg/FFmpeg/n7.1/COPYING.GPLv3",dest/"GPL-3.txt")
    for path in [ff,yt]:
        path.chmod(0o755)
        if sys.platform=="darwin":
            subprocess.run(["codesign","--force","--sign","-",str(path)],check=True)
    native = target.startswith(("aarch64", "arm64")) == (platform.machine() == "arm64")
    if sys.platform != "darwin" or native:
        subprocess.run([str(ff),"-version"],check=True)
    subprocess.run([str(yt),"--version"],check=True)
