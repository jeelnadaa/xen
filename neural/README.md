# Local neural playback

The desktop app starts a persistent ncnn process with one or both networks. Xen sends raw frames over local pipes. No video is uploaded for inference. The player tries a hardware Vulkan device first, uses MoltenVK on macOS, and can restart the worker in CPU mode. Model installation requires access to this repository on GitHub. Rust checks each file's length and SHA-256 before installation and on worker startup.

- [RIFE v4.6](https://github.com/nihui/rife-ncnn-vulkan/tree/a7532fc3f9f8f008cd6eecd6f2ffe2a9698e0cf7/models/rife-v4.6) supplies the unmodified flownet graph and weights. The warp layer and two compute shaders in `rife/` come from the same revision, adapted for current ncnn packing. See the [MIT license](rife/LICENSE).
- [Real-ESRGAN AnimeVideo-v3](https://github.com/xinntao/Real-ESRGAN/releases/tag/v0.2.5.0) supplies the unmodified 2× graph and weights from `realesrgan-ncnn-vulkan-20220424-ubuntu.zip` (SHA-256 `e5aa6eb131234b87c0c51f82b89390f5e3e642b7b70f2b9bbe95b6a285a40c96`). See the [BSD license](weights/esr.LICENSE).
- [ncnn](https://github.com/Tencent/ncnn/releases/tag/20261020) and [MoltenVK](https://github.com/KhronosGroup/MoltenVK/releases/tag/v1.4.2) SDK downloads are pinned in `scripts/neural.py`. The script packages license notices alongside the worker resources.

Keep published model filenames immutable for older clients. A replacement needs new names and matching graph bindings, dimensions and digests in the worker and Rust registry. RIFE motion reconstruction reads graph outputs 327 and 332 specifically from the pinned graph. Run the [build and inference tests](../BUILD.md) when changing either network.
