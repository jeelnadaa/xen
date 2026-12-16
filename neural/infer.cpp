// Persistent ncnn worker. The parent authenticates both model files before launch.
// Each request contains little-endian width and height, followed by RGBA frames.
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstdint>
#include <string>
#include <vector>
#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#endif
#include "net.h"
#include "gpu.h"
#include "cpu.h"
#include "rife_ops.h"

DEFINE_LAYER_CREATOR(Warp)
using Bytes = std::vector<unsigned char>;

static bool load(ncnn::Net& net, int gpu, const std::string& file) {
    net.opt.num_threads = std::max(1, std::min(6, ncnn::get_cpu_count() - 1));
    net.opt.use_vulkan_compute = gpu >= 0;
    net.opt.use_fp16_storage = gpu >= 0;
    net.opt.use_fp16_packed = gpu >= 0;
    net.opt.use_fp16_arithmetic = false;
    if (gpu >= 0) net.set_vulkan_device(gpu);
    return net.load_param((file + ".param").c_str()) == 0 &&
           net.load_model((file + ".bin").c_str()) == 0;
}
static ncnn::Mat decode(const Bytes& pixels, int w, int h) {
    auto mat = ncnn::Mat::from_pixels(pixels.data(), ncnn::Mat::PIXEL_RGBA2RGB, w, h);
    const float norm[] = {1.f/255.f,1.f/255.f,1.f/255.f};
    if (!mat.empty()) mat.substract_mean_normalize(nullptr, norm);
    return mat;
}
static bool pack(ncnn::Mat& image, Bytes& dst, int w, int h) {
    if (image.empty() || image.w != w || image.h != h || image.c != 3) return false;
    const float norm[] = {255.f,255.f,255.f};
    image.substract_mean_normalize(nullptr,norm);
    dst.resize(size_t(w)*h*4);
    image.to_pixels(dst.data(),ncnn::Mat::PIXEL_RGB2RGBA);
    return true;
}
static bool interpolate(ncnn::Net& net, const ncnn::Mat& first, const ncnn::Mat& last, ncnn::Mat& mid, Bytes& vectors) {
    ncnn::Mat time(first.w,first.h,1);
    time.fill(.5f);
    auto ex = net.create_extractor();
    if(!vectors.empty())ex.set_light_mode(false);
    if(ex.input("in0",first) || ex.input("in1",last) ||
       ex.input("in2",time) || ex.extract("out0",mid) || mid.empty()
       || mid.w!=first.w || mid.h!=first.h || mid.c!=3)return false;
    if(vectors.empty())return true;
    // The pinned RIFE 4.6 graph's final bidirectional flow and occlusion mask.
    // Send fixed-point flow for reconstruction at the original video resolution.
    ncnn::Mat fields,mask;
    if(ex.extract("327",fields)||ex.extract("332",mask)||fields.c!=4||
       fields.w!=mid.w||fields.h!=mid.h||mask.w!=mid.w||mask.h!=mid.h)return false;
    const int count=mid.w*mid.h;
    for(int c=0;c<4;c++){
        const float* plane=fields.channel(c);
        for(int i=0;i<count;i++){
            int q=std::clamp(int(std::round(plane[i]*64.f))+32768,0,65535);
            vectors[4*i+c]=q>>8;
            vectors[4*count+4*i+c]=q&255;
        }
    }
    const float* alpha=mask.channel(0);
    for(int i=0;i<count;i++)vectors[8*count+i]=(unsigned char)std::clamp(int(alpha[i]*255+.5f),0,255);
    return true;
}
// An overlap on all sides preserves context across tile boundaries.
static bool upscale(ncnn::Net& net, const ncnn::Mat& src, Bytes& dst) {
    const int w=src.w, h=src.h, tile=256, margin=20;
    dst.resize(size_t(w)*h*16);
    Bytes pixels;
    for(int y=0;y<h;y+=tile) for(int x=0;x<w;x+=tile) {
        int x0=std::max(0,x-margin),y0=std::max(0,y-margin);
        int x1=std::min(w,x+tile+margin),y1=std::min(h,y+tile+margin);
        ncnn::Mat in,out;
        ncnn::copy_cut_border(src,in,y0,h-y1,x0,w-x1);
        auto ex=net.create_extractor();
        if(in.empty() || ex.input("data",in) || ex.extract("output",out) ||
           !pack(out,pixels,2*(x1-x0),2*(y1-y0))) return false;
        for(int row=0;row<2*std::min(tile,h-y);row++) {
            auto p=pixels.data()+4*((2*(y-y0)+row)*out.w+2*(x-x0));
            std::copy_n(p,8*std::min(tile,w-x),dst.data()+4*((2*y+row)*2*w+2*x));
        }
    }
    return true;
}
static bool read_frame(Bytes& data) {
    return fread(data.data(),1,data.size(),stdin)==data.size();
}
static bool send(const Bytes& data) {
    return fwrite(data.data(),1,data.size(),stdout)==data.size();
}
static int run(int flags,int gpu) {
    ncnn::Net rife,real;
    const bool flow=flags&1, scale=flags&2;
    if(flow) {
        rife.register_custom_layer("rife.Warp",Warp_layer_creator);
        if(!load(rife,gpu,"flownet")) return 3;
    }
    if(scale && !load(real,gpu,"realesr-animevideov3-x2")) return 4;
    uint32_t dims[2];
    Bytes input,midPixels,lastPixels,vectors;
    while(fread(dims,sizeof(uint32_t),2,stdin)==2) {
        if(!dims[0] || !dims[1] || dims[0]>1280 || dims[1]>1280 || dims[0]*dims[1]>1280*736) return 5;
        const int w=dims[0],h=dims[1];
        if(flow && ((w%32)||(h%32)))return 5;
        input.resize(size_t(w)*h*4);
        if(!read_frame(input))return 6;
        auto first=decode(input,w,h);
        if(first.empty())return 6;
        auto last=first;
        if(flow) {
            if(!read_frame(input))return 6;
            last=decode(input,w,h);
            ncnn::Mat mid;
            if(flags&8)vectors.resize(size_t(w)*h*9);
            if(last.empty() || !interpolate(rife,first,last,mid,vectors))return 7;
            if(!(scale?upscale(real,mid,midPixels):pack(mid,midPixels,w,h)))return 8;
        }
        if(scale && !upscale(real,last,lastPixels))return 9;
        if(fputc(gpu>=0?1:0,stdout)==EOF || !send(midPixels) || !send(lastPixels) || !send(vectors) || fflush(stdout))return 10;
    }
    return 0;
}
int main(int argc,char** argv) {
#ifdef _WIN32
    _setmode(_fileno(stdin),_O_BINARY);
    _setmode(_fileno(stdout),_O_BINARY);
#endif
    if(argc<3)return 1;
    int flags=std::atoi(argv[1]),gpu=-1;
    if(flags!=1 && flags!=2 && flags!=3 && flags!=9 && flags!=11)return 1;
    if(std::string(argv[2])=="gpu") {
        if(ncnn::create_gpu_instance(argc>3?argv[3]:nullptr)!=0)return 2;
        gpu=ncnn::get_default_gpu_index();
        if(gpu<0 || ncnn::get_gpu_info(gpu).type()==3)return 2;
        fprintf(stderr,"Vulkan: %s\n",ncnn::get_gpu_info(gpu).device_name());
    }
    int status=run(flags,gpu);
    if(gpu>=0)ncnn::destroy_gpu_instance();
    return status;
}
