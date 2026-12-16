"""Build the persistent neural worker from checksum-pinned native SDKs."""
from pathlib import Path
import hashlib
import os
import platform
import shutil
import subprocess
import sys
import tarfile
import zipfile

root = Path(__file__).resolve().parent.parent
work = root / 'test-output' / 'ai'
build = work / 'build'
sdk = work / 'sdk'
resources = root / 'src-tauri' / 'resources'
build.mkdir(parents=True, exist_ok=True)
resources.mkdir(parents=True, exist_ok=True)
mac = sys.platform == 'darwin'
windows = sys.platform == 'win32'
target = os.environ.get('XEN_TARGET') or subprocess.check_output(
    ['rustc', '-vV'], text=True).split('host: ')[1].splitlines()[0]
arch = 'arm64' if target.startswith('aarch64') else 'x86_64'

def package(file, url, digest):
    path = work / file
    if not path.exists() or hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        subprocess.run(['curl', '-fsSL', '--retry', '4', '--proto', '=https', url, '-o', str(path)], check=True)
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError('Invalid archive: ' + file)
    return path

file, name, digest = {
    'win32': ('win.zip','windows-vs2022','ef9fe4463e5db0f41484ad25e91686e709b91e400858639aed631c280dfa91d4'),
    'darwin': ('mac.zip','macos-vulkan','fab47e1b97f5301ddb32ec7f7e0ba59ea5241adbed91a659a808598c0341534e'),
    'linux': ('linux.zip','ubuntu-2204','0e364326f6b6e225f1d1886e2127898c9d3383811a894e2680d156f589fe2641'),
}[sys.platform]
base = 'ncnn-20261020-' + name
archive = package(file, 'https://github.com/Tencent/ncnn/releases/download/20261020/'+base+'.zip', digest)
with zipfile.ZipFile(archive) as z:
    z.extractall(sdk)
cmake = shutil.which('cmake')
if windows:
    vswhere = Path(os.environ['ProgramFiles(x86)']) / 'Microsoft Visual Studio/Installer/vswhere.exe'
    vs = subprocess.check_output([str(vswhere), '-latest', '-products', '*', '-property', 'installationPath'], text=True).strip()
    cmake = cmake or str(Path(vs) / 'Common7/IDE/CommonExtensions/Microsoft/CMake/CMake/bin/cmake.exe')
    # App-local VC runtime for systems without a Visual Studio installation.
    redist = Path(vs) / 'VC/Redist/MSVC'
    for name in ['vcomp140.dll','msvcp140.dll','vcruntime140.dll','vcruntime140_1.dll']:
        runtime = sorted(redist.glob('*/x64/Microsoft.VC*.*RT/'+name) if name!='vcomp140.dll'
                         else redist.glob('*/x64/Microsoft.VC*.OpenMP/'+name))[-1]
        shutil.copy2(runtime,resources/name)
args = [cmake, '-S', str(root / 'neural'), '-B', str(build), '-DCMAKE_BUILD_TYPE=Release']
if mac:
    args += ['-DSDK='+str(sdk), '-DCMAKE_OSX_ARCHITECTURES='+arch, '-DCMAKE_OSX_DEPLOYMENT_TARGET=12.0']
    tar = package('molten.tar','https://github.com/KhronosGroup/MoltenVK/releases/download/v1.4.2/MoltenVK-macos.tar',
                  'f95765a6229cb7b915990a2890ce12ebe36a730b021545d3d52ae69ce4c4024e')
    lib = resources / 'libMoltenVK.dylib'
    with tarfile.open(tar) as t:
        lib.write_bytes(t.extractfile('MoltenVK/MoltenVK/dynamic/dylib/macOS/libMoltenVK.dylib').read())
        (resources/'MoltenVK-LICENSE.txt').write_bytes(t.extractfile('MoltenVK/LICENSE').read())
    subprocess.run(['codesign','--force','--sign','-',str(lib)],check=True)
else:
    lib = sdk / base / ('x64' if windows else '')
    args += ['-Dncnn_DIR=' + str(lib/'lib/cmake/ncnn')]
    if windows:
        args += ['-A', 'x64']
for shader in (root/'neural/rife').glob('*.comp'):
    values = ','.join(map(str,shader.read_bytes()))
    (build/(shader.name+'.hex.h')).write_text('static const char '+shader.stem+'_comp_data[] = {' + values + '};')
subprocess.run(args,check=True)
subprocess.run([cmake,'--build',str(build),'--config','Release','--parallel','2'],check=True)
suffix = '.exe' if windows else ''
exe = build / ('Release' if windows else '') / ('xen-infer'+suffix)
out = root / 'src-tauri' / 'binaries' / ('xen-infer-'+target+suffix)
out.parent.mkdir(exist_ok=True)
shutil.copy2(exe,out)
if mac:
    subprocess.run(['lipo',str(out),'-verify_arch',arch],check=True)
    subprocess.run(['codesign','--force','--sign','-',str(out)],check=True)
for src, name in [('ncnn.LICENSE','ncnn'), ('rife/LICENSE','RIFE'), ('weights/esr.LICENSE','Real-ESRGAN')]:
    shutil.copyfile(root/'neural'/src,resources/(name+'-LICENSE.txt'))
print('Built',out)
