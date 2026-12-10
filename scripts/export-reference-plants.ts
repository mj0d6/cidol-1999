import { mkdir, writeFile } from 'node:fs/promises';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { createReferencePlant, type ReferencePlantKind } from '../src/three/referencePlants';

// Three's GLTFExporter uses FileReader for binary buffers; Node provides Blob
// but not FileReader, so use a small server-side compatibility adapter.
class NodeFileReader {
  result: ArrayBuffer | string | null = null;
  onload: ((event: { target: NodeFileReader }) => void) | null = null;
  onloadend: ((event: { target: NodeFileReader }) => void) | null = null;
  onerror: ((event: { target: NodeFileReader }) => void) | null = null;
  private listeners = new Map<string, Array<(event: { target: NodeFileReader }) => void>>();
  addEventListener(type: string, listener: (event: { target: NodeFileReader }) => void) {
    const entries = this.listeners.get(type) ?? [];
    entries.push(listener);
    this.listeners.set(type, entries);
  }
  private emit(type: string) {
    const event = { target: this };
    if (type === 'load') this.onload?.(event);
    if (type === 'loadend') this.onloadend?.(event);
    if (type === 'error') this.onerror?.(event);
    for (const cb of this.listeners.get(type) ?? []) cb(event);
  }
  readAsArrayBuffer(blob: Blob) {
    void blob.arrayBuffer().then(buffer => {
      this.result = buffer;
      this.emit('load');
      this.emit('loadend');
    }).catch(() => this.emit('error'));
  }
  readAsDataURL(blob: Blob) {
    void blob.arrayBuffer().then(buffer => {
      this.result = `data:${blob.type || 'application/octet-stream'};base64,${Buffer.from(buffer).toString('base64')}`;
      this.emit('load');
      this.emit('loadend');
    }).catch(() => this.emit('error'));
  }
}
(globalThis as unknown as { FileReader: typeof NodeFileReader }).FileReader = NodeFileReader;
const exporter = new GLTFExporter();
const types: ReferencePlantKind[] = ['monstera', 'areca', 'bird-of-paradise'];
await mkdir('public/models', { recursive: true });
for (const kind of types) {
  const resources: Array<{ dispose: () => void }> = [];
  const { group } = createReferencePlant(kind, 1, 0.3, false, resources);
  const glb = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      group,
      result => {
        if (result instanceof ArrayBuffer) resolve(result);
        else reject(new Error(`Expected binary GLB for ${kind}`));
      },
      reject,
      { binary: true, onlyVisible: true, trs: false }
    );
  });
  await writeFile(`public/models/${kind}.glb`, Buffer.from(glb));
  console.log(`Exported ${kind}.glb (${Math.round(glb.byteLength / 1024)} KiB)`);
  for (const item of resources) item.dispose();
}
