import { sampleGround } from './ground-samples';

// No Three.js or scene objects in this worker. Transfer ownership of the arrays.
const samples = sampleGround();
self.postMessage(samples, { transfer: [samples.y.buffer, samples.edges.buffer, samples.blend.buffer] });
