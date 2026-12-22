/* ---------- Playground 3D model ----------
   Drag to rotate, wheel to zoom (while the mouse is over the model). No auto-spin: after you let go,
   the view eases back to the starting angle.
   Models come from window.PLAYGROUND_MODELS (model-data.js) and swap automatically every 30 seconds.
   A progress bar shows the countdown, only while the pointer is over the playground.
   three.js comes from the CDN listed in the importmap in index.html (needs internet). */
;(async () => {
  const stage = document.getElementById('playground-model')
  const models = window.PLAYGROUND_MODELS
  if (!stage || !models || !models.length) return

  const playground = document.getElementById('playground')
  const credit = playground.querySelector('.model-credit')
  const INTERVAL = 30000

  const status = document.createElement('b')
  status.textContent = 'LOADING MODEL...'
  stage.appendChild(status)

  try {
    const THREE = await import('three')
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
    const { OrbitControls } = await import('three/addons/controls/OrbitControls.js')

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    stage.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    scene.add(new THREE.AmbientLight(0xffffff, 1.6))
    const key = new THREE.DirectionalLight(0xffffff, 2.2)
    key.position.set(2, 3, 4)
    scene.add(key)

    const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 1000)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableZoom = false // zoom is handled below so it can ease smoothly
    controls.enablePan = false
    controls.enableDamping = true
    controls.autoRotate = false

    // Ease back to the starting angle a moment after the user lets go (zoom level is left alone)
    const home = new THREE.Spherical()
    let returnAt = Infinity
    controls.addEventListener('start', () => (returnAt = Infinity))
    controls.addEventListener('end', () => (returnAt = performance.now() + 900))
    // Let touch users still scroll the page vertically; horizontal drag spins the model
    renderer.domElement.style.touchAction = 'pan-y'

    // Smooth zoom: the wheel moves a target distance, and the camera glides toward it every frame
    const ZOOM_STEP = 0.001 // bigger = each wheel notch zooms more
    const ZOOM_EASE = 7 // bigger = snappier glide, smaller = floatier
    let zoomMin = 0, zoomMax = Infinity, zoomTarget = 1
    renderer.domElement.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault()
        const delta = event.deltaY * (event.deltaMode === 1 ? 16 : 1)
        zoomTarget = Math.min(zoomMax, Math.max(zoomMin, zoomTarget * Math.exp(delta * ZOOM_STEP)))
      },
      { passive: false }
    )

    // Camera framing: tweak these two numbers to taste
    const FOCUS = 0.78 // where the camera looks: 0 = feet, 1 = top of head
    const FILL = 0.5 // how much of the model's height is visible: smaller = closer

    let model = null
    let mixer = null

    function disposeModel(root) {
      root.traverse((obj) => {
        if (!obj.isMesh) return
        obj.geometry.dispose()
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
        mats.forEach((m) => {
          Object.values(m).forEach((v) => v && v.isTexture && v.dispose())
          m.dispose()
        })
      })
    }

    async function show(entry) {
      // Embedded base64 -> ArrayBuffer (works even when index.html is opened by double-click)
      const bin = atob(entry.data)
      const buffer = Uint8Array.from(bin, (ch) => ch.charCodeAt(0)).buffer
      const gltf = await new Promise((resolve, reject) => new GLTFLoader().parse(buffer, '', resolve, reject))

      if (model) {
        scene.remove(model)
        disposeModel(model)
      }
      model = gltf.scene
      scene.add(model)

      // The file marks its material as blended + double-sided, which sorts badly on one skinned mesh
      // (tail, mouth and other spots look see-through). Draw it as solid and cut out transparent pixels instead.
      model.traverse((obj) => {
        if (!obj.isMesh) return
        obj.frustumCulled = false
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
        mats.forEach((m) => {
          m.transparent = false
          m.depthWrite = true
          m.depthTest = true
          m.alphaTest = 0.5
          m.needsUpdate = true
        })
      })

      // Apply the pose first, so the size we measure is the posed model (not the raw mesh)
      mixer = gltf.animations.length ? new THREE.AnimationMixer(model) : null
      if (mixer) {
        mixer.clipAction(gltf.animations[0]).play()
        mixer.update(0)
      }
      model.updateMatrixWorld(true)

      const box = new THREE.Box3().setFromObject(model, true) // precise = includes skinning
      const size = box.getSize(new THREE.Vector3())
      const center = box.getCenter(new THREE.Vector3())
      center.y = box.min.y + size.y * FOCUS
      const dist = (size.y * FILL) / (2 * Math.tan((camera.fov * Math.PI) / 360))
      camera.position.set(center.x, center.y, box.max.z + dist)
      controls.target.copy(center)
      zoomMin = dist * 0.45
      zoomMax = dist * 1.6
      zoomTarget = Math.min(zoomMax, Math.max(zoomMin, camera.position.distanceTo(center)))
      controls.update()
      home.setFromVector3(camera.position.clone().sub(controls.target))
      returnAt = Infinity

      if (credit) {
        credit.href = entry.url
        credit.textContent = `“${entry.title}” by ${entry.author}`
      }
    }

    function resize() {
      const w = stage.clientWidth, h = stage.clientHeight
      renderer.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    new ResizeObserver(resize).observe(stage)
    resize()

    await show(models[0])

    // Only render while the playground is on screen
    let visible = true
    new IntersectionObserver(([entry]) => (visible = entry.isIntersecting)).observe(stage)

    const clock = new THREE.Clock()
    renderer.setAnimationLoop(() => {
      if (!visible) return
      const dt = Math.min(clock.getDelta(), 0.1)
      if (mixer) mixer.update(dt)
      const offset0 = camera.position.clone().sub(controls.target)
      const radius = offset0.length()
      if (Math.abs(zoomTarget - radius) > radius * 0.0005) {
        offset0.setLength(radius + (zoomTarget - radius) * (1 - Math.exp(-dt * ZOOM_EASE)))
        camera.position.copy(controls.target).add(offset0)
      }
      if (performance.now() > returnAt) {
        const offset = camera.position.clone().sub(controls.target)
        const now = new THREE.Spherical().setFromVector3(offset)
        const k = 1 - Math.exp(-dt * 1.6)
        const dTheta = Math.atan2(Math.sin(home.theta - now.theta), Math.cos(home.theta - now.theta))
        const dPhi = home.phi - now.phi
        now.theta += dTheta * k
        now.phi += dPhi * k
        camera.position.copy(controls.target).add(offset.setFromSpherical(now))
        if (Math.abs(dTheta) < 0.0005 && Math.abs(dPhi) < 0.0005) returnAt = Infinity
      }
      controls.update()
      renderer.render(scene, camera)
    })

    status.remove()

    // Auto-change: next model every 30s. The bar is always running; CSS only reveals it on hover.
    if (models.length > 1) {
      const bar = document.createElement('div')
      bar.className = 'playground-progress'
      bar.setAttribute('aria-hidden', 'true')
      bar.innerHTML = '<i></i>'
      playground.appendChild(bar)
      const fill = bar.firstChild

      // Next button: skip ahead now (after the last model it wraps to the first); the 30s countdown restarts
      const button = document.createElement('button')
      button.className = 'playground-next'
      button.innerHTML = '<span>NEXT<em> MODEL</em></span> <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 10h14m-5-5 5 5-5 5" /></svg>'
      button.addEventListener('click', () => next())
      playground.appendChild(button)

      let index = 0
      let startedAt = performance.now()
      let swapping = false
      const next = () => {
        if (swapping) return
        swapping = true
        index = (index + 1) % models.length
        show(models[index])
          .catch((error) => console.error('Playground model failed to load:', error))
          .finally(() => {
            startedAt = performance.now()
            swapping = false
          })
      }
      const tick = () => {
        const p = Math.min((performance.now() - startedAt) / INTERVAL, 1)
        fill.style.transform = `scaleX(${p})`
        if (p >= 1) next()
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    }
  } catch (error) {
    console.error('Playground model failed to load:', error)
    status.textContent = 'MODEL FAILED TO LOAD / CHECK INTERNET'
  }
})()
