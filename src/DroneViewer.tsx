import React, { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { DroneSpec } from './types.ts'
import { buildProceduralDrone, ProceduralDroneResult } from './procedural-drone.ts'

export interface DroneViewerProps {
  spec: DroneSpec
  spinning: boolean
  spinSpeed: number
  visibleParts: Record<string, boolean>
  ghostsVisible: boolean
  cameraPreset?: 'iso' | 'top' | 'front' | 'side'
  onHoverPart?: (part: string | null) => void
  onExportGlbReady?: (exporter: () => Promise<void>) => void
}

export const DroneViewer: React.FC<DroneViewerProps> = ({
  spec,
  spinning,
  spinSpeed,
  visibleParts,
  ghostsVisible,
  cameraPreset = 'iso',
  onHoverPart,
  onExportGlbReady,
}) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<THREE.Scene | null>(null)
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const controlsRef = useRef<OrbitControls | null>(null)
  const droneResultRef = useRef<ProceduralDroneResult | null>(null)
  const animFrameIdRef = useRef<number | null>(null)

  // Camera preset positions
  useEffect(() => {
    if (!cameraRef.current || !controlsRef.current) return
    const wb = spec.wheelbaseCm
    const cam = cameraRef.current
    const controls = controlsRef.current

    switch (cameraPreset) {
      case 'iso':
        cam.position.set(wb * 1.15, wb * 1.0, wb * 1.45)
        break
      case 'top':
        cam.position.set(0, wb * 2.2, 0.001)
        break
      case 'front':
        cam.position.set(wb * 2.0, wb * 0.4, 0)
        break
      case 'side':
        cam.position.set(0, wb * 0.4, wb * 2.0)
        break
    }
    controls.target.set(0, wb * 0.15, 0)
    controls.update()
  }, [cameraPreset, spec.wheelbaseCm])

  // Initialize Three.js scene & renderer
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const width = container.clientWidth
    const height = container.clientHeight

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0xfcfcfc)
    sceneRef.current = scene

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.5, 400)
    const wbInit = spec.wheelbaseCm
    const camPos = {
      iso: [wbInit * 1.15, wbInit * 1.0, wbInit * 1.45],
      top: [0, wbInit * 2.2, 0.001],
      front: [wbInit * 2.0, wbInit * 0.4, 0],
      side: [0, wbInit * 0.4, wbInit * 2.0],
    }[cameraPreset] || [wbInit * 1.15, wbInit * 1.0, wbInit * 1.45]
    camera.position.set(camPos[0], camPos[1], camPos[2])
    cameraRef.current = camera

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.2
    renderer.outputColorSpace = THREE.SRGBColorSpace
    container.appendChild(renderer.domElement)

    // Image-Based Lighting (IBL) via RoomEnvironment PMREM (matches fpvbuilder.io Lienzo3D)
    const pmrem = new THREE.PMREMGenerator(renderer)
    pmrem.compileEquirectangularShader()
    const envRoom = new RoomEnvironment()
    const envTexture = pmrem.fromScene(envRoom, 0.04).texture
    scene.environment = envTexture
    scene.environmentIntensity = 1.15

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.target.set(0, spec.wheelbaseCm * 0.15, 0)
    controls.minDistance = 5
    controls.maxDistance = 80
    controlsRef.current = controls
    ;(window as any).__viewer = { camera, controls, scene }

    // Ambient and Directional Studio Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.85)
    scene.add(ambientLight)

    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xd0d5dd, 0.8)
    scene.add(hemiLight)

    const dirLight = new THREE.DirectionalLight(0xffffff, 2.0)
    dirLight.position.set(spec.wheelbaseCm * 0.8, spec.wheelbaseCm * 1.8, spec.wheelbaseCm * 0.6)
    dirLight.castShadow = true
    dirLight.shadow.mapSize.set(2048, 2048)
    const shadowSize = spec.wheelbaseCm * 1.2
    dirLight.shadow.camera.left = -shadowSize
    dirLight.shadow.camera.right = shadowSize
    dirLight.shadow.camera.top = shadowSize
    dirLight.shadow.camera.bottom = -shadowSize
    dirLight.shadow.camera.near = 1
    dirLight.shadow.camera.far = spec.wheelbaseCm * 5
    dirLight.shadow.bias = -0.0004
    scene.add(dirLight)

    // Secondary fill / bounce light to eliminate dark shadows
    const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.9)
    fillLight.position.set(-spec.wheelbaseCm * 1.0, spec.wheelbaseCm * 1.0, -spec.wheelbaseCm * 0.8)
    scene.add(fillLight)

    // Soft Shadow Ground
    const groundGeom = new THREE.CircleGeometry(spec.wheelbaseCm * 1.6, 64)
    groundGeom.rotateX(-Math.PI / 2)
    const groundMat = new THREE.ShadowMaterial({ opacity: 0.35 })
    const ground = new THREE.Mesh(groundGeom, groundMat)
    ground.name = 'ground'
    ground.receiveShadow = true
    scene.add(ground)

    // White / subtle grid floor matching fpvbuilder.io
    const grid = new THREE.GridHelper(spec.wheelbaseCm * 3, 24, 0x94a3b8, 0xe2e8f0)
    grid.name = 'grid'
    grid.position.y = -0.01
    ;(grid.material as THREE.Material).transparent = true
    ;(grid.material as THREE.Material).opacity = 0.65
    scene.add(grid)

    // Build Drone Model
    const drone = buildProceduralDrone(spec)
    droneResultRef.current = drone
    scene.add(drone.root)

    // Setup GLB exporter callback
    if (onExportGlbReady) {
      onExportGlbReady(async () => {
        const { exportSceneToGlb } = await import('./export-glb')
        await exportSceneToGlb(drone.root, 'fpv-drone-custom.glb')
      })
    }

    // Raycaster for hover inspection
    const raycaster = new THREE.Raycaster()
    const mouse = new THREE.Vector2()

    const handlePointerMove = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect()
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1

      raycaster.setFromCamera(mouse, camera)
      const intersects = raycaster.intersectObjects(drone.root.children, true)
      if (intersects.length > 0) {
        let obj: THREE.Object3D | null = intersects[0].object
        while (obj && !obj.userData.cat && obj.parent !== drone.root) {
          obj = obj.parent
        }
        if (obj && obj.userData.cat && onHoverPart) {
          onHoverPart(obj.userData.cat)
          return
        }
      }
      if (onHoverPart) onHoverPart(null)
    }

    renderer.domElement.addEventListener('mousemove', handlePointerMove)

    // Animation render loop
    let lastTime = performance.now()
    const animate = () => {
      animFrameIdRef.current = requestAnimationFrame(animate)
      const now = performance.now()
      const dt = (now - lastTime) / 1000
      lastTime = now

      controls.update()

      // Spin propellers
      if (spinning && drone.propellers.length > 0) {
        const radPerSec = (25 + spinSpeed * 60) * Math.PI * 2
        drone.propellers.forEach((prop, i) => {
          const dir = prop.userData.rotDir ?? (i % 2 === 0 ? 1 : -1)
          const blades = prop.userData.blades as THREE.Group
          if (blades) {
            blades.rotation.y += dir * radPerSec * dt
          }
        })
      }

      renderer.render(scene, camera)
    }
    animate()

    // Resize handler
    const handleResize = () => {
      if (!container) return
      const w = container.clientWidth
      const h = container.clientHeight
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    window.addEventListener('resize', handleResize)

    return () => {
      window.removeEventListener('resize', handleResize)
      renderer.domElement.removeEventListener('mousemove', handlePointerMove)
      if (animFrameIdRef.current) cancelAnimationFrame(animFrameIdRef.current)
      controls.dispose()
      drone.dispose()
      envTexture.dispose()
      pmrem.dispose()
      renderer.dispose()
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [spec])

  // React to prop spinning changes
  useEffect(() => {
    if (droneResultRef.current) {
      droneResultRef.current.setSpinSpeed(spinning ? Math.max(0.2, spinSpeed) : 0)
    }
  }, [spinning, spinSpeed])

  // React to part visibility changes
  useEffect(() => {
    if (droneResultRef.current) {
      Object.entries(visibleParts).forEach(([partName, visible]) => {
        droneResultRef.current?.setPartVisible(partName, visible)
      })
    }
  }, [visibleParts])

  // React to ghost placeholders toggle
  useEffect(() => {
    if (droneResultRef.current) {
      droneResultRef.current.setGhostsVisible(ghostsVisible)
    }
  }, [ghostsVisible])

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        height: '100%',
        position: 'relative',
        overflow: 'hidden',
        cursor: 'grab',
      }}
    />
  )
}
