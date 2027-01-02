import * as T from 'three';
import { PET_MARK } from './fade';

/**
 * Sharp pictures for a tablet or phone that cannot shade every pixel of its screen.
 *
 * The town is drawn into a smaller picture, then enlarged to the full screen in one cheap pass. Plain stretching
 * (what the browser does with a small canvas) smears every edge over several screen pixels. This pass rebuilds the
 * picture with a Catmull-Rom curve through the 4x4 nearest pixels, adds a touch of sharpening, and clamps the result
 * to the 2x2 pixels it lies between, so edges come out crisp without bright or dark halos.
 *
 * Tablets and phones draw without multisampling, so every slanting edge is a staircase, and enlarging and sharpening
 * a staircase only makes it plainer (a school computer at 1368 of 1920 looked blurred and rough at once). Where the
 * 2x2 pixels differ sharply this pass reads along the edge instead, in the manner of FXAA, and smooths the steps;
 * the stones, leaves and plaster between edges keep the sharpened curve.
 *
 * The pet itself need not share the town's lower sharpness: it covers a few hundredths of the screen. With
 * sharpLayer set and sharp on, the town is drawn without it, the enlarging pass also writes the town's depth to the
 * screen, and then the pet alone is drawn at the screen's own sharpness, hidden where the town stands in front of it.
 *
 * The smaller picture holds exactly what the screen would: tone-mapped and sRGB-encoded by the same shaders. Three.js
 * applies its screen output (ACES and sRGB) to a render target only when that target is marked as an XR target, so
 * this one is; its storage is plain RGBA8, so the encoding happens once, in the shader, as on screen. No program is
 * built anew for it, and the colours are unchanged.
 */
export class Upscaler {
  readonly target:T.WebGLRenderTarget;
  private readonly quad:T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
  private readonly quadScene=new T.Scene();
  private readonly sharpScene=new T.Scene();
  sharpPet?:T.Object3D;
  sharpSky?:T.Object3D;
  private readonly quadCamera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  /** Whether the last fit asked for a smaller picture at all; at full size the town is drawn straight to the screen. */
  active=false;
  /** The layer drawn at the screen's sharpness after the enlarged town, and whether to do so this frame. */
  sharpLayer?:number;
  sharp=false;
  /** Where on the screen the sharp pass can touch at all, in the renderer's own pixels from the lower left; none: everywhere. */
  sharpBox:T.Vector4|null=null;

  constructor(private readonly renderer:T.WebGLRenderer) {
    // The main pass has already updated the world matrices, including the pet.
    this.sharpScene.matrixWorldAutoUpdate=false;
    this.target=new T.WebGLRenderTarget(1,1,{
      // The stencil holds the weave things fade through (fade.ts).
      type:T.UnsignedByteType,depthBuffer:true,stencilBuffer:true,generateMipmaps:false,
      minFilter:T.LinearFilter,magFilter:T.LinearFilter,colorSpace:T.SRGBColorSpace,
    });
    this.target.texture.internalFormat='RGBA8';
    this.target.depthTexture=new T.DepthTexture(1,1,T.UnsignedInt248Type,undefined,undefined,undefined,undefined,undefined,undefined,T.DepthStencilFormat);
    (this.target as T.WebGLRenderTarget&{isXRRenderTarget:boolean}).isXRRenderTarget=true;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
    const material=new T.ShaderMaterial({
      glslVersion:T.GLSL3,depthTest:true,depthWrite:true,depthFunc:T.AlwaysDepth,toneMapped:false,
      uniforms:{depthSource:{value:this.target.depthTexture},source:{value:this.target.texture},sourceSize:{value:new T.Vector2(1,1)},sharpen:{value:1},edges:{value:1}},
      vertexShader:`
        out vec2 at;
        void main(){ at=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader:`
        precision highp float;
        uniform sampler2D source; uniform highp sampler2D depthSource; uniform vec2 sourceSize; uniform float sharpen, edges;
        float luma(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
        in vec2 at; layout(location=0) out highp vec4 colour;
        // Catmull-Rom through the 4x4 nearest pixels, in five filtered reads (the bilinear filter does the rest).
        vec3 curve(vec2 uv){
          vec2 pos=uv*sourceSize, c1=floor(pos-.5)+.5, f=pos-c1;
          vec2 w0=f*(-.5+f*(1.-.5*f)), w1=1.+f*f*(-2.5+1.5*f), w2=f*(.5+f*(2.-1.5*f)), w3=f*f*(-.5+.5*f);
          vec2 w12=w1+w2, c12=(c1+w2/w12)/sourceSize, c0=(c1-1.)/sourceSize, c3=(c1+2.)/sourceSize;
          vec3 sum=textureLod(source,vec2(c12.x,c0.y),0.).rgb*(w12.x*w0.y)
            +textureLod(source,vec2(c0.x,c12.y),0.).rgb*(w0.x*w12.y)
            +textureLod(source,c12,0.).rgb*(w12.x*w12.y)
            +textureLod(source,vec2(c3.x,c12.y),0.).rgb*(w3.x*w12.y)
            +textureLod(source,vec2(c12.x,c3.y),0.).rgb*(w12.x*w3.y);
          return sum/(w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y);
        }
        void main(){
          ivec2 last=ivec2(sourceSize)-1, near=clamp(ivec2(floor(at*sourceSize-.5)),ivec2(0),last);
          vec3 a=texelFetch(source,near,0).rgb, b=texelFetch(source,min(near+ivec2(1,0),last),0).rgb;
          vec3 c=texelFetch(source,min(near+ivec2(0,1),last),0).rgb, d=texelFetch(source,min(near+ivec2(1,1),last),0).rgb;
          float la=luma(a), lb=luma(b), lc=luma(c), ld=luma(d);
          float lowest=min(min(la,lb),min(lc,ld)), highest=max(max(la,lb),max(lc,ld)), range=highest-lowest;
          float edge=edges*smoothstep(.5,1.,range/max(.07,highest*.16));
          // At full edge weight the filter below replaces the entire
          // sharpened colour. Skip the six redundant samples. The target
          // has no mipmaps, so use explicit level 0 inside this branch.
          vec3 result=vec3(0.);
          if(edge<1.){
            vec3 smooth_=curve(at), plain=textureLod(source,at,0.).rgb;
            vec3 sharp=smooth_+(smooth_-plain)*sharpen;
            result=clamp(sharp,min(min(a,b),min(c,d)),max(max(a,b),max(c,d)));
          }
          if(edge>0.){
            // Along the edge: across it the 2x2 pixels change most, so their differences point the other way.
            vec2 dir=vec2((lc+ld)-(la+lb),(la+lc)-(lb+ld));
            dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+max((la+lb+lc+ld)*.03125,1./128.)),-4.,4.)/sourceSize;
            vec3 near_=.5*(textureLod(source,at-dir/6.,0.).rgb+textureLod(source,at+dir/6.,0.).rgb);
            vec3 wide=near_*.5+.25*(textureLod(source,at-dir*.5,0.).rgb+textureLod(source,at+dir*.5,0.).rgb);
            float lw=luma(wide);
            result=mix(result,lw<lowest||lw>highest?near_:wide,edge);
          }
          colour=vec4(result,1.);
          // The town's depth, nearest picture pixel, so the sharp pet drawn next is hidden behind what stands before it.
          gl_FragDepth=texelFetch(depthSource,clamp(ivec2(at*sourceSize),ivec2(0),last),0).r;
        }`,
    });
    this.quad=new T.Mesh(geometry,material);
    this.quad.frustumCulled=false;
    this.quadScene.add(this.quad);
  }
  /** The smaller picture's size. Equal to the screen's, or nearly, means no enlarging. */
  setSize(width:number,height:number,screenWidth:number,screenHeight:number) {
    const wasActive=this.active;
    this.active=width*height<screenWidth*screenHeight*.97;
    if(wasActive&&!this.active)this.target.setSize(1,1);
    if(!this.active)return;
    if(this.target.width!==width||this.target.height!==height)this.target.setSize(width,height);
    this.quad.material.uniforms.sourceSize.value.set(width,height);
  }
  /** Draw the scene to the screen, through the smaller picture when one is in use. */
  render(scene:T.Object3D,camera:T.Camera) {
    const renderer=this.renderer;
    if(!this.active){renderer.render(scene,camera);return;}
    const previous=renderer.getRenderTarget(),autoReset=renderer.info.autoReset,mask=camera.layers.mask;
    const sharp=this.sharp&&this.sharpLayer!==undefined;
    if(sharp)camera.layers.disable(this.sharpLayer!);
    // The clouds and flames laid over the sharp pet (view.ts) are drawn only on pixels that carry its mark. In the
    // smaller picture they belong everywhere, so there every pixel starts out marked.
    const stencil=renderer.state.buffers.stencil;
    stencil.setClear(PET_MARK);
    try{
      renderer.setRenderTarget(this.target);
      renderer.render(scene,camera);
    }finally{camera.layers.mask=mask;stencil.setClear(0);}
    // Keep the town's draw counts for the readout instead of the one triangle that follows.
    renderer.info.autoReset=false;
    const autoClear=renderer.autoClear;
    try{
      renderer.setRenderTarget(null);
      renderer.render(this.quadScene,this.quadCamera);
      if(sharp){
        // A colour background is cleared to whatever autoClear says; the town is already on the screen.
        const town=scene as T.Scene,overlay=this.sharpScene;
        overlay.fog=town.fog;
        overlay.environment=town.environment;
        // Borrow the existing roots without reparenting them. Traversing the whole
        // island and updating its matrices twice is costly on a school computer.
        for(const child of town.children){
          if(child===this.sharpPet||child===this.sharpSky||child instanceof T.Light)overlay.children.push(child);
        }
        renderer.autoClear=false;
        camera.layers.set(this.sharpLayer!);
        const box=this.sharpBox;
        if(box){renderer.setScissor(box);renderer.setScissorTest(true);}
        try{renderer.render(overlay,camera);}finally{overlay.children.length=0;if(box)renderer.setScissorTest(false);}
      }
    }finally{
      camera.layers.mask=mask;
      renderer.autoClear=autoClear;
      renderer.info.autoReset=autoReset;
      renderer.setRenderTarget(previous);
    }
  }
  /** Build the enlarging program while the loading card is up. */
  compile() {
    this.renderer.compile(this.quadScene,this.quadCamera);
  }
  dispose() {
    this.target.depthTexture?.dispose();this.target.dispose();this.quad.geometry.dispose();this.quad.material.dispose();
  }
}
