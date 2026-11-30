import * as THREE from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'

export async function exportSceneToGlb(sceneOrObject: THREE.Object3D, filename: string = 'fpv-drone.glb'): Promise<void> {
  const exporter = new GLTFExporter()

  return new Promise((resolve, reject) => {
    // Clone or filter out helper objects / ghosts if desired, or export clean assembly
    const exportGroup = new THREE.Group()

    sceneOrObject.children.forEach(child => {
      // Exclude ground plane, grid, lights, and ghost wireframes from the CAD/3D GLB export
      if (
        child.name !== 'ghosts' &&
        child.name !== 'ground' &&
        child.name !== 'grid' &&
        !(child as any).isLight
      ) {
        exportGroup.add(child.clone(true))
      }
    })

    exporter.parse(
      exportGroup,
      gltf => {
        try {
          const blob = new Blob([gltf as ArrayBuffer], { type: 'model/gltf-binary' })
          const url = URL.createObjectURL(blob)
          const link = document.createElement('a')
          link.href = url
          link.download = filename
          document.body.appendChild(link)
          link.click()
          document.body.removeChild(link)
          URL.revokeObjectURL(url)
          resolve()
        } catch (err) {
          reject(err)
        }
      },
      error => {
        reject(error)
      },
      {
        binary: true,
        onlyVisible: true,
      }
    )
  })
}
