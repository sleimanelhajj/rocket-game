import type { Node, NodeMaterial } from 'three/webgpu';

/**
 * Sets an emissive node on any node material. three's NodeMaterial.setupLighting() reads `emissiveNode` for every
 * node material (unlit ones included), but the type definitions only declare it on lit materials.
 * Emissive output is what the bloom pass sees (post-processing.ts), so use this for anything that should glow.
 */
export function setEmissiveNode(material: NodeMaterial, node: Node): void {
  (material as NodeMaterial & { emissiveNode: Node | null }).emissiveNode = node;
}
