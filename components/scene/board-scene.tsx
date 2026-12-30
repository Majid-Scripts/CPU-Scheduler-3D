
'use client'

import { RoundedBox } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import type { PlaybackStore } from '@/lib/playback-store'
import { processColor } from '@/lib/process-colors'
import { runningPidAt } from '@/lib/scheduler/timeline'
import type { ScheduleResult } from '@/lib/scheduler/types'

const BG = '#08111c'
const RING_R = 5.2
const DONE_R = 8.4
const NEW_R = 11
const SHOCKWAVE_DURATION = 1.25
const SHOCKWAVE_MAX_RADIUS = 5.8
const COMPLETION_DURATION = 0.9
const COMPLETION_PARTICLES = 10

const IDLE_CORE = new THREE.Color('#1f4250')
const TRACE_IDLE = new THREE.Color('#1d4a52')

interface Shared {
  pointer: {
    x: number
    y: number
    tx: number
    ty: number
    ndc: THREE.Vector2
    active: boolean
  }
  cursor: THREE.Vector3
  core: THREE.Color
  running: boolean
  runningPid: string | null
}

type Props = {
  result: ScheduleResult | undefined
  store: PlaybackStore
  reduced: boolean
}

export default function BoardScene(props: Props) {
  return (
    <Canvas
      dpr={[1, 2]}
      gl={{
        antialias: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1,
      }}
      camera={{
        fov: 36,
        near: 0.1,
        far: 120,
        position: [0, 12, 25],
      }}
    >
      <SceneContents {...props} />
    </Canvas>
  )
}

function SceneContents({ result, store, reduced }: Props) {
  const shared = useMemo<Shared>(
    () => ({
      pointer: {
        x: 0,
        y: 0,
        tx: 0,
        ty: 0,
        ndc: new THREE.Vector2(),
        active: false,
      },
      cursor: new THREE.Vector3(0, 2.5, 0),
      core: IDLE_CORE.clone(),
      running: false,
      runningPid: null,
    }),
    [],
  )

  useEffect(() => {
    const p = shared.pointer

    const move = (e: PointerEvent) => {
      p.tx = (e.clientX / window.innerWidth) * 2 - 1
      p.ty = (e.clientY / window.innerHeight) * 2 - 1
      p.ndc.set(p.tx, -p.ty)
      p.active = true
    }

    const leave = () => {
      p.tx = 0
      p.ty = 0
      p.active = false
    }

    window.addEventListener('pointermove', move)
    document.documentElement.addEventListener('pointerleave', leave)

    return () => {
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [shared])

  useFrame(() => {
    const { time, duration } = store.snapshot

    const pid =
      result && time < duration
        ? runningPidAt(result.gantt, time)
        : null

    shared.running = !!pid
    shared.runningPid = pid
    shared.core.set(pid ? processColor(pid) : IDLE_CORE)
  })

  const tokensKey = result
    ? `${result.algorithm}:${result.quantum ?? ''}:${result.makespan}:${result.results
        .map((r) => r.pid + r.completion)
        .join()}`
    : 'none'

  return (
    <>
      <color attach="background" args={[BG]} />
      <fog attach="fog" args={[BG, 16, 44]} />

      <hemisphereLight args={['#dceaf5', '#08111c', 0.65]} />

      <directionalLight
        position={[0, 12, 5]}
        intensity={1.8}
        color="#f0f5fa"
      />

      <directionalLight
        position={[-8, 5, -5]}
        intensity={0.65}
        color="#3fb8af"
      />

      <directionalLight
        position={[8, 4, 4]}
        intensity={0.35}
        color="#9abbd0"
      />

      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[120, 120]} />
        <meshStandardMaterial
          color="#0b1825"
          roughness={0.7}
          metalness={0.35}
        />
      </mesh>

      <gridHelper
        args={[80, 80, '#1f4250', '#13283a']}
        position-y={0.01}
      />

      <Particles shared={shared} />
      <CursorLight shared={shared} />
      <StudioLighting shared={shared} />

      <Rig shared={shared} reduced={reduced}>
        <Chip shared={shared} />
        <CoreHalo shared={shared} />
        <Traces shared={shared} reduced={reduced} />
        <Rings />
        <Beam shared={shared} />
        <Shockwave shared={shared} reduced={reduced} />

        {result && (
          <Tokens
            key={tokensKey}
            result={result}
            store={store}
            reduced={reduced}
          />
        )}
      </Rig>

      <EffectComposer multisampling={0}>
        <Bloom
          intensity={0.65}
          luminanceThreshold={0.82}
          luminanceSmoothing={0.2}
          mipmapBlur
        />
      </EffectComposer>
    </>
  )
}

/* ---------- smooth camera and motherboard rig ---------- */

function Rig({
  shared,
  reduced,
  children,
}: {
  shared: Shared
  reduced: boolean
  children: React.ReactNode
}) {
  const world = useRef<THREE.Group>(null)
  const { camera, size } = useThree()

  const cameraTarget = useMemo(
    () => new THREE.Vector3(0, 12, 25),
    [],
  )

  const lookTarget = useMemo(
    () => new THREE.Vector3(0, 0.8, 0),
    [],
  )

  const desiredLookTarget = useMemo(
    () => new THREE.Vector3(0, 0.8, 0),
    [],
  )

  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    cam.fov = size.width < 700 ? 58 : 36

    if (size.width >= 1080) {
      cam.setViewOffset(
        size.width,
        size.height,
        0,
        Math.round(size.height * 0.08),
        size.width,
        size.height,
      )
    } else {
      cam.clearViewOffset()
    }

    cam.updateProjectionMatrix()
  }, [camera, size])

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime
    const p = shared.pointer

    const pointerSmooth = 1 - Math.exp(
      -(reduced ? 5 : 3.5) * delta,
    )

    p.x += (p.tx - p.x) * pointerSmooth
    p.y += (p.ty - p.y) * pointerSmooth

    const idleRotation = reduced
      ? 0
      : Math.sin(t * 0.05) * 0.12

    const a = p.x * 0.9 + idleRotation
    const rad = size.width < 700 ? 30 : 25

    cameraTarget.set(
      Math.sin(a) * rad,
      12 + p.y * 5,
      Math.cos(a) * rad,
    )

    const cameraSmooth = 1 - Math.exp(
      -(reduced ? 4 : 2.8) * delta,
    )

    camera.position.lerp(cameraTarget, cameraSmooth)

    desiredLookTarget.set(
      p.x * 1.5,
      0.8,
      p.y * 1.2,
    )

    lookTarget.lerp(
      desiredLookTarget,
      cameraSmooth,
    )

    camera.lookAt(lookTarget)

    if (world.current) {
      const targetRotationX = p.y * 0.06
      const targetRotationZ = -p.x * 0.05

      world.current.rotation.x = THREE.MathUtils.damp(
        world.current.rotation.x,
        targetRotationX,
        3,
        delta,
      )

      world.current.rotation.z = THREE.MathUtils.damp(
        world.current.rotation.z,
        targetRotationZ,
        3,
        delta,
      )
    }
  })

  return <group ref={world}>{children}</group>
}

/* ---------- background particles ---------- */

function Particles({ shared }: { shared: Shared }) {
  const ref = useRef<THREE.Points>(null)

  const positions = useMemo(() => {
    const arr = new Float32Array(700 * 3)

    for (let i = 0; i < 700; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 50
      arr[i * 3 + 1] = Math.random() * 14 + 0.5
      arr[i * 3 + 2] = (Math.random() - 0.5) * 40
    }

    return arr
  }, [])

  useFrame(({ clock }) => {
    if (!ref.current) return

    ref.current.rotation.y =
      clock.elapsedTime * 0.01 + shared.pointer.x * 0.25

    ref.current.rotation.x = shared.pointer.y * 0.1
  })

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[positions, 3]}
        />
      </bufferGeometry>

      <pointsMaterial
        color="#7fd6cf"
        size={0.06}
        transparent
        opacity={0.55}
        depthWrite={false}
      />
    </points>
  )
}

/* ---------- pointer-reactive light ---------- */

function CursorLight({ shared }: { shared: Shared }) {
  const light = useRef<THREE.PointLight>(null)
  const glow = useRef<THREE.Mesh>(null)

  const tools = useMemo(
    () => ({
      ray: new THREE.Raycaster(),
      plane: new THREE.Plane(
        new THREE.Vector3(0, 1, 0),
        0,
      ),
      hit: new THREE.Vector3(),
      target: new THREE.Vector3(),
    }),
    [],
  )

  useFrame(({ camera, clock }) => {
    if (!light.current || !glow.current) return

    const mat = glow.current.material as THREE.MeshBasicMaterial

    tools.ray.setFromCamera(shared.pointer.ndc, camera)

    if (
      shared.pointer.active &&
      tools.ray.ray.intersectPlane(tools.plane, tools.hit)
    ) {
      light.current.position.lerp(
        tools.target.set(tools.hit.x, 2.5, tools.hit.z),
        0.2,
      )

      glow.current.position.set(
        light.current.position.x,
        0.04,
        light.current.position.z,
      )

      mat.opacity += (0.5 - mat.opacity) * 0.1
    } else {
      mat.opacity *= 0.9
    }

    shared.cursor.copy(light.current.position)

    glow.current.scale.setScalar(
      1 + Math.sin(clock.elapsedTime * 3) * 0.12,
    )
  })

  return (
    <>
      <pointLight
        ref={light}
        position={[0, 2.5, 0]}
        color="#7fd6cf"
        intensity={30}
        distance={12}
        decay={2}
      />

      <mesh ref={glow} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.35, 0.42, 48]} />
        <meshBasicMaterial
          color="#7fd6cf"
          transparent
          opacity={0}
          depthWrite={false}
        />
      </mesh>
    </>
  )
}

/* ---------- realistic studio CPU lighting ---------- */

function StudioLighting({ shared }: { shared: Shared }) {
  const fill = useRef<THREE.PointLight>(null)
  const glowMaterial = useRef<THREE.MeshBasicMaterial>(null)

  const idleColor = useMemo(
    () => new THREE.Color('#3fb8af'),
    [],
  )

  const targetColor = useMemo(
    () => new THREE.Color(),
    [],
  )

  const glowTexture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 256

    const ctx = canvas.getContext('2d')!
    const gradient = ctx.createRadialGradient(
      128, 128, 5,
      128, 128, 128,
    )

    gradient.addColorStop(0, 'rgba(63,184,175,0.16)')
    gradient.addColorStop(0.4, 'rgba(63,184,175,0.07)')
    gradient.addColorStop(1, 'rgba(63,184,175,0)')

    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 256, 256)

    return new THREE.CanvasTexture(canvas)
  }, [])

  useEffect(
    () => () => glowTexture.dispose(),
    [glowTexture],
  )

  useFrame(() => {
    if (!fill.current || !glowMaterial.current) return

    targetColor.copy(
      shared.running ? shared.core : idleColor,
    )

    fill.current.color.lerp(targetColor, 0.04)

    const targetIntensity = shared.running ? 9 : 5

    fill.current.intensity +=
      (targetIntensity - fill.current.intensity) * 0.05

    const targetOpacity = shared.running ? 0.28 : 0.15

    glowMaterial.current.opacity +=
      (targetOpacity - glowMaterial.current.opacity) * 0.05
  })

  return (
    <>
      <pointLight
        ref={fill}
        position={[-3, 4, 2]}
        color="#3fb8af"
        intensity={5}
        distance={12}
        decay={2}
      />

      <mesh
        rotation-x={-Math.PI / 2}
        position-y={0.035}
      >
        <planeGeometry args={[9, 9]} />
        <meshBasicMaterial
          ref={glowMaterial}
          map={glowTexture}
          transparent
          opacity={0.15}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </>
  )
}

/* ---------- textures and labels ---------- */

function radialTexture(
  stops: [number, string][],
  size: number,
) {
  const c = document.createElement('canvas')
  c.width = c.height = size

  const g = c.getContext('2d')!

  const grd = g.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2,
  )

  for (const [o, col] of stops) {
    grd.addColorStop(o, col)
  }

  g.fillStyle = grd
  g.fillRect(0, 0, size, size)

  return new THREE.CanvasTexture(c)
}

function textTexture(text: string, color: string) {
  const c = document.createElement('canvas')

  c.width = Math.max(256, text.length * 46)
  c.height = 128

  const g = c.getContext('2d')!

  const family = getComputedStyle(
    document.documentElement,
  )
    .getPropertyValue('--font-jetbrains-mono')
    .trim()

  g.font = `600 64px ${
    family ? `${family}, ` : ''
  }ui-monospace, monospace`

  g.fillStyle = color
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, c.width / 2, 64)

  const texture = new THREE.CanvasTexture(c)
  texture.colorSpace = THREE.SRGBColorSpace

  return {
    texture,
    aspect: c.width / 256,
  }
}

function TextSprite({
  text,
  color,
  size,
  position,
  materialRef,
}: {
  text: string
  color: string
  size: number
  position: [number, number, number]
  materialRef?: RefObject<THREE.SpriteMaterial | null>
}) {
  const { texture, aspect } = useMemo(
    () => textTexture(text, color),
    [text, color],
  )

  useEffect(
    () => () => texture.dispose(),
    [texture],
  )

  return (
    <sprite
      position={position}
      scale={[size * 2 * aspect, size, 1]}
    >
      <spriteMaterial
        ref={materialRef}
        map={texture}
        transparent
        depthWrite={false}
      />
    </sprite>
  )
}

/* ---------- CPU chip and circuit ---------- */

const PINS_PER_SIDE = 12

function pinLayout() {
  const pins: {
    position: [number, number, number]
    rotation: number
  }[] = []

  const ends: {
    x: number
    z: number
    ox: number
    oz: number
    px: number
    pz: number
  }[] = []

  for (let side = 0; side < 4; side++) {
    const ang = (side * Math.PI) / 2
    const ox = Math.sin(ang)
    const oz = Math.cos(ang)

    for (let i = 0; i < PINS_PER_SIDE; i++) {
      const u =
        (i - (PINS_PER_SIDE - 1) / 2) * 0.3

      pins.push({
        position: [
          ox * 2.25 + oz * u,
          0.03,
          oz * 2.25 - ox * u,
        ],
        rotation: ang,
      })

      ends.push({
        x: ox * 2.45 + oz * u,
        z: oz * 2.45 - ox * u,
        ox,
        oz,
        px: oz,
        pz: -ox,
      })
    }
  }

  return { pins, ends }
}

function Chip({ shared }: { shared: Shared }) {
  const die = useRef<THREE.MeshStandardMaterial>(null)

  const { pins } = useMemo(pinLayout, [])

  const pinGeo = useMemo(
    () => new THREE.BoxGeometry(0.1, 0.06, 0.38),
    [],
  )

  const pinMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#c9a54a',
        metalness: 1,
        roughness: 0.25,
      }),
    [],
  )

  useEffect(
    () => () => {
      pinGeo.dispose()
      pinMat.dispose()
    },
    [pinGeo, pinMat],
  )

  useFrame(({ clock }) => {
    if (!die.current) return

    die.current.emissive.lerp(shared.core, 0.1)

    const pulse =
      Math.sin(clock.elapsedTime * 8) * 0.15

    die.current.emissiveIntensity = shared.running
      ? 1.25 + pulse
      : 0.35
  })

  return (
    <group>
      <RoundedBox
        args={[4.2, 0.35, 4.2]}
        radius={0.12}
        smoothness={5}
      >
        <meshStandardMaterial
          color="#13202e"
          roughness={0.3}
          metalness={0.9}
        />
      </RoundedBox>

      <RoundedBox
        args={[3.15, 0.18, 3.15]}
        radius={0.12}
        smoothness={5}
        position-y={0.25}
      >
        <meshStandardMaterial
          color="#263b4c"
          roughness={0.2}
          metalness={1}
        />
      </RoundedBox>

      <RoundedBox
        args={[2.75, 0.12, 2.75]}
        radius={0.08}
        smoothness={5}
        position-y={0.37}
      >
        <meshStandardMaterial
          color="#071722"
          roughness={0.3}
          metalness={0.85}
        />
      </RoundedBox>

      <mesh position-y={0.48}>
        <boxGeometry args={[1.5, 0.1, 1.5]} />
        <meshStandardMaterial
          ref={die}
          color="#0e2a2a"
          emissive="#3fb8af"
          emissiveIntensity={0.35}
          roughness={0.2}
          metalness={0.45}
        />
      </mesh>

      <TextSprite
        text="CPU"
        color="#CFE9E6"
        size={0.55}
        position={[0, 0.9, 1.9]}
      />

      {pins.map((p, i) => (
        <mesh
          key={i}
          geometry={pinGeo}
          material={pinMat}
          position={p.position}
          rotation-y={p.rotation}
        />
      ))}

      {[-1, 1].map((x) =>
        [-1, 1].map((z) => (
          <mesh
            key={`${x}-${z}`}
            position={[x * 1.3, 0.37, z * 1.3]}
            rotation-x={Math.PI / 2}
          >
            <cylinderGeometry
              args={[0.07, 0.07, 0.035, 16]}
            />
            <meshStandardMaterial
              color="#8a9aad"
              metalness={1}
              roughness={0.2}
            />
          </mesh>
        )),
      )}
    </group>
  )
}

/* ---------- processor energy rings ---------- */

function CoreHalo({ shared }: { shared: Shared }) {
  const outer = useRef<THREE.MeshBasicMaterial>(null)
  const inner = useRef<THREE.MeshBasicMaterial>(null)
  const group = useRef<THREE.Group>(null)

  const idleColor = useMemo(
    () => new THREE.Color('#3fb8af'),
    [],
  )

  const targetColor = useMemo(
    () => new THREE.Color(),
    [],
  )

  useFrame(({ clock }) => {
    const t = clock.elapsedTime

    if (!outer.current || !inner.current || !group.current) {
      return
    }

    targetColor.copy(
      shared.running ? shared.core : idleColor,
    )

    outer.current.color.lerp(targetColor, 0.08)
    inner.current.color.lerp(targetColor, 0.08)

    const pulse = Math.sin(t * 3) * 0.5 + 0.5

    outer.current.opacity = shared.running
      ? 0.35 + pulse * 0.25
      : 0.12

    inner.current.opacity = shared.running
      ? 0.55 + pulse * 0.25
      : 0.2

    group.current.rotation.y = shared.running
      ? t * 0.35
      : t * 0.08
  })

  return (
    <group ref={group}>
      <mesh
        rotation-x={Math.PI / 2}
        position-y={0.08}
      >
        <torusGeometry args={[1.9, 0.025, 8, 120]} />
        <meshBasicMaterial
          ref={outer}
          color="#3fb8af"
          transparent
          opacity={0.12}
          depthWrite={false}
        />
      </mesh>

      <mesh
        rotation-x={Math.PI / 2}
        position-y={0.09}
      >
        <torusGeometry args={[1.25, 0.018, 8, 120]} />
        <meshBasicMaterial
          ref={inner}
          color="#3fb8af"
          transparent
          opacity={0.2}
          depthWrite={false}
        />
      </mesh>

      {[0, 1, 2, 3].map((i) => {
        const angle = (i / 4) * Math.PI * 2

        return (
          <mesh
            key={i}
            position={[
              Math.sin(angle) * 1.9,
              0.1,
              Math.cos(angle) * 1.9,
            ]}
          >
            <sphereGeometry args={[0.055, 12, 12]} />
            <meshBasicMaterial
              color="#7fd6cf"
              transparent
              opacity={0.8}
            />
          </mesh>
        )
      })}
    </group>
  )
}

/* ---------- process-start shockwave ---------- */

function Shockwave({
  shared,
  reduced,
}: {
  shared: Shared
  reduced: boolean
}) {
  const ring = useRef<THREE.Mesh>(null)
  const material = useRef<THREE.MeshBasicMaterial>(null)

  const previousPid = useRef<string | null>(null)
  const elapsed = useRef(SHOCKWAVE_DURATION)

  const shockColor = useRef(
    new THREE.Color('#3fb8af'),
  )

  useFrame((_, delta) => {
    if (!ring.current || !material.current) return

    const currentPid = shared.runningPid

    const processChanged =
      currentPid !== null &&
      currentPid !== previousPid.current

    previousPid.current = currentPid

    if (reduced) {
      elapsed.current = SHOCKWAVE_DURATION
      ring.current.visible = false
      material.current.opacity = 0
      return
    }

    if (processChanged) {
      elapsed.current = 0
      shockColor.current.copy(shared.core)
      material.current.color.copy(shockColor.current)

      ring.current.scale.setScalar(0.2)
      ring.current.visible = true
    }

    if (elapsed.current >= SHOCKWAVE_DURATION) {
      ring.current.visible = false
      material.current.opacity = 0
      return
    }

    elapsed.current += delta

    const progress = Math.min(
      elapsed.current / SHOCKWAVE_DURATION,
      1,
    )

    const expansion = 0.2 + progress * SHOCKWAVE_MAX_RADIUS
    const fade = Math.pow(1 - progress, 1.35)

    ring.current.scale.setScalar(expansion)
    material.current.opacity = 0.9 * fade
    material.current.color.copy(shockColor.current)

    if (progress >= 1) {
      ring.current.visible = false
      material.current.opacity = 0
    }
  })

  return (
    <mesh
      ref={ring}
      rotation-x={-Math.PI / 2}
      position-y={0.14}
      scale={0.2}
      visible={false}
    >
      <torusGeometry args={[1, 0.025, 12, 160]} />
      <meshBasicMaterial
        ref={material}
        color="#3fb8af"
        transparent
        opacity={0}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </mesh>
  )
}

/* ---------- animated circuit traces ---------- */

function Traces({
  shared,
  reduced,
}: {
  shared: Shared
  reduced: boolean
}) {
  const built = useMemo(() => {
    const { ends } = pinLayout()
    const group = new THREE.Group()

    const lineMat = new THREE.LineBasicMaterial({
      color: TRACE_IDLE,
      transparent: true,
      opacity: 0.9,
    })

    const padMat = new THREE.MeshBasicMaterial({
      color: '#2f6b72',
    })

    const padGeo = new THREE.CircleGeometry(0.09, 16)

    const pulseTex = radialTexture(
      [
        [0, 'rgba(255,255,255,1)'],
        [0.3, 'rgba(127,214,207,.8)'],
        [1, 'rgba(127,214,207,0)'],
      ],
      64,
    )

    const traces = ends
      .filter((_, i) => i % 2 === 0)
      .map((p) => {
        const l1 = 1.2 + Math.random() * 2.5

        const l2 =
          (Math.random() < 0.5 ? -1 : 1) *
          (0.6 + Math.random() * 1.8)

        const l3 = 2 + Math.random() * 6
        const a2 = l1 + Math.abs(l2)

        const pts = [
          new THREE.Vector3(p.x, 0.02, p.z),
          new THREE.Vector3(
            p.x + p.ox * l1,
            0.02,
            p.z + p.oz * l1,
          ),
          new THREE.Vector3(
            p.x + p.ox * a2 + p.px * l2,
            0.02,
            p.z + p.oz * a2 + p.pz * l2,
          ),
          new THREE.Vector3(
            p.x + p.ox * (a2 + l3) + p.px * l2,
            0.02,
            p.z + p.oz * (a2 + l3) + p.pz * l2,
          ),
        ]

        group.add(
          new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(pts),
            lineMat,
          ),
        )

        const pad = new THREE.Mesh(padGeo, padMat)
        pad.rotation.x = -Math.PI / 2
        pad.position.copy(pts[3]).setY(0.025)
        group.add(pad)

        const lens = pts
          .slice(1)
          .map((pt, k) => pt.distanceTo(pts[k]))

        const pulse = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: pulseTex,
            color: '#7fd6cf',
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
        )

        pulse.scale.setScalar(0.45)
        group.add(pulse)

        return {
          pts,
          lens,
          total: lens.reduce((a, b) => a + b, 0),
          pulse,
          speed: 1.5 + Math.random() * 2,
          offset: Math.random() * 10,
        }
      })

    return {
      group,
      traces,
      lineMat,
      padMat,
      padGeo,
      pulseTex,
    }
  }, [])

  useEffect(
    () => () => {
      built.group.traverse((o) => {
        if (o instanceof THREE.Line) {
          o.geometry.dispose()
        }

        if (o instanceof THREE.Sprite) {
          o.material.dispose()
        }
      })

      built.lineMat.dispose()
      built.padMat.dispose()
      built.padGeo.dispose()
      built.pulseTex.dispose()
    },
    [built],
  )

  const traceTarget = useMemo(
    () => new THREE.Color(),
    [],
  )

  const padTarget = useMemo(
    () => new THREE.Color(),
    [],
  )

  const idlePad = useMemo(
    () => new THREE.Color('#2f6b72'),
    [],
  )

  useFrame(({ clock }) => {
    const t = clock.elapsedTime

    traceTarget.copy(
      shared.running ? shared.core : TRACE_IDLE,
    )

    if (shared.running) {
      traceTarget.multiplyScalar(0.45)
    }

    padTarget.copy(
      shared.running ? shared.core : idlePad,
    )

    built.lineMat.color.lerp(traceTarget, 0.05)
    built.padMat.color.lerp(padTarget, 0.05)

    built.lineMat.opacity +=
      ((shared.running ? 1 : 0.9) -
        built.lineMat.opacity) *
      0.05

    for (const tr of built.traces) {
      let d =
        (t * tr.speed + tr.offset) %
        (tr.total + 2)

      tr.pulse.visible = d <= tr.total && !reduced

      if (tr.pulse.visible) {
        let k = 0

        while (
          k < tr.lens.length - 1 &&
          d > tr.lens[k]
        ) {
          d -= tr.lens[k++]
        }

        tr.pulse.position
          .copy(tr.pts[k])
          .lerp(
            tr.pts[k + 1],
            Math.min(d / tr.lens[k], 1),
          )
          .setY(0.08)
      }

      tr.pulse.scale.setScalar(
        shared.cursor.distanceTo(tr.pts[1]) < 4
          ? 0.75
          : 0.45,
      )

      tr.pulse.material.color.lerp(shared.core, 0.05)
    }
  })

  return <primitive object={built.group} />
}

/* ---------- queue rings ---------- */

function Rings() {
  return (
    <group>
      <mesh rotation-x={Math.PI / 2} position-y={0.05}>
        <torusGeometry args={[RING_R, 0.025, 8, 160]} />
        <meshBasicMaterial
          color="#3fb8af"
          transparent
          opacity={0.45}
        />
      </mesh>

      <mesh rotation-x={Math.PI / 2} position-y={0.05}>
        <torusGeometry args={[DONE_R, 0.015, 8, 200]} />
        <meshBasicMaterial
          color="#8a9aad"
          transparent
          opacity={0.25}
        />
      </mesh>

      <TextSprite
        text="READY QUEUE"
        color="#5FC7BE"
        size={0.5}
        position={[0, 0.35, RING_R + 0.6]}
      />

      <TextSprite
        text="TERMINATED"
        color="#8A9AAD"
        size={0.45}
        position={[0, 0.35, DONE_R + 0.6]}
      />
    </group>
  )
}

/* ---------- CPU execution beam ---------- */

function Beam({ shared }: { shared: Shared }) {
  const mat = useRef<THREE.MeshBasicMaterial>(null)

  useFrame(() => {
    if (!mat.current) return

    mat.current.color.lerp(shared.core, 0.1)

    mat.current.opacity +=
      ((shared.running ? 0.22 : 0) -
        mat.current.opacity) *
      0.1
  })

  return (
    <mesh position-y={1.45}>
      <cylinderGeometry args={[0.18, 0.55, 2, 24, 1, true]} />
      <meshBasicMaterial
        ref={mat}
        color="#3fb8af"
        transparent
        opacity={0}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </mesh>
  )
}

/* ---------- process tokens and completion effects ---------- */

const easeOut = (x: number) =>
  1 - Math.pow(1 - Math.min(Math.max(x, 0), 1), 3)

function Tokens({
  result,
  store,
  reduced,
}: {
  result: ScheduleResult
  store: PlaybackStore
  reduced: boolean
}) {
  const items = useMemo(
    () =>
      result.results.map((r, i, all) => {
        const angle = (i / all.length) * Math.PI * 2

        return {
          pid: r.pid,
          arrival: r.arrival,
          completion: r.completion,
          color: processColor(r.pid),
          start: [
            Math.sin(angle) * NEW_R,
            0.8,
            Math.cos(angle) * NEW_R,
          ] as [number, number, number],
        }
      }),
    [result],
  )

  const holders = useRef<(THREE.Group | null)[]>([])
  const bodies = useRef<(THREE.Mesh | null)[]>([])
  const shadows = useRef<(THREE.Mesh | null)[]>([])

  const effectGroups = useRef<(THREE.Group | null)[]>([])
  const effectRings = useRef<(THREE.Mesh | null)[]>([])
  const particles = useRef<(THREE.Mesh | null)[][]>([])

  const previousDone = useRef<boolean[]>(
    items.map(() => false),
  )

  const effectStarted = useRef<number[]>(
    items.map(() => -1),
  )

  const labels = useMemo(
    () =>
      items.map(() => ({
        current: null as THREE.SpriteMaterial | null,
      })),
    [items],
  )

  const shadowTex = useMemo(
    () =>
      radialTexture(
        [
          [0, 'rgba(0,0,0,.75)'],
          [1, 'rgba(0,0,0,0)'],
        ],
        128,
      ),
    [],
  )

  useEffect(
    () => () => shadowTex.dispose(),
    [shadowTex],
  )

  const born = useRef<number | null>(null)
  const target = useMemo(() => new THREE.Vector3(), [])

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime

    if (born.current === null) born.current = t

    const since = t - born.current
    const { time: playT, duration } = store.snapshot

    const runningPid =
      playT < duration
        ? runningPidAt(result.gantt, playT)
        : null

    const ready = items.filter(
      (k) =>
        k.pid !== runningPid &&
        k.arrival <= playT &&
        k.completion > playT,
    )

    const done = items.filter(
      (k) => k.completion <= playT,
    )

    const spin = reduced ? 0 : t * 0.25
    const movementSmooth = 1 - Math.exp(-4.5 * delta)

    items.forEach((k, i) => {
      const holder = holders.current[i]
      const body = bodies.current[i]
      const shadow = shadows.current[i]

      if (!holder || !body || !shadow) return

      const mat =
        body.material as THREE.MeshStandardMaterial

      const bob = reduced
        ? 0
        : Math.sin(t * 1.6 + i * 1.3) * 0.15

      let scale = 1
      let glow = 0.15
      let alpha = 1

      const running = k.pid === runningPid
      const isDone = k.completion <= playT

      // Detect a new process completion.
      if (isDone && !previousDone.current[i]) {
        effectStarted.current[i] = t
      }

      // Reset completion effects when playback moves backward.
      if (!isDone) {
        effectStarted.current[i] = -1
      }

      previousDone.current[i] = isDone

      if (running) {
        target.set(0, 2.9 + bob, 0)
        scale = 1.35
        glow = 0.9
      } else if (isDone) {
        const ang =
          (done.indexOf(k) / Math.max(done.length, 1)) *
            Math.PI *
            2 +
          spin * 0.4

        target.set(
          Math.sin(ang) * DONE_R,
          0.6 + bob * 0.5,
          Math.cos(ang) * DONE_R,
        )

        scale = 0.7
        glow = 0.05
        alpha = 0.45
      } else if (k.arrival <= playT) {
        const ang =
          (ready.indexOf(k) / Math.max(ready.length, 1)) *
            Math.PI *
            2 +
          spin

        target.set(
          Math.sin(ang) * RING_R,
          1 + bob,
          Math.cos(ang) * RING_R,
        )
      } else {
        const ang =
          (i / items.length) * Math.PI * 2 -
          spin * 0.3

        target.set(
          Math.sin(ang) * NEW_R,
          0.7 + bob * 0.5,
          Math.cos(ang) * NEW_R,
        )

        scale = 0.6
        alpha = 0.3
      }

      const intro = easeOut(
        (since - i * 0.08) / 0.8,
      )

      // Smooth movement between process states.
      holder.position.lerp(target, movementSmooth)

      const sc =
        holder.scale.x +
        (scale * intro - holder.scale.x) * 0.1

      holder.scale.setScalar(Math.max(sc, 0.001))

      body.rotation.y += reduced
        ? 0
        : running
          ? 0.04
          : 0.008

      body.rotation.x =
        running && !reduced
          ? Math.sin(t * 2) * 0.25
          : 0

      mat.emissiveIntensity +=
        (glow - mat.emissiveIntensity) * 0.12

      mat.opacity +=
        (alpha - mat.opacity) * 0.1

      const label = labels[i].current

      if (label) label.opacity = mat.opacity

      shadow.position.set(
        holder.position.x,
        0.03,
        holder.position.z,
      )

      ;(
        shadow.material as THREE.MeshBasicMaterial
      ).opacity =
        0.7 *
        mat.opacity *
        Math.max(
          0,
          1 - (holder.position.y - 0.8) * 0.3,
        )

      // --------------------------------
      // PROCESS COMPLETION VISUAL EFFECTS
      // --------------------------------

      const effectGroup = effectGroups.current[i]
      const ring = effectRings.current[i]

      if (!effectGroup || !ring) return

      const started = effectStarted.current[i]

      if (started < 0 || reduced) {
        effectGroup.visible = false
        return
      }

      const elapsed = t - started

      if (elapsed >= COMPLETION_DURATION) {
        effectGroup.visible = false

        const ringMaterial =
          ring.material as THREE.MeshBasicMaterial

        ringMaterial.opacity = 0
        return
      }

      effectGroup.visible = true

      const progress = Math.min(
        elapsed / COMPLETION_DURATION,
        1,
      )

      // 1. Expanding glowing completion ring.
      const ringScale = 1 + progress * 3.5

      ring.scale.setScalar(ringScale)

      const ringMaterial =
        ring.material as THREE.MeshBasicMaterial

      ringMaterial.color.set(k.color)

      ringMaterial.opacity =
        Math.pow(1 - progress, 1.4) * 0.95

      // 2. Particle burst spreading outward.
      const processParticles = particles.current[i] ?? []

      processParticles.forEach((particle, particleIndex) => {
        if (!particle) return

        const angle =
          (particleIndex / COMPLETION_PARTICLES) *
          Math.PI *
          2

        const height =
          Math.sin(angle * 2 + i) * 0.55

        const distance =
          0.2 + progress * 2.1

        particle.position.set(
          Math.cos(angle) * distance,
          height * progress + 0.15,
          Math.sin(angle) * distance,
        )

        const particleMaterial =
          particle.material as THREE.MeshBasicMaterial

        particleMaterial.color.set(k.color)

        particleMaterial.opacity =
          Math.pow(1 - progress, 1.5) * 0.95

        particle.scale.setScalar(
          Math.max(0.05, 1 - progress),
        )
      })
    })
  })

  return (
    <group>
      {items.map((k, i) => (
        <group key={k.pid}>
          <group
            ref={(el) => {
              holders.current[i] = el
            }}
            position={k.start}
            scale={0.001}
          >
            <RoundedBox
              ref={(el: THREE.Mesh | null) => {
                bodies.current[i] = el
              }}
              args={[0.9, 0.9, 0.9]}
              radius={0.22}
              smoothness={4}
            >
              <meshStandardMaterial
                color={k.color}
                emissive={k.color}
                emissiveIntensity={0.15}
                roughness={0.25}
                metalness={0.3}
                transparent
              />
            </RoundedBox>

            <TextSprite
              text={k.pid}
              color={k.color}
              size={0.6}
              position={[0, 1, 0]}
              materialRef={labels[i]}
            />

            {/* Completion ring and particles */}
            <group
              ref={(el) => {
                effectGroups.current[i] = el
              }}
              visible={false}
            >
              <mesh
                ref={(el) => {
                  effectRings.current[i] = el
                }}
                rotation-x={-Math.PI / 2}
                position-y={-0.42}
              >
                <torusGeometry
                  args={[0.55, 0.035, 10, 48]}
                />

                <meshBasicMaterial
                  color={k.color}
                  transparent
                  opacity={0}
                  depthWrite={false}
                  blending={THREE.AdditiveBlending}
                  toneMapped={false}
                />
              </mesh>

              {Array.from(
                { length: COMPLETION_PARTICLES },
                (_, particleIndex) => (
                  <mesh
                    key={particleIndex}
                    ref={(el) => {
                      if (!particles.current[i]) {
                        particles.current[i] = []
                      }

                      particles.current[i][particleIndex] = el
                    }}
                  >
                    <sphereGeometry
                      args={[0.09, 8, 8]}
                    />

                    <meshBasicMaterial
                      color={k.color}
                      transparent
                      opacity={0}
                      depthWrite={false}
                      blending={THREE.AdditiveBlending}
                      toneMapped={false}
                    />
                  </mesh>
                ),
              )}
            </group>
          </group>

          <mesh
            ref={(el) => {
              shadows.current[i] = el
            }}
            rotation-x={-Math.PI / 2}
          >
            <planeGeometry args={[1.5, 1.5]} />

            <meshBasicMaterial
              map={shadowTex}
              transparent
              depthWrite={false}
              opacity={0}
            />
          </mesh>
        </group>
      ))}
    </group>
  )
}
