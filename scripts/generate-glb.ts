import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Polyfill FileReader for Node environment
if (typeof (globalThis as any).FileReader === 'undefined') {
  ;(globalThis as any).FileReader = class FileReader {
    onloadend: any = null
    result: any = null
    readAsArrayBuffer(blob: Blob) {
      blob.arrayBuffer().then(buf => {
        this.result = buf
        if (this.onloadend) this.onloadend()
      })
    }
  }
}

import * as THREE from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { generateDroneSpec } from '../src/drone-spec.ts'
import { buildProceduralDrone } from '../src/procedural-drone.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const outDir = path.resolve(__dirname, '../public')
if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true })
}

async function run() {
  console.log('Starting GLB export...')
  const spec = generateDroneSpec()
  console.log('Spec generated, building drone...')
  const drone = buildProceduralDrone(spec)
  console.log('Drone built, preparing GLTFExporter...')

  // In headless node, materials with null/empty image textures cannot be encoded by GLTFExporter
  drone.root.traverse(child => {
    const mesh = child as THREE.Mesh
    if (mesh.isMesh) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach(m => {
          if ((m as any).map && !(m as any).map.image) {
            ;(m as any).map = null
          }
        })
      } else if (mesh.material) {
        if ((mesh.material as any).map && !(mesh.material as any).map.image) {
          ;(mesh.material as any).map = null
        }
      }
    }
  })

  // Remove ghosts for clean 3D CAD/model export
  const ghosts = drone.root.getObjectByName('ghosts')
  if (ghosts) drone.root.remove(ghosts)

  const exporter = new GLTFExporter()
  const gltf = await exporter.parseAsync(drone.root, { binary: true })
  const buffer = Buffer.from(gltf as ArrayBuffer)
  const outPath = path.join(outDir, 'fpv-drone-model.glb')
  const rootPath = path.resolve(__dirname, '../fpv-drone-model.glb')
  fs.writeFileSync(outPath, buffer)
  fs.writeFileSync(rootPath, buffer)
  console.log(`Exported GLB successfully: ${outPath} (${(buffer.length / 1024).toFixed(1)} KB)`)
  console.log(`Exported GLB successfully: ${rootPath}`)
}

run().catch(err => {
  console.error('Fatal error:', err)
  process.exit(1)
})
