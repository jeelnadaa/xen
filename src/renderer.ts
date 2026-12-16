import { adapter } from './models'
import { cpuModels } from './cpu-models'
// Two source frames are kept at decode resolution. Only the output surface is upscaled.
export type Source = HTMLVideoElement | HTMLCanvasElement
export type FrameSize = { width: number; height: number }
export type Prediction = {
  image: ImageData
  input?: ImageData
  motion?: { hi: ImageData; lo: ImageData; mask: Uint8Array<ArrayBuffer> }
}
export interface Renderer {
  path: string
  upload: (source: Source, prediction?: Prediction) => void
  draw: (mix: number, strength: number) => void
  close: () => void
}
export const presets = ['Bilinear', 'Bicubic', 'Sharp', 'Pixel art']
export function outputSize(input: FrameSize, target: string) {
  const { width, height } = input
  const factor =
    target === 'Display'
      ? Math.min((innerWidth * devicePixelRatio) / width, (innerHeight * devicePixelRatio) / height)
      : parseInt(target)
  const scale = Math.max(
    1,
    Math.min(factor, 3840 / Math.max(width, height), 2160 / Math.min(width, height)),
  )
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

const vertex = `#version 300 es
out vec2 uv;
void main(){
 vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 uv=vec2(p.x,1.-p.y);
 gl_Position=vec4(p*2.-1.,0.,1.);
}`

const fragment = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D previousFrame;
uniform sampler2D currentFrame;
uniform vec2 size;
uniform float blend;
uniform float sharpness;
uniform int kernel;
uniform bool spatial;
uniform bool temporal;
uniform highp sampler2D scales;
uniform highp sampler2D phases;
uniform sampler2D enhanced;
uniform sampler2D reduced;
uniform highp sampler2D flowHigh;
uniform highp sampler2D flowLow;
uniform highp sampler2D occlusion;
uniform int detail;
float predict(sampler2D weights,vec2 features){
 return texelFetch(weights,ivec2(clamp(features,0.,1.)*127.+.5),0).r;
}
float luma(vec3 c){return dot(c,vec3(.25,.5,.25));}

// Catmull-Rom with the middle two weights combined by bilinear sampling.
vec3 cubic(sampler2D img){
 vec2 pixel=uv*size-.5, base=floor(pixel), f=pixel-base;
 vec2 w0=f*(-.5+f*(1.-.5*f));
 vec2 w1=1.+f*f*(-2.5+1.5*f);
 vec2 w2=f*(.5+f*(2.-1.5*f));
 vec2 w3=f*f*(-.5+.5*f);
 vec2 mid=w1+w2;
 vec2 p0=(base-.5)/size, p1=(base+.5+w2/mid)/size, p2=(base+2.5)/size;
 vec3 x=vec3(p0.x,p1.x,p2.x), y=vec3(p0.y,p1.y,p2.y);
 vec3 wx=vec3(w0.x,mid.x,w3.x), wy=vec3(w0.y,mid.y,w3.y);
 vec3 sum=vec3(0.);
 for(int j=0;j<3;j++)for(int i=0;i<3;i++)
  sum+=texture(img,vec2(x[i],y[j])).rgb*wx[i]*wy[j];
 return clamp(sum,0.,1.);
}
vec3 sampleFrame(sampler2D img){
 if(kernel==1)return cubic(img);
 vec3 c=texture(img,uv).rgb;
 if(spatial){
  vec2 dx=vec2(1./size.x,0.),dy=vec2(0.,1./size.y);
  float a=luma(texture(img,uv-dx).rgb),b=luma(texture(img,uv+dx).rgb);
  float d=luma(texture(img,uv-dy).rgb),e=luma(texture(img,uv+dy).rgb);
  float value=predict(scales,vec2(.5+luma(c)-.25*(a+b+d+e),max(abs(a-b),abs(d-e))));
  return clamp(c+.5*(value-.5),0.,1.);
 }
 if(kernel==2){
  vec2 dx=vec2(1./size.x,0.), dy=vec2(0.,1./size.y);
  vec3 avg=.25*(texture(img,uv-dx).rgb+texture(img,uv+dx).rgb+texture(img,uv-dy).rgb+texture(img,uv+dy).rgb);
  return clamp(c+sharpness*clamp(c-avg,-.16,.16),0.,1.);
 }
 return c;
}
void main(){
 vec3 rgb;
 if(blend<=0.) rgb=sampleFrame(previousFrame);
 else if(blend>=1.) rgb=sampleFrame(currentFrame);
 else {
  vec3 a=sampleFrame(previousFrame), b=sampleFrame(currentFrame);
  float t=temporal?predict(phases,vec2(blend,abs(luma(a)-luma(b)))):blend;
  rgb=mix(a,b,t);
 }
 if(detail!=0 && blend>=1.){
   vec3 sr=texture(enhanced,uv).rgb;
   // Keep the source's fine texture when inference had to run at reduced size.
   if(detail==3){
     vec2 grid=vec2(textureSize(flowHigh,0));
     vec4 offsets=(texture(flowHigh,uv)*65280.+texture(flowLow,uv)*255.-32768.)/(64.*grid.xyxy);
     vec3 warped=mix(texture(currentFrame,uv+offsets.zw).rgb,texture(previousFrame,uv+offsets.xy).rgb,texture(occlusion,uv).r);
     rgb=mix(warped,sr,.15);
   }else rgb=detail==1?sr:clamp(rgb+sr-texture(reduced,uv).rgb,0.,1.);
 }
 color=vec4(rgb,1.);
}`

export function shaderRenderer(
  canvas: HTMLCanvasElement,
  input: FrameSize,
  preset: string,
  temporal?: Uint8Array,
  spatial?: Uint8Array,
): Renderer {
  const gl = canvas.getContext('webgl2', {
    powerPreference: 'high-performance',
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
  })
  if (
    !gl ||
    Math.max(input.width, input.height, canvas.width, canvas.height) >
      gl.getParameter(gl.MAX_TEXTURE_SIZE)
  )
    throw Error('WebGL unavailable')
  const program = gl.createProgram()!
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(kind)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('Shader compilation failed')
  gl.useProgram(program)
  gl.viewport(0, 0, canvas.width, canvas.height)
  const uniform = (name: string) => gl.getUniformLocation(program, name)
  gl.uniform2f(uniform('size'), input.width, input.height)
  gl.uniform1i(uniform('kernel'), presets.indexOf(preset))
  const device = adapter(gl)
  const sharpness = uniform('sharpness')
  const mix = uniform('blend'),
    prev = uniform('previousFrame'),
    next = uniform('currentFrame')
  const filter = preset === 'Pixel art' ? gl.NEAREST : gl.LINEAR
  const textures = [0, 1].map((i) => {
    const tex = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + i)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, input.width, input.height)
    return tex
  })
  const bindModel = (data: Uint8Array | undefined, slot: number, flag: string, sampler: string) => {
    gl.uniform1i(uniform(flag), data ? 1 : 0)
    if (!data) return
    const tex = gl.createTexture()
    textures.push(tex)
    gl.activeTexture(gl.TEXTURE0 + slot)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 128, 128, 0, gl.RED, gl.UNSIGNED_BYTE, data)
    gl.uniform1i(uniform(sampler), slot)
  }
  bindModel(temporal, 2, 'temporal', 'phases')
  bindModel(spatial, 3, 'spatial', 'scales')
  const detail = uniform('detail')
  function uploadPrediction(
    unit: number,
    location: string,
    data: ImageData,
    mask?: Uint8Array<ArrayBuffer>,
  ) {
    if (!gl) return
    gl.activeTexture(gl.TEXTURE0 + unit)
    let texture = extras[unit]
    if (!texture) {
      texture = gl.createTexture()!
      extras[unit] = texture
      textures.push(texture)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.uniform1i(uniform(location), unit)
    }
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      mask ? gl.R8 : gl.RGBA,
      data.width,
      data.height,
      0,
      mask ? gl.RED : gl.RGBA,
      gl.UNSIGNED_BYTE,
      mask || data.data,
    )
  }
  const extras: Record<number, WebGLTexture> = {}
  if (gl.getError() !== gl.NO_ERROR) throw Error('Failed to allocate frame textures')
  let index = 0
  return {
    path: (device.software ? 'CPU' : device.unknown ? 'Device unknown' : 'GPU') + ' · WebGL 2',
    upload(source, prediction) {
      gl.uniform1i(detail, prediction ? (prediction.motion ? 3 : prediction.input ? 2 : 1) : 0)
      if (prediction) {
        uploadPrediction(4, 'enhanced', prediction.image)
        if (prediction.motion) {
          const { hi, lo, mask } = prediction.motion
          uploadPrediction(6, 'flowHigh', hi)
          uploadPrediction(7, 'flowLow', lo)
          uploadPrediction(8, 'occlusion', hi, mask)
        }
        if (prediction.input) uploadPrediction(5, 'reduced', prediction.input)
      }
      index = 1 - index
      gl.activeTexture(gl.TEXTURE0 + index)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source)
      gl.uniform1i(prev, 1 - index)
      gl.uniform1i(next, index)
    },
    draw(value, strength) {
      gl.uniform1f(sharpness, strength / 50)
      gl.uniform1f(mix, value)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    close() {
      textures.forEach((t) => gl.deleteTexture(t))
      gl.deleteProgram(program)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}

// Canvas also works for cross-origin videos when the browser disallows reading their pixels.
export function canvasRenderer(
  canvas: HTMLCanvasElement,
  input: FrameSize,
  preset: string,
  temporal?: Uint8Array,
  spatial?: Uint8Array,
): Renderer {
  if (temporal || spatial) return cpuModels(canvas, input, preset, temporal, spatial)
  const ctx = canvas.getContext('2d', { alpha: false })!
  let current: HTMLCanvasElement | undefined
  const frames = [0, 1].map(() => {
    const frame = document.createElement('canvas')
    Object.assign(frame, input)
    return frame.getContext('2d', { alpha: false })!
  })
  ctx.imageSmoothingEnabled = preset !== 'Pixel art'
  ctx.imageSmoothingQuality = preset === 'Bilinear' ? 'low' : 'high'
  return {
    path: 'CPU fallback · Canvas 2D',
    upload(source, prediction) {
      frames.reverse()
      frames[1].drawImage(source, 0, 0, input.width, input.height)
      if (prediction) {
        const src = document.createElement('canvas')
        src.width = prediction.image.width
        src.height = prediction.image.height
        src.getContext('2d')!.putImageData(prediction.image, 0, 0)
        frames[1].drawImage(src, 0, 0, input.width, input.height)
        current = src
      } else current = undefined
    },
    draw(value) {
      ctx.globalAlpha = 1
      if (value < 1) ctx.drawImage(frames[0].canvas, 0, 0, canvas.width, canvas.height)
      if (value > 0) {
        ctx.globalAlpha = value
        ctx.drawImage(current || frames[1].canvas, 0, 0, canvas.width, canvas.height)
      }
    },
    close() {
      for (const f of frames) f.canvas.width = 0
    },
  }
}
