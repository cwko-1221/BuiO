import assert from 'node:assert/strict';
import sharp from 'sharp';

// Copy all geometry, skinning and animation data. Resize only embedded textures.
export async function packEmbeddedGlb(source, { baseSize=768, mapSize=384 }={}) {
  assert.equal(source.toString('ascii',0,4),'glTF');
  assert.equal(source.readUInt32LE(4),2);
  const jsonEnd=20+source.readUInt32LE(12);
  const gltf=JSON.parse(source.subarray(20,jsonEnd));
  assert.equal(gltf.buffers.length,1);
  assert.ok(!gltf.buffers[0].uri && gltf.images.every(image=>Number.isInteger(image.bufferView)));
  assert.ok(gltf.materials.every(material=>!material.alphaMode || material.alphaMode==='OPAQUE'));
  const sourceData=source.subarray(jsonEnd+8);
  const chunks=[];
  let offset=0;
  for (const [i,view] of gltf.bufferViews.entries()) {
    assert.equal(view.buffer,0);
    const start=view.byteOffset??0;
    let bytes=sourceData.subarray(start,start+view.byteLength);
    const image=gltf.images.find(entry=>entry.bufferView===i);
    if(image){
      const baseColor=/basecolor/i.test(image.name);
      bytes=await sharp(bytes).resize(baseColor?baseSize:mapSize,undefined,{withoutEnlargement:true})
        .removeAlpha().jpeg({quality:baseColor?91:86,chromaSubsampling:'4:4:4'}).toBuffer();
      image.mimeType='image/jpeg';
    }
    view.byteOffset=offset;
    view.byteLength=bytes.length;
    const padding=(4-bytes.length%4)%4;
    chunks.push(bytes,Buffer.alloc(padding));
    offset+=bytes.length+padding;
  }
  gltf.buffers[0].byteLength=offset;
  const json=Buffer.from(JSON.stringify(gltf));
  const padded=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
  const header=Buffer.alloc(20);
  header.write('glTF');
  header.writeUInt32LE(2,4);
  header.writeUInt32LE(28+padded.length+offset,8);
  header.writeUInt32LE(padded.length,12);
  header.write('JSON',16);
  const bin=Buffer.alloc(8);
  bin.writeUInt32LE(offset);
  bin.write('BIN\0',4);
  return {gltf, bytes:Buffer.concat([header,padded,bin,...chunks])};
}
