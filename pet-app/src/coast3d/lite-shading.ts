import { ShaderChunk } from 'three';

/**
 * The same town, lit for a weak graphics card: an older iPad, or a school computer without a card of its own.
 * Most of a picture's time there goes to working out light for each pixel, so COAST_LITE swaps the costly sums
 * (17 shadow readings, full reflections, two blurred mirrors) for close, cheap ones. Shapes and paint stay the same.
 *
 * Three.js resolves these chunks when a program is built, and a program only takes the light path if its drawing
 * context defines COAST_LITE: the pet's room and every other canvas are untouched.
 */
let patched=false;
function patch() {
  if(patched)return;
  patched=true;
  const chunks=ShaderChunk as Record<string,string>;
  const edit=(chunk:string,from:string,to:string)=>{
    if(!chunks[chunk]?.includes(from)){console.warn('[moonbay lite] Three.js changed',chunk);return;}
    chunks[chunk]=chunks[chunk].replace(from,()=>to);
  };
  // Four neighbouring readings, weighed by distance: a smooth edge for a quarter of the price.
  edit('shadowmap_pars_fragment','#if defined( SHADOWMAP_TYPE_PCF )\n',`#ifdef COAST_LITE

			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
			vec2 f = fract( shadowCoord.xy * shadowMapSize + 0.5 );
			vec2 at = shadowCoord.xy - f * texelSize;
			shadow = mix(
				mix( texture2DCompare( shadowMap, at, shadowCoord.z ), texture2DCompare( shadowMap, at + vec2( texelSize.x, 0.0 ), shadowCoord.z ), f.x ),
				mix( texture2DCompare( shadowMap, at + vec2( 0.0, texelSize.y ), shadowCoord.z ), texture2DCompare( shadowMap, at + texelSize, shadowCoord.z ), f.x ),
				f.y );

		#elif defined( SHADOWMAP_TYPE_PCF )
`);
  edit('lights_physical_fragment','vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );\nfloat geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );',`#ifdef COAST_LITE
float geometryRoughness = 0.0;
#else
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
#endif`);
  // Sunlight: the usual matt part, and a highlight that leaves out the grazing-angle terms.
  edit('lights_physical_pars_fragment','#define RE_Direct				RE_Direct_Physical',`#ifdef COAST_LITE

void RE_Direct_Lite( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {

	vec3 irradiance = saturate( dot( geometryNormal, directLight.direction ) ) * RECIPROCAL_PI * directLight.color;
	reflectedLight.directDiffuse += irradiance * material.diffuseColor;
	// Ground, plaster, timber and stone are rough: their highlight is a broad haze of about 2 % of the light, not seen
	// beside the colour. Only smooth and wet surfaces (puddles, glass, brass) work it out.
	if ( material.roughness < 0.6 ) {
		vec3 halfDir = normalize( directLight.direction + geometryViewDir );
		float dotNH = saturate( dot( geometryNormal, halfDir ) ), dotLH = saturate( dot( directLight.direction, halfDir ) );
		float a = material.roughness * material.roughness, a2 = a * a, d = dotNH * dotNH * ( a2 - 1.0 ) + 1.00001;
		reflectedLight.directSpecular += irradiance * material.specularColor * min( 40.0, a2 / ( d * d * max( 0.1, dotLH * dotLH ) * ( a * 4.0 + 2.0 ) ) );
	}

}

void RE_IndirectSpecular_Lite( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {

	#ifdef USE_ENVMAP
		reflectedLight.indirectSpecular += radiance * EnvironmentBRDF( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.roughness );
	#endif

}

#define RE_Direct				RE_Direct_Lite
#else
#define RE_Direct				RE_Direct_Physical
#endif`);
  edit('lights_physical_pars_fragment','#define RE_IndirectSpecular		RE_IndirectSpecular_Physical',`#ifdef COAST_LITE
#define RE_IndirectSpecular		RE_IndirectSpecular_Lite
#else
#define RE_IndirectSpecular		RE_IndirectSpecular_Physical
#endif`);
  edit('lights_fragment_maps',"#if defined( USE_ENVMAP ) && defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV )","#if defined( USE_ENVMAP ) && defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV ) && ! defined( COAST_LITE )");
  // One blurred mirror instead of two blended ones.
  edit('cube_uv_reflection_fragment','float mipF = fract( mip );',`#ifdef COAST_LITE
			return vec4( bilinearCubeUV( envMap, sampleDir, floor( mip + 0.5 ) ), 1.0 );
		#endif

		float mipF = fract( mip );`);
}

/** Every program built in this drawing context from now on takes the light path. */
export function useLiteShading(gl:WebGLRenderingContext|WebGL2RenderingContext) {
  patch();
  const send=gl.shaderSource.bind(gl);
  gl.shaderSource=(shader,source)=>send(shader,source.replace(/^(#version[^\n]*\n)?/,'$1#define COAST_LITE\n'));
}
