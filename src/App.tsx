import React, { useState, useMemo, useRef } from 'react'
import { generateDroneSpec } from './drone-spec.ts'
import { DroneViewer } from './DroneViewer.tsx'
import { GimbalProfile, FrontVisionMode, FrameArchitecture, ArmTipAccessory } from './types.ts'

export function App() {
  // Drone configuration state
  const [frameType, setFrameType] = useState<FrameArchitecture>('freestyle-5in')
  const [wheelbaseMm, setWheelbaseMm] = useState<number>(300)
  const [armTubeDiaMm, setArmTubeDiaMm] = useState<number>(16)
  const [blades, setBlades] = useState<number>(3)
  const [propDiameterIn, setPropDiameterIn] = useState<number>(5)
  const [motorColor, setMotorColor] = useState<string>('#e0572b')
  const [propColor, setPropColor] = useState<string>('#7dd3fc')
  const [frameColor, setFrameColor] = useState<string>('#1b2028') // Stealth Black carbon composite default

  // HTX415 Arm-Tip Peripheral / Motor-Tab Eyelet Accessory
  const [armTipAccessory, setArmTipAccessory] = useState<ArmTipAccessory>('nav-leds')
  const [gpsType, setGpsType] = useState<'standard-puck' | 'rtk-f9p-mast'>('rtk-f9p-mast')

  // Front Vision & Autonomy state
  const [frontVisionMode, setFrontVisionMode] = useState<FrontVisionMode>('dual-stack')
  const [hasMissionComputer, setHasMissionComputer] = useState<boolean>(true)
  const [missionComputerType, setMissionComputerType] = useState<'jetson-orin-nano' | 'jetson-nano'>('jetson-orin-nano')
  const [sidebarTab, setSidebarTab] = useState<'all' | 'components' | 'customization'>('all')

  // Parametric Landing Skids state
  const [skidsEnabled, setSkidsEnabled] = useState<boolean>(true)
  const [skidsType, setSkidsType] = useState<
    'motor-feet' | 'runners' | 'enterprise-legs' | 'matrice-struts' | 'both'
  >('motor-feet')
  const [skidsHeight, setSkidsHeight] = useState<number>(3.5)
  const [skidsThickness, setSkidsThickness] = useState<number>(0.50)
  const [skidsColor, setSkidsColor] = useState<string>('#18181b')

  // Mock Payload state
  const [payloadEnabled, setPayloadEnabled] = useState<boolean>(true)
  const [payloadType, setPayloadType] = useState<'gimbal-camera' | 'lidar' | 'cargo-box' | 'generic-box'>('gimbal-camera')
  const [gimbalProfile, setGimbalProfile] = useState<GimbalProfile>('single-pro')
  const [payloadPitch, setPayloadPitch] = useState<number>(-20)
  const [cargoLength, setCargoLength] = useState<number>(4.8)
  const [cargoWidth, setCargoWidth] = useState<number>(3.2)
  const [cargoHeight, setCargoHeight] = useState<number>(1.8)

  // Animation & view state
  const [spinning, setSpinning] = useState<boolean>(false)
  const [spinSpeed, setSpinSpeed] = useState<number>(0.6)
  const [cameraPreset, setCameraPreset] = useState<'iso' | 'top' | 'front' | 'side'>('iso')
  const [ghostsVisible, setGhostsVisible] = useState<boolean>(true)
  const [hoveredPart, setHoveredPart] = useState<string | null>(null)
  const [exporting, setExporting] = useState<boolean>(false)

  // Component visibility state (all component parts + skids + payload + armTipAccessories)
  const [visibleParts, setVisibleParts] = useState<Record<string, boolean>>({
    frame: true,
    armTipAccessories: true,
    skids: true,
    payload: true,
    motor1: true,
    motor2: true,
    motor3: true,
    motor4: true,
    prop1: true,
    prop2: true,
    prop3: true,
    prop4: true,
    stack: true,
    battery: true,
    power: true,
    camera: true,
    vtx: true,
    receiver: true,
    antennas: true,
    gps: true,
    missionComputer: true,
    cables: true,
  })

  const exportGlbRef = useRef<(() => Promise<void>) | null>(null)

  // Generate spec from current options
  const spec = useMemo(
    () =>
      generateDroneSpec({
        frameType,
        armTubeDiameterMm: armTubeDiaMm,
        armTipAccessory,
        wheelbaseMm,
        blades,
        propDiameterIn,
        motorColor,
        propColor,
        frameColor,
        skidsEnabled,
        skidsType,
        skidsHeightCm: skidsHeight,
        skidsThicknessCm: skidsThickness,
        skidsColor,
        payloadEnabled,
        payloadType,
        payloadPitchDeg: payloadPitch,
        gimbalProfile,
        frontVisionMode,
        hasMissionComputer,
        missionComputerType,
        cargoLengthCm: cargoLength,
        cargoWidthCm: cargoWidth,
        cargoHeightCm: cargoHeight,
        gpsType,
      }),
    [
      frameType,
      armTubeDiaMm,
      armTipAccessory,
      wheelbaseMm,
      blades,
      propDiameterIn,
      motorColor,
      propColor,
      frameColor,
      skidsEnabled,
      skidsType,
      skidsHeight,
      skidsThickness,
      skidsColor,
      payloadEnabled,
      payloadType,
      payloadPitch,
      gimbalProfile,
      frontVisionMode,
      hasMissionComputer,
      missionComputerType,
      cargoLength,
      cargoWidth,
      cargoHeight,
      gpsType,
    ]
  )

  const togglePart = (key: string) => {
    setVisibleParts(prev => ({ ...prev, [key]: !prev[key] }))
  }

  const toggleAll = (visible: boolean) => {
    setVisibleParts(prev => {
      const next: Record<string, boolean> = {}
      Object.keys(prev).forEach(k => (next[k] = visible))
      return next
    })
  }

  const handleExportGlb = async () => {
    if (!exportGlbRef.current) return
    setExporting(true)
    try {
      await exportGlbRef.current()
    } catch (err) {
      console.error('Export failed:', err)
      alert('Failed to export GLB model.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div style={styles.container}>
      {/* Top Navbar */}
      <header style={styles.header}>
        <div style={styles.brandGroup}>
          <div style={styles.logo}>FPV</div>
          <div>
            <h1 style={styles.title}>FPVBuilder 3D Drone Model</h1>
            <span style={styles.subtitle}>Procedural 3D Drone & Parts Assembly Viewer</span>
          </div>
          <span style={styles.pillBadge}>ⓘ Generic model</span>
        </div>

        <div style={styles.topActions}>
          {/* Camera Presets */}
          <div style={styles.buttonGroup}>
            <button
              style={cameraPreset === 'iso' ? styles.activeBtn : styles.secondaryBtn}
              onClick={() => setCameraPreset('iso')}
            >
              Isometric
            </button>
            <button
              style={cameraPreset === 'top' ? styles.activeBtn : styles.secondaryBtn}
              onClick={() => setCameraPreset('top')}
            >
              Top
            </button>
            <button
              style={cameraPreset === 'front' ? styles.activeBtn : styles.secondaryBtn}
              onClick={() => setCameraPreset('front')}
            >
              Front
            </button>
            <button
              style={cameraPreset === 'side' ? styles.activeBtn : styles.secondaryBtn}
              onClick={() => setCameraPreset('side')}
            >
              Side
            </button>
          </div>

          {/* Spin toggle */}
          <button
            style={spinning ? styles.spinActiveBtn : styles.secondaryBtn}
            onClick={() => setSpinning(!spinning)}
          >
            {spinning ? '⏹ Stop Motors' : '▶ Spin Props'}
          </button>

          {/* Export Button */}
          <button style={styles.primaryBtn} onClick={handleExportGlb} disabled={exporting}>
            {exporting ? 'Exporting...' : '⤓ Export 3D Model (.GLB)'}
          </button>
        </div>
      </header>

      {/* Main Workspace Layout */}
      <div style={styles.workspace}>
        {/* 3D Canvas Area */}
        <div style={styles.canvasContainer}>
          <DroneViewer
            spec={spec}
            spinning={spinning}
            spinSpeed={spinSpeed}
            visibleParts={visibleParts}
            ghostsVisible={ghostsVisible}
            cameraPreset={cameraPreset}
            onHoverPart={setHoveredPart}
            onExportGlbReady={exporter => (exportGlbRef.current = exporter)}
          />

          {/* Hovered Part Overlay */}
          {hoveredPart && (
            <div style={styles.hoverTooltip}>
              Component: <strong>{hoveredPart.toUpperCase()}</strong>
            </div>
          )}
        </div>

        {/* Sidebar Controls */}
        <aside style={styles.sidebar}>
          {/* Top Segment Tab Switcher */}
          <div style={styles.tabContainer}>
            <button
              style={sidebarTab === 'all' ? styles.tabActiveBtn : styles.tabBtn}
              onClick={() => setSidebarTab('all')}
            >
              All
            </button>
            <button
              style={sidebarTab === 'components' ? styles.tabActiveBtn : styles.tabBtn}
              onClick={() => setSidebarTab('components')}
            >
              Components ({Object.keys(visibleParts).length})
            </button>
            <button
              style={sidebarTab === 'customization' ? styles.tabActiveBtn : styles.tabBtn}
              onClick={() => setSidebarTab('customization')}
            >
              Customization
            </button>
          </div>

          {(sidebarTab === 'all' || sidebarTab === 'components') && (
            <>
              <h2 style={styles.sidebarHeading}>Components ({Object.keys(visibleParts).length})</h2>

              <div style={styles.visibilityActions}>
                <button style={styles.smallBtn} onClick={() => toggleAll(true)}>
                  Show All
                </button>
                <button style={styles.smallBtn} onClick={() => toggleAll(false)}>
                  Hide All
                </button>
                <button
                  style={ghostsVisible ? styles.smallActiveBtn : styles.smallBtn}
                  onClick={() => setGhostsVisible(!ghostsVisible)}
                >
                  {ghostsVisible ? 'Ghost Boxes ON' : 'Ghost Boxes OFF'}
                </button>
              </div>

              <div style={styles.partList}>
                {/* Frame */}
                <label style={styles.partItem}>
                  <input
                    type="checkbox"
                    checked={visibleParts.frame}
                    onChange={() => togglePart('frame')}
                    style={styles.checkbox}
                  />
                  <span style={styles.partName}>Carbon Frame Assembly</span>
                  <span style={styles.partBadge}>Chassis</span>
                </label>

                {/* Motors */}
                {[1, 2, 3, 4].map(idx => (
                  <label key={`motor${idx}`} style={styles.partItem}>
                    <input
                      type="checkbox"
                      checked={visibleParts[`motor${idx}`]}
                      onChange={() => togglePart(`motor${idx}`)}
                      style={styles.checkbox}
                    />
                    <span style={styles.partName}>Brushless Motor #{idx} (2207)</span>
                    <span style={styles.partColorDot(motorColor)} />
                  </label>
                ))}

                {/* Propellers */}
                {[1, 2, 3, 4].map(idx => (
                  <label key={`prop${idx}`} style={styles.partItem}>
                    <input
                      type="checkbox"
                      checked={visibleParts[`prop${idx}`]}
                      onChange={() => togglePart(`prop${idx}`)}
                      style={styles.checkbox}
                    />
                    <span style={styles.partName}>Propeller #{idx} ({blades}-Blade)</span>
                    <span style={styles.partColorDot(propColor)} />
                  </label>
                ))}

                {/* Stack */}
                <label style={styles.partItem}>
                  <input
                    type="checkbox"
                    checked={visibleParts.stack}
                    onChange={() => togglePart('stack')}
                    style={styles.checkbox}
                  />
                  <span style={styles.partName}>FC & ESC Stack (30.5mm)</span>
                  <span style={styles.partBadge}>Electronics</span>
                </label>

                {/* Battery */}
                <label style={styles.partItem}>
                  <input
                    type="checkbox"
                    checked={visibleParts.battery}
                    onChange={() => togglePart('battery')}
                    style={styles.checkbox}
                  />
                  <span style={styles.partName}>LiPo Battery 6S 1300mAh</span>
                  <span style={styles.partBadge}>Power</span>
                </label>

                {/* Power Connector */}
                <label style={styles.partItem}>
                  <input
                    type="checkbox"
                    checked={visibleParts.power}
                    onChange={() => togglePart('power')}
                    style={styles.checkbox}
                  />
                  <span style={styles.partName}>XT60 Power Connector</span>
                  <span style={styles.partBadge}>Power</span>
                </label>

                {/* Camera */}
                <label style={styles.partItem}>
                  <input
                    type="checkbox"
                    checked={visibleParts.camera}
                    onChange={() => togglePart('camera')}
                    style={styles.checkbox}
                  />
                  <span style={styles.partName}>FPV Camera & Optical Lens</span>
                  <span style={styles.partBadge}>Optics</span>
                </label>

                {/* VTX */}
                <label style={styles.partItem}>
                  <input
                    type="checkbox"
                    checked={visibleParts.vtx}
                    onChange={() => togglePart('vtx')}
                    style={styles.checkbox}
                  />
                  <span style={styles.partName}>VTX Heatsink Unit</span>
                  <span style={styles.partBadge}>Video</span>
                </label>

                {/* Receiver */}
                <label style={styles.partItem}>
                  <input
                    type="checkbox"
                    checked={visibleParts.receiver}
                    onChange={() => togglePart('receiver')}
                    style={styles.checkbox}
                  />
                  <span style={styles.partName}>ELRS 2.4GHz Receiver</span>
                  <span style={styles.partBadge}>Radio</span>
                </label>

                {/* Antennas */}
                <label style={styles.partItem}>
                  <input
                    type="checkbox"
                    checked={visibleParts.antennas}
                    onChange={() => togglePart('antennas')}
                    style={styles.checkbox}
                  />
                  <span style={styles.partName}>VTX & RX Antennas</span>
                  <span style={styles.partBadge}>RF</span>
                </label>

                {/* GPS */}
                <label style={styles.partItem}>
                  <input
                    type="checkbox"
                    checked={visibleParts.gps}
                    onChange={() => togglePart('gps')}
                    style={styles.checkbox}
                  />
                  <span style={styles.partName}>M10 GPS Module & Mast</span>
                  <span style={styles.partBadge}>Nav</span>
                </label>

                {/* Mission / Companion Computer */}
                {hasMissionComputer && (
                  <label style={styles.partItem}>
                    <input
                      type="checkbox"
                      checked={visibleParts.missionComputer}
                      onChange={() => togglePart('missionComputer')}
                      style={styles.checkbox}
                    />
                    <span style={styles.partName}>
                      {missionComputerType === 'jetson-orin-nano' ? 'Jetson Orin Nano' : 'Jetson Nano 4GB'}
                    </span>
                    <span style={{ ...styles.partBadge, backgroundColor: '#059669', color: '#ecfdf5' }}>
                      AI
                    </span>
                  </label>
                )}

                {/* Cables & Ties */}
                <label style={styles.partItem}>
                  <input
                    type="checkbox"
                    checked={visibleParts.cables}
                    onChange={() => togglePart('cables')}
                    style={styles.checkbox}
                  />
                  <span style={styles.partName}>Silicone Wiring & Zip-Ties</span>
                  <span style={styles.partBadge}>Wiring</span>
                </label>

                {/* Landing Skids */}
                <label style={styles.partItem}>
                  <input
                    type="checkbox"
                    checked={skidsEnabled}
                    onChange={() => setSkidsEnabled(!skidsEnabled)}
                    style={styles.checkbox}
                  />
                  <span style={styles.partName}>Parametric Landing Skids</span>
                  <span style={styles.partColorDot(skidsColor)} />
                </label>

                {/* Mock Payload */}
                <label style={styles.partItem}>
                  <input
                    type="checkbox"
                    checked={visibleParts.payload && payloadEnabled}
                    onChange={() => {
                      togglePart('payload')
                      if (!payloadEnabled) setPayloadEnabled(true)
                    }}
                    style={styles.checkbox}
                  />
                  <span style={styles.partName}>Underbelly Mock Payload</span>
                  <span style={styles.partBadge}>Payload</span>
                </label>

                {/* Arm-Tip Accessories (HTX415 only) */}
                {frameType === 'htx415-15in' && armTipAccessory !== 'none' && (
                  <label style={styles.partItem}>
                    <input
                      type="checkbox"
                      checked={visibleParts.armTipAccessories !== false}
                      onChange={() => togglePart('armTipAccessories')}
                      style={styles.checkbox}
                    />
                    <span style={styles.partName}>
                      {armTipAccessory === 'nav-leds'
                        ? 'Nav LED Strobes (4x Aviation)'
                        : 'Outboard RTK GPS Mast & Puck'}
                    </span>
                    <span style={{ ...styles.partBadge, backgroundColor: '#0284c7', color: '#f0f9ff' }}>
                      Arm Tip
                    </span>
                  </label>
                )}
              </div>
            </>
          )}

          {(sidebarTab === 'all' || sidebarTab === 'customization') && (
            <>
              <h2 style={{ ...styles.sidebarHeading, marginTop: sidebarTab === 'all' ? '20px' : '0' }}>Customization</h2>

              <div style={styles.paramSection}>
                {/* Frame Architecture Selector */}
                <div style={{ backgroundColor: '#f1f5f9', padding: '10px', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>Frame Architecture</span>
                    <span style={{ fontSize: '10px', fontWeight: 600, color: '#0369a1', backgroundColor: '#e0f2fe', padding: '2px 6px', borderRadius: '4px' }}>
                      {frameType === 'htx415-15in' ? '15" Heavy-Lift' : '5"-7" Freestyle'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {[
                      {
                        id: 'freestyle-5in',
                        title: '5"-7" FPV Freestyle',
                        badge: 'Default',
                        desc: 'Flat chamfered carbon arms, 300mm wheelbase, 5" props',
                      },
                      {
                        id: 'htx415-15in',
                        title: 'HTX415 Industrial Quad',
                        badge: '415mm Carbon Tube',
                        desc: '4x carbon tubes (16–25mm), CNC clamp blocks, rosette motor plates, 10"–11" props (415mm WB)',
                      },
                    ].map(item => (
                      <button
                        key={item.id}
                        onClick={() => {
                          const newType = item.id as FrameArchitecture
                          setFrameType(newType)
                          if (newType === 'htx415-15in') {
                            setWheelbaseMm(415)
                            setBlades(2)
                            setPropDiameterIn(10)
                            setArmTubeDiaMm(16)
                            setSkidsHeight(4.5)
                            setGpsType('rtk-f9p-mast')
                          } else {
                            setWheelbaseMm(300)
                            setBlades(3)
                            setPropDiameterIn(5)
                            setSkidsHeight(3.5)
                            setGpsType('standard-puck')
                          }
                        }}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'flex-start',
                          padding: '8px 10px',
                          borderRadius: '6px',
                          border: frameType === item.id ? '2px solid #0284c7' : '1px solid #cbd5e1',
                          backgroundColor: frameType === item.id ? '#f0f9ff' : '#ffffff',
                          cursor: 'pointer',
                          textAlign: 'left',
                          gap: '2px',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
                          <span style={{ fontSize: '11px', fontWeight: 700, color: frameType === item.id ? '#0369a1' : '#1e293b' }}>
                            {item.title}
                          </span>
                          <span style={{
                            fontSize: '9px',
                            fontWeight: 600,
                            color: frameType === item.id ? '#0284c7' : '#64748b',
                            backgroundColor: frameType === item.id ? '#e0f2fe' : '#f1f5f9',
                            padding: '1px 5px',
                            borderRadius: '4px',
                          }}>
                            {item.badge}
                          </span>
                        </div>
                        <span style={{ fontSize: '10px', color: '#64748b', lineHeight: 1.3 }}>
                          {item.desc}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Arm-Tip Accessory (HTX415 Outer Motor Tab Hole) */}
                {frameType === 'htx415-15in' && (
                  <div style={{ backgroundColor: '#f1f5f9', padding: '10px', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>Motor Tab Accessory (Arm Tip)</span>
                      <span style={{ fontSize: '10px', fontWeight: 600, color: '#0369a1', backgroundColor: '#e0f2fe', padding: '2px 6px', borderRadius: '4px' }}>
                        {armTipAccessory === 'none' ? 'Clean Bumper' :
                         armTipAccessory === 'nav-leds' ? 'Nav Strobes' : 'TPU Crash Guard'}
                      </span>
                    </div>

                    <div style={{ fontSize: '10px', color: '#0369a1', backgroundColor: '#f0f9ff', border: '1px solid #bae6fd', padding: '4px 8px', borderRadius: '4px', marginBottom: '8px' }}>
                      ✓ Sub-deck accessories only: Stays strictly below propeller sweep plane (prevents blade strikes).
                    </div>

                    <label style={styles.paramLabel}>Hardware Mounted in Outer Eyelet</label>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
                      {(
                        [
                          { id: 'none', label: 'Clean Bumper', desc: 'Open eyelet loop' },
                          { id: 'nav-leds', label: 'Nav LED Strobes', desc: 'Flush aviation beacons' },
                          { id: 'crash-guard', label: 'TPU Crash Guard', desc: 'Sub-deck perimeter bumper' },
                        ] as const
                      ).map(item => (
                        <button
                          key={item.id}
                          style={{
                            ...(armTipAccessory === item.id ? styles.smallActiveBtn : styles.smallBtn),
                            padding: '6px 8px',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'flex-start',
                            textAlign: 'left',
                            gap: '1px',
                          }}
                          onClick={() => setArmTipAccessory(item.id)}
                          title={item.desc}
                        >
                          <span style={{ fontWeight: 600, fontSize: '11px' }}>{item.label}</span>
                          <span style={{ fontSize: '9px', opacity: 0.75 }}>{item.desc}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* GNSS Navigation & RTK Mast Selector */}
                <div style={{ backgroundColor: '#f1f5f9', padding: '10px', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>GNSS Navigation Architecture</span>
                    <span style={{ fontSize: '10px', fontWeight: 600, color: '#0369a1', backgroundColor: '#e0f2fe', padding: '2px 6px', borderRadius: '4px' }}>
                      {gpsType === 'rtk-f9p-mast' ? 'Rear-Center RTK' : 'Compact M10'}
                    </span>
                  </div>

                  <div style={{ fontSize: '10px', color: '#15803d', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', padding: '4px 8px', borderRadius: '4px', marginBottom: '8px' }}>
                    ✓ Mounted on Center-Rear Top Plate: Zero propeller blade overlap, 360° unobstructed sky view.
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '6px' }}>
                    {[
                      { id: 'rtk-f9p-mast', label: 'RTK F9P Folding Mast', desc: 'Elevated 75mm mast with radome & coax' },
                      { id: 'standard-puck', label: 'Compact M10 Puck', desc: 'Low-profile TPU deck mount' },
                    ].map(item => (
                      <button
                        key={item.id}
                        style={{
                          ...(gpsType === item.id ? styles.smallActiveBtn : styles.smallBtn),
                          padding: '6px 8px',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'flex-start',
                          textAlign: 'left',
                          gap: '1px',
                        }}
                        onClick={() => setGpsType(item.id as 'standard-puck' | 'rtk-f9p-mast')}
                        title={item.desc}
                      >
                        <span style={{ fontWeight: 600, fontSize: '11px' }}>{item.label}</span>
                        <span style={{ fontSize: '9px', opacity: 0.75 }}>{item.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>

            {/* Landing Skids Configuration */}
            <div style={{ backgroundColor: '#f1f5f9', padding: '10px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>Landing Skids</span>
                <button
                  style={skidsEnabled ? styles.smallActiveBtn : styles.smallBtn}
                  onClick={() => setSkidsEnabled(!skidsEnabled)}
                >
                  {skidsEnabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>

              {skidsEnabled && (
                <>
                  <label style={styles.paramLabel}>Skid Architecture</label>
                  <div style={{ ...styles.radioGroup, marginBottom: '8px' }}>
                    {(
                      [
                        { id: 'motor-feet', label: frameType === 'htx415-15in' ? 'Arm Stilts' : 'Rotor Feet (Mavic)' },
                        { id: 'matrice-struts', label: 'Matrice 350 (DJI)' },
                        { id: 'enterprise-legs', label: 'Industrial 4-Leg (Tarot)' },
                        { id: 'runners', label: 'Belly Runners' },
                      ] as const
                    ).map(item => (
                      <button
                        key={item.id}
                        style={skidsType === item.id ? styles.smallActiveBtn : styles.smallBtn}
                        onClick={() => {
                          setSkidsType(item.id)
                          if (item.id === 'motor-feet') {
                            setSkidsHeight(3.5)
                          } else if (item.id === 'matrice-struts') {
                            setSkidsHeight(16.0)
                            setSkidsThickness(0.50) // 10.0 mm OD
                          } else if (item.id === 'enterprise-legs') {
                            setSkidsHeight(12.0)
                            setSkidsThickness(0.50) // 10.0 mm OD
                          } else if (item.id === 'runners') {
                            setSkidsHeight(10.0)
                            setSkidsThickness(0.50) // 10.0 mm OD
                          }
                        }}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  <label style={styles.paramLabel}>
                    Skid Height / Lift: <strong>{Math.round(skidsHeight * 10)} mm</strong>
                  </label>
                  <input
                    type="range"
                    min={2.0}
                    max={22.0}
                    step={0.5}
                    value={skidsHeight}
                    onChange={e => setSkidsHeight(Number(e.target.value))}
                    style={{ ...styles.slider, marginBottom: '8px' }}
                  />

                  {skidsType !== 'motor-feet' && (
                    <>
                      <label style={styles.paramLabel}>
                        Strut Tube Diameter: <strong>{(skidsThickness * 20).toFixed(1)} mm</strong>
                      </label>
                      <input
                        type="range"
                        min={0.40}
                        max={0.90}
                        step={0.025}
                        value={skidsThickness}
                        onChange={e => setSkidsThickness(Number(e.target.value))}
                        style={{ ...styles.slider, marginBottom: '8px' }}
                      />
                    </>
                  )}

                  <label style={styles.paramLabel}>TPU Skid Color</label>
                  <div style={styles.colorRow}>
                    {['#e0572b', '#18181b', '#0284c7', '#7dd3fc', '#10b981', '#f59e0b'].map(c => (
                      <button
                        key={c}
                        onClick={() => setSkidsColor(c)}
                        style={{
                          ...styles.colorDot,
                          backgroundColor: c,
                          outline: skidsColor === c ? '2px solid #0284c7' : 'none',
                        }}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Front Vision & Obstacle Avoidance Configuration */}
            <div style={{ backgroundColor: '#f1f5f9', padding: '10px', borderRadius: '8px', border: '1px solid #e2e8f0', marginTop: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>Front Vision & SLAM</span>
                <span style={{ fontSize: '10px', fontWeight: 600, color: '#0369a1', backgroundColor: '#e0f2fe', padding: '2px 6px', borderRadius: '4px' }}>
                  {frontVisionMode === 'dual-stack' ? 'Dual-Stack' : frontVisionMode === 'depth-only' ? 'SLAM Depth' : 'FPV Pilot'}
                </span>
              </div>

              <label style={styles.paramLabel}>Nose Vision Configuration</label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '4px' }}>
                {[
                  { id: 'dual-stack', label: 'Dual-Stack: FPV Cam + RealSense Depth', desc: 'Pilot goggle feed + Autonomous obstacle avoidance' },
                  { id: 'depth-only', label: 'RealSense Stereo Depth Bar Only', desc: 'Pure autonomous SLAM 3D point cloud' },
                  { id: 'fpv-only', label: 'FPV Flight Cam Only', desc: 'Single 2D camera for manual pilot goggles' },
                ].map(item => (
                  <button
                    key={item.id}
                    style={{
                      ...(frontVisionMode === item.id ? styles.smallActiveBtn : styles.smallBtn),
                      textAlign: 'left',
                      padding: '6px 8px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '2px',
                    }}
                    onClick={() => setFrontVisionMode(item.id as FrontVisionMode)}
                  >
                    <span style={{ fontWeight: 600 }}>{item.label}</span>
                    <span style={{ fontSize: '10px', opacity: 0.8, fontWeight: 400 }}>{item.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Autonomous Companion Computer (NVIDIA Jetson) */}
            <div style={{ backgroundColor: '#f1f5f9', padding: '10px', borderRadius: '8px', border: '1px solid #e2e8f0', marginTop: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>Mission Computer (Edge AI)</span>
                <button
                  style={hasMissionComputer ? styles.smallActiveBtn : styles.smallBtn}
                  onClick={() => setHasMissionComputer(!hasMissionComputer)}
                >
                  {hasMissionComputer ? 'Enabled' : 'Disabled'}
                </button>
              </div>

              {hasMissionComputer && (
                <>
                  <label style={styles.paramLabel}>Hardware Platform</label>
                  <div style={{ display: 'flex', gap: '6px', marginBottom: '8px' }}>
                    <button
                      style={{
                        ...(missionComputerType === 'jetson-orin-nano' ? styles.smallActiveBtn : styles.smallBtn),
                        flex: 1,
                        padding: '6px 4px',
                        fontSize: '11px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '2px',
                      }}
                      onClick={() => setMissionComputerType('jetson-orin-nano')}
                    >
                      <span style={{ fontWeight: 700 }}>Jetson Orin Nano</span>
                      <span style={{ fontSize: '9px', opacity: 0.8 }}>40 TOPS AI / Ampere</span>
                    </button>
                    <button
                      style={{
                        ...(missionComputerType === 'jetson-nano' ? styles.smallActiveBtn : styles.smallBtn),
                        flex: 1,
                        padding: '6px 4px',
                        fontSize: '11px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '2px',
                      }}
                      onClick={() => setMissionComputerType('jetson-nano')}
                    >
                      <span style={{ fontWeight: 700 }}>Jetson Nano 4GB</span>
                      <span style={{ fontSize: '9px', opacity: 0.8 }}>472 GFLOPS / Maxwell</span>
                    </button>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', backgroundColor: '#ffffff', padding: '6px 8px', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '10px', color: '#334155' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#10b981' }} />
                      <span style={{ fontWeight: 600 }}>MIPI CSI-2:</span>
                      <span>Ribbon to RealSense Depth Bar</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '10px', color: '#334155' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#0284c7' }} />
                      <span style={{ fontWeight: 600 }}>MAVLink UART:</span>
                      <span>4-wire harness to Flight Controller</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '10px', color: '#334155' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#f59e0b' }} />
                      <span style={{ fontWeight: 600 }}>Thermal:</span>
                      <span>Anodized heatsink + 4-pin PWM fan</span>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Mock Payload Configuration */}
            <div style={{ backgroundColor: '#f1f5f9', padding: '10px', borderRadius: '8px', border: '1px solid #e2e8f0', marginTop: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>Mock Payload</span>
                <button
                  style={payloadEnabled ? styles.smallActiveBtn : styles.smallBtn}
                  onClick={() => setPayloadEnabled(!payloadEnabled)}
                >
                  {payloadEnabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>

              {payloadEnabled && (
                <>
                  <label style={styles.paramLabel}>Payload Archetype</label>
                  <div style={{ ...styles.radioGroup, marginBottom: '8px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
                    {(
                      [
                        { id: 'gimbal-camera', label: 'Gimbal Cam' },
                        { id: 'lidar', label: 'LiDAR Puck' },
                        { id: 'cargo-box', label: 'Cargo Box' },
                        { id: 'generic-box', label: 'Volume Box' },
                      ] as const
                    ).map(item => (
                      <button
                        key={item.id}
                        style={payloadType === item.id ? styles.smallActiveBtn : styles.smallBtn}
                        onClick={() => setPayloadType(item.id)}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  {payloadType === 'gimbal-camera' && (
                    <>
                      <label style={styles.paramLabel}>Camera Lens Profile</label>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', marginBottom: '8px' }}>
                        {[
                          { id: 'single-pro', label: 'Single Pro Lens' },
                          { id: 'dual-sensor', label: 'Dual EO / IR' },
                          { id: 'quad-enterprise', label: 'Quad Enterprise' },
                          { id: 'action-micro', label: 'Action Micro' },
                        ].map(item => (
                          <button
                            key={item.id}
                            style={gimbalProfile === item.id ? styles.smallActiveBtn : styles.smallBtn}
                            onClick={() => setGimbalProfile(item.id as GimbalProfile)}
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>

                      <label style={styles.paramLabel}>
                        Gimbal Pitch: <strong>{payloadPitch}°</strong> {payloadPitch <= -70 ? '(Nadir)' : payloadPitch >= 0 ? '(Forward)' : '(Oblique)'}
                      </label>
                      <input
                        type="range"
                        min={-90}
                        max={15}
                        step={5}
                        value={payloadPitch}
                        onChange={e => setPayloadPitch(Number(e.target.value))}
                        style={{ ...styles.slider, marginBottom: '8px' }}
                      />
                    </>
                  )}

                  {payloadType === 'cargo-box' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '8px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#475569' }}>
                        <span>Cargo Length:</span>
                        <strong>{Math.round(cargoLength * 10)} mm</strong>
                      </div>
                      <input
                        type="range"
                        min={3.0}
                        max={8.0}
                        step={0.2}
                        value={cargoLength}
                        onChange={e => setCargoLength(Number(e.target.value))}
                        style={styles.slider}
                      />

                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#475569' }}>
                        <span>Cargo Width:</span>
                        <strong>{Math.round(cargoWidth * 10)} mm</strong>
                      </div>
                      <input
                        type="range"
                        min={2.0}
                        max={6.0}
                        step={0.2}
                        value={cargoWidth}
                        onChange={e => setCargoWidth(Number(e.target.value))}
                        style={styles.slider}
                      />

                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#475569' }}>
                        <span>Cargo Height:</span>
                        <strong>{Math.round(cargoHeight * 10)} mm</strong>
                      </div>
                      <input
                        type="range"
                        min={1.0}
                        max={4.0}
                        step={0.2}
                        value={cargoHeight}
                        onChange={e => setCargoHeight(Number(e.target.value))}
                        style={styles.slider}
                      />
                    </div>
                  )}

                  {(() => {
                    const payloadDrop =
                      payloadType === 'cargo-box'
                        ? 0.45 + cargoHeight + 0.16
                        : payloadType === 'gimbal-camera'
                        ? 2.05
                        : 1.8
                    const clearanceMm = Math.round((skidsHeight - payloadDrop) * 10)
                    return (
                      <div style={{ marginTop: '6px', paddingTop: '6px', borderTop: '1px solid #e2e8f0' }}>
                        <div style={{ fontSize: '11px', color: '#475569', display: 'flex', justifyContent: 'space-between' }}>
                          <span>Ground Clearance:</span>
                          <strong style={{ color: clearanceMm <= 5 ? '#ef4444' : clearanceMm <= 12 ? '#f59e0b' : '#10b981' }}>
                            {Math.max(0, clearanceMm)} mm {clearanceMm <= 0 ? '(Collision!)' : ''}
                          </strong>
                        </div>
                        {clearanceMm <= 5 && (
                          <div style={{ fontSize: '10px', color: '#dc2626', marginTop: '3px', fontWeight: 600 }}>
                            ⚠️ Caution: Very low clearance. Increase skid height!
                          </div>
                        )}
                      </div>
                    )
                  })()}
                </>
              )}
            </div>

            {/* Frame Finish Color */}
            <label style={styles.paramLabel}>Frame Carbon Tone</label>
            <div style={styles.colorRow}>
              {[
                { color: '#856649', label: 'Warm Toray' },
                { color: '#1b2028', label: 'Stealth Black' },
                { color: '#334155', label: 'Slate Grey' },
                { color: '#1e293b', label: 'Navy' },
              ].map(item => (
                <button
                  key={item.color}
                  title={item.label}
                  onClick={() => setFrameColor(item.color)}
                  style={{
                    ...styles.colorDot,
                    backgroundColor: item.color,
                    outline: frameColor === item.color ? '2px solid #0284c7' : 'none',
                  }}
                />
              ))}
            </div>

            <label style={styles.paramLabel}>
              Wheelbase: <strong>{wheelbaseMm} mm</strong>
            </label>
            <input
              type="range"
              min={180}
              max={frameType === 'htx415-15in' ? 680 : 360}
              step={5}
              value={wheelbaseMm}
              onChange={e => setWheelbaseMm(Number(e.target.value))}
              style={styles.slider}
            />

            {frameType === 'htx415-15in' && (
              <>
                <label style={styles.paramLabel}>
                  Arm Tube Diameter: <strong>{armTubeDiaMm} mm OD</strong>
                </label>
                <div style={{ ...styles.radioGroup, marginBottom: '6px' }}>
                  {[
                    { val: 16, label: '16 mm (Optimal)', desc: 'Realistic industry standard (S500 / FY450). Cuts downwash shadow to ~6%.' },
                    { val: 20, label: '20 mm (Enterprise)', desc: 'Heavy-duty enterprise balance (Tarot 650 balance).' },
                    { val: 25, label: '25 mm (HTX Kit)', desc: 'Advertised Chinese kit spec. Overbuilt Tarot 25mm ag clamps, 12% thrust shadow.' },
                  ].map(t => (
                    <button
                      key={t.val}
                      style={armTubeDiaMm === t.val ? styles.smallActiveBtn : styles.smallBtn}
                      onClick={() => setArmTubeDiaMm(t.val)}
                      title={t.desc}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <div
                  style={{
                    fontSize: '10px',
                    lineHeight: '1.4',
                    color: armTubeDiaMm === 16 ? '#047857' : armTubeDiaMm === 20 ? '#0369a1' : '#b45309',
                    backgroundColor: armTubeDiaMm === 16 ? '#ecfdf5' : armTubeDiaMm === 20 ? '#f0f9ff' : '#fef3c7',
                    border: `1px solid ${armTubeDiaMm === 16 ? '#a7f3d0' : armTubeDiaMm === 20 ? '#bae6fd' : '#fde68a'}`,
                    padding: '5px 8px',
                    borderRadius: '5px',
                    marginBottom: '10px',
                  }}
                >
                  {armTubeDiaMm === 16 &&
                    '✓ Optimal aerodynamic standard for 10" props. Minimal downwash shadow (~6%) & lowest parasitic arm mass.'}
                  {armTubeDiaMm === 20 &&
                    'ℹ Heavy-duty enterprise standard. High stiffness, moderate downwash drag (~8.5%).'}
                  {armTubeDiaMm === 25 &&
                    '⚠️ Overbuilt agricultural carryover. Structurally rigid but blocks 10–12% of prop downwash with 150g added clamp mass.'}
                </div>
              </>
            )}

            <label style={styles.paramLabel}>
              Propeller Diameter: <strong>{propDiameterIn}" Props</strong>
            </label>
            <div style={{ ...styles.radioGroup, marginBottom: '6px' }}>
              {(frameType === 'htx415-15in'
                ? [
                    { val: 10, label: '10" Carbon', desc: 'Recommended for 415mm WB (39mm tip margin)' },
                    { val: 11, label: '11" Carbon', desc: 'Max fit on 415mm WB (14mm tip margin)' },
                    { val: 15, label: '15" Heavy', desc: 'Requires 600mm+ WB' },
                  ]
                : [
                    { val: 5, label: '5" Prop', desc: 'Standard 5-inch freestyle' },
                    { val: 6, label: '6" Prop', desc: 'Long-range cruiser' },
                    { val: 7, label: '7" Prop', desc: 'Heavy cinelifter' },
                  ]
              ).map(p => (
                <button
                  key={p.val}
                  style={propDiameterIn === p.val ? styles.smallActiveBtn : styles.smallBtn}
                  onClick={() => {
                    setPropDiameterIn(p.val)
                    if (frameType === 'htx415-15in' && p.val === 15 && wheelbaseMm < 580) {
                      setWheelbaseMm(600)
                    }
                  }}
                  title={p.desc}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {frameType === 'htx415-15in' && propDiameterIn === 15 && (
              <div style={{ fontSize: '10px', color: '#b45309', backgroundColor: '#fef3c7', padding: '4px 8px', borderRadius: '4px', marginBottom: '8px' }}>
                {wheelbaseMm < 580
                  ? '⚠️ 15" props physically collide on 415mm WB (87mm overlap). Set wheelbase to >= 600mm.'
                  : '✓ 600mm+ Heavy-Lift wheelbase active. 15" carbon props have safe tip clearance.'}
              </div>
            )}

            <label style={styles.paramLabel}>
              Propeller Blades: <strong>{blades} Blades</strong>
            </label>
            <div style={styles.radioGroup}>
              {[2, 3, 4].map(n => (
                <button
                  key={n}
                  style={blades === n ? styles.smallActiveBtn : styles.smallBtn}
                  onClick={() => setBlades(n)}
                >
                  {n}-Blade
                </button>
              ))}
            </div>

            <label style={styles.paramLabel}>Motor Bell Color</label>
            <div style={styles.colorRow}>
              {['#e0572b', '#3b82f6', '#10b981', '#8b5cf6', '#ef4444', '#1f2937'].map(c => (
                <button
                  key={c}
                  onClick={() => setMotorColor(c)}
                  style={{
                    ...styles.colorDot,
                    backgroundColor: c,
                    outline: motorColor === c ? '2px solid #0284c7' : 'none',
                  }}
                />
              ))}
            </div>

            <label style={styles.paramLabel}>Propeller Color</label>
            <div style={styles.colorRow}>
              {['#7dd3fc', '#f43f5e', '#eab308', '#a855f7', '#22c55e', '#ffffff'].map(c => (
                <button
                  key={c}
                  onClick={() => setPropColor(c)}
                  style={{
                    ...styles.colorDot,
                    backgroundColor: c,
                    outline: propColor === c ? '2px solid #0284c7' : 'none',
                  }}
                />
              ))}
            </div>

            {spinning && (
              <>
                <label style={styles.paramLabel}>
                  Spin RPM Speed: <strong>{Math.round(spinSpeed * 100)}%</strong>
                </label>
                <input
                  type="range"
                  min={0.1}
                  max={1.0}
                  step={0.05}
                  value={spinSpeed}
                  onChange={e => setSpinSpeed(Number(e.target.value))}
                  style={styles.slider}
                />
              </>
            )}
          </div>
            </>
          )}
        </aside>
      </div>
    </div>
  )
}

const styles = {
  container: {
    display: 'flex',
    flexDirection: 'column' as const,
    width: '100vw',
    height: '100vh',
    backgroundColor: '#ffffff',
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    color: '#0f172a',
    overflow: 'hidden',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '12px 20px',
    borderBottom: '1px solid #e2e8f0',
    backgroundColor: '#ffffff',
    zIndex: 10,
  },
  brandGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  logo: {
    width: '36px',
    height: '36px',
    backgroundColor: '#0f172a',
    color: '#ffffff',
    borderRadius: '8px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: 800,
    fontSize: '13px',
    letterSpacing: '-0.5px',
  },
  title: {
    fontSize: '15px',
    fontWeight: 700,
    margin: 0,
    color: '#0f172a',
  },
  subtitle: {
    fontSize: '12px',
    color: '#64748b',
  },
  pillBadge: {
    backgroundColor: '#f1f5f9',
    color: '#475569',
    padding: '4px 10px',
    borderRadius: '16px',
    fontSize: '11px',
    fontWeight: 600,
    border: '1px solid #e2e8f0',
    marginLeft: '8px',
  },
  topActions: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  buttonGroup: {
    display: 'flex',
    borderRadius: '6px',
    overflow: 'hidden',
    border: '1px solid #cbd5e1',
  },
  secondaryBtn: {
    padding: '6px 12px',
    backgroundColor: '#ffffff',
    border: 'none',
    borderRight: '1px solid #cbd5e1',
    fontSize: '12px',
    fontWeight: 600,
    color: '#475569',
    cursor: 'pointer',
  },
  activeBtn: {
    padding: '6px 12px',
    backgroundColor: '#0f172a',
    border: 'none',
    borderRight: '1px solid #0f172a',
    fontSize: '12px',
    fontWeight: 600,
    color: '#ffffff',
    cursor: 'pointer',
  },
  spinActiveBtn: {
    padding: '6px 14px',
    backgroundColor: '#dc2626',
    border: 'none',
    borderRadius: '6px',
    fontSize: '12px',
    fontWeight: 600,
    color: '#ffffff',
    cursor: 'pointer',
  },
  primaryBtn: {
    padding: '7px 16px',
    backgroundColor: '#0284c7',
    color: '#ffffff',
    border: 'none',
    borderRadius: '6px',
    fontSize: '13px',
    fontWeight: 600,
    cursor: 'pointer',
    boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
  },
  workspace: {
    display: 'flex',
    flex: 1,
    height: 'calc(100vh - 61px)',
    overflow: 'hidden',
  },
  canvasContainer: {
    flex: 1,
    position: 'relative' as const,
    backgroundColor: '#f8fafc',
  },
  hoverTooltip: {
    position: 'absolute' as const,
    top: '16px',
    left: '16px',
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    color: '#ffffff',
    padding: '6px 14px',
    borderRadius: '6px',
    fontSize: '12px',
    backdropFilter: 'blur(4px)',
    pointerEvents: 'none' as const,
  },
  sidebar: {
    width: '320px',
    borderLeft: '1px solid #e2e8f0',
    backgroundColor: '#ffffff',
    display: 'flex',
    flexDirection: 'column' as const,
    padding: '16px',
    overflowY: 'auto' as const,
  },
  sidebarHeading: {
    fontSize: '13px',
    fontWeight: 700,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.6px',
    color: '#475569',
    marginBottom: '10px',
  },
  visibilityActions: {
    display: 'flex',
    gap: '6px',
    marginBottom: '12px',
  },
  smallBtn: {
    padding: '4px 8px',
    fontSize: '11px',
    fontWeight: 600,
    backgroundColor: '#f1f5f9',
    border: '1px solid #cbd5e1',
    borderRadius: '4px',
    cursor: 'pointer',
    color: '#334155',
  },
  smallActiveBtn: {
    padding: '4px 8px',
    fontSize: '11px',
    fontWeight: 600,
    backgroundColor: '#0284c7',
    border: '1px solid #0284c7',
    borderRadius: '4px',
    cursor: 'pointer',
    color: '#ffffff',
  },
  tabContainer: {
    display: 'flex',
    gap: '4px',
    backgroundColor: '#f1f5f9',
    padding: '3px',
    borderRadius: '8px',
    marginBottom: '14px',
    flexShrink: 0,
  },
  tabBtn: {
    flex: 1,
    padding: '6px 4px',
    fontSize: '11px',
    fontWeight: 600,
    backgroundColor: 'transparent',
    border: 'none',
    borderRadius: '6px',
    cursor: 'pointer',
    color: '#64748b',
    textAlign: 'center' as const,
  },
  tabActiveBtn: {
    flex: 1,
    padding: '6px 4px',
    fontSize: '11px',
    fontWeight: 700,
    backgroundColor: '#ffffff',
    border: 'none',
    borderRadius: '6px',
    cursor: 'pointer',
    color: '#0f172a',
    textAlign: 'center' as const,
    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
  },
  partList: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '6px',
    flexShrink: 0,
    paddingRight: '2px',
  },
  checkbox: {
    cursor: 'pointer',
    accentColor: '#0284c7',
    width: '16px',
    height: '16px',
    flexShrink: 0,
  },
  partItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '6px 8px',
    borderRadius: '6px',
    backgroundColor: '#f8fafc',
    fontSize: '12px',
    cursor: 'pointer',
    userSelect: 'none' as const,
  },
  partName: {
    flex: 1,
    color: '#1e293b',
  },
  partBadge: {
    fontSize: '10px',
    padding: '2px 6px',
    borderRadius: '4px',
    backgroundColor: '#e2e8f0',
    color: '#475569',
    fontWeight: 600,
  },
  partColorDot: (color: string) => ({
    width: '12px',
    height: '12px',
    borderRadius: '50%',
    backgroundColor: color,
    border: '1px solid rgba(0,0,0,0.15)',
  }),
  paramSection: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '10px',
  },
  paramLabel: {
    fontSize: '12px',
    color: '#475569',
  },
  slider: {
    width: '100%',
    accentColor: '#0284c7',
  },
  radioGroup: {
    display: 'flex',
    gap: '6px',
  },
  colorRow: {
    display: 'flex',
    gap: '8px',
  },
  colorDot: {
    width: '24px',
    height: '24px',
    borderRadius: '50%',
    border: '1px solid #cbd5e1',
    cursor: 'pointer',
  },
}
