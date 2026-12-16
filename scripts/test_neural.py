"""Exercise the actual model graphs and the persistent raw-frame protocol."""
from pathlib import Path
import os
import struct
import subprocess
import sys
import time

root = Path(__file__).resolve().parent.parent
target = os.environ.get('XEN_TARGET') or subprocess.check_output(
    ['rustc','-vV'],text=True).split('host: ')[1].splitlines()[0]
exe = root/'src-tauri/binaries'/('xen-infer-'+target+('.exe' if sys.platform=='win32' else ''))
if os.environ.get('XEN_TEST_WORKER'):
    exe = Path(os.environ['XEN_TEST_WORKER']).resolve(strict=True)
models = root / 'neural/weights'
w,h=128,96

def frame(shift):
    data=bytearray()
    for y in range(h):
        for x in range(w):
            bright=26+shift<=x<70+shift and 15<y<80
            data.extend((235,165,40,255) if bright else (12,23,40,255))
    return bytes(data)

def run(flags,mode,repeat=2):
    first,last=frame(0),frame(12)
    data=struct.pack('<II',w,h)+(first if flags&1 else b'')+last
    args=[str(exe),str(flags),mode]
    if sys.platform=='darwin' and mode=='gpu':
        args.append(str(root/'src-tauri/resources/libMoltenVK.dylib'))
    start=time.monotonic()
    p=subprocess.run(args,input=data*repeat,stdout=subprocess.PIPE,cwd=models,timeout=100)
    if mode=='gpu' and p.returncode==2:
        print('No hardware Vulkan device')
        return None
    p.check_returncode()
    scale=2 if flags&2 else 1
    size=w*h*scale*scale*4
    end=1+size*(2 if flags&3==3 else 1)
    stride=end+(w*h*9 if flags&8 else 0)
    assert len(p.stdout)==stride*repeat
    for j in range(repeat):
        output=p.stdout[j*stride:(j+1)*stride]
        assert output[0]==int(mode=='gpu')
        pixels=output[1:end]
        if flags&8:
            motion=output[end:]
            assert len(motion)==9*w*h
            assert max(motion[:4*w*h])>128 and min(motion[:4*w*h])<128
            assert any(0<a<255 for a in motion[8*w*h:])
        assert min(pixels[3::4])==255
        for block in range(0,len(pixels),size):
            image=pixels[block:block+size]
            red=image[0::4]
            assert min(red)<50 and max(red)>190
            assert image[(h*scale//2*w*scale+50*scale)*4] > 200
            if flags&1 and block==0:
                # A translation should put the leading edge between both originals.
                row=red[(h*scale//2)*w*scale:][:w*scale]
                edge=next(i for i,pixel in enumerate(row) if pixel>150)/scale
                print('Midpoint left edge',edge)
                assert 26<edge<38
            else:
                # Model output differs from pixel replication.
                assert any(55<v<200 for v in red)
    print('Passed',mode,flags,'in',round(time.monotonic()-start,3),'seconds')
    return pixels

for flags in [1,2,3,9,11]:
    cpu=run(flags,'cpu')
    if '--gpu' in sys.argv:
        gpu=run(flags,'gpu')
        if gpu is not None:
            diff=sum(abs(a-b) for a,b in zip(cpu,gpu))/len(cpu)
            print('Mean absolute difference',diff)
            assert diff<8
