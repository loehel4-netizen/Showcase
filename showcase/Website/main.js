(() => {
  const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const arrow = (up) => `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${up ? 'M5 15 15 5M7 5h8v8' : 'M3 10h14m-5-5 5 5-5 5'}"/></svg>`

  /* ---------- Demos listed in demos.js ---------- */
  const palette = ['#b6ff38', '#ff715b', '#a992ff', '#55d9ff', '#ffcf45', '#ff78c6']
  const categoryNames = { 'ui-ux': 'UI / UX', 'website-layout': 'Website Layout' }
  const titleCase = (slug) => slug.split(/[-_\s]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')

  const added = (window.SHOWCASE_DEMOS || [])
    .filter((demo) => demo && typeof demo.folder === 'string' && demo.folder.includes('/'))
    .map((demo, index) => {
      const [category, slug] = demo.folder.split('/')
      return {
        id: String(index + 1).padStart(3, '0'),
        title: demo.title || titleCase(slug),
        category: categoryNames[category] || titleCase(category),
        color: demo.color || palette[index % palette.length],
        note: demo.note || '',
        src: `../demos/${demo.folder.replace(/^\/+|\/+$/g, '')}/index.html`,
      }
    })

  const experiments = added
  const filters = ['All experiments', ...new Set(['Motion', 'Interaction', 'UI / UX', 'Website Layout', ...experiments.map((e) => e.category)])]
  let filter = 'All experiments'

  /* ---------- Rendering ---------- */
  function demoHTML(exp, interactive = false) {
    const style = `--accent:${esc(exp.color)}`
    const attrs = interactive ? 'loading="eager"' : 'loading="lazy" tabindex="-1" aria-hidden="true"'
    return `<div class="demo frame-demo" style="${style}"><iframe src="${esc(exp.src)}" title="${esc(exp.title)}" ${attrs}></iframe></div>`
  }

  const grid = document.getElementById('grid')
  const filterRow = document.getElementById('filters')

  function renderFilters() {
    filterRow.innerHTML = filters.map((item) => `<button class="${item === filter ? 'active' : ''}" data-filter="${esc(item)}">${esc(item)}</button>`).join('')
  }

  function renderGrid() {
    const visible = filter === 'All experiments' ? experiments : experiments.filter((e) => e.category === filter)
    grid.innerHTML = visible.map((exp, index) => `
      <article style="--delay:${index * 45}ms">
        <button class="experiment-preview" data-id="${exp.id}" aria-label="Open ${esc(exp.title)}">
          ${demoHTML(exp)}
          <span class="open-control">OPEN ${arrow(true)}</span>
          <span class="experiment-id">EXP_${exp.id}</span>
        </button>
        <div class="experiment-meta"><h2>${esc(exp.title)}</h2><span>${esc(exp.category)}</span></div>
      </article>`).join('')
  }

  filterRow.addEventListener('click', (event) => {
    const button = event.target.closest('[data-filter]')
    if (!button) return
    filter = button.dataset.filter
    renderFilters()
    renderGrid()
  })

  /* ---------- Modal ---------- */
  const modalRoot = document.getElementById('modal-root')
  let lastFocus = null

  function closeModal() {
    if (!modalRoot.firstChild) return
    modalRoot.innerHTML = ''
    document.body.classList.remove('locked')
    window.removeEventListener('keydown', onKey)
    if (lastFocus) lastFocus.focus()
  }
  const onKey = (event) => event.key === 'Escape' && closeModal()

  function openModal(exp) {
    lastFocus = document.activeElement
    modalRoot.innerHTML = `
      <div class="modal-wrap">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <button class="modal-close">CLOSE [ESC]</button>
          <div class="modal-demo">${demoHTML(exp, true)}</div>
          <div class="modal-copy">
            <span>EXP_${exp.id} / ${esc(exp.category)}</span>
            <h2 id="modal-title">${esc(exp.title)}</h2>
            ${exp.note ? `<p>${esc(exp.note)}</p>` : ''}
            <a class="modal-open" href="${esc(exp.src)}" target="_blank" rel="noopener">OPEN IN NEW TAB ${arrow(true)}</a>
            <i style="background:${esc(exp.color)}"></i>
          </div>
        </div>
      </div>`
    document.body.classList.add('locked')
    window.addEventListener('keydown', onKey)
    const wrap = modalRoot.querySelector('.modal-wrap')
    wrap.addEventListener('mousedown', (event) => event.target === wrap && closeModal())
    modalRoot.querySelector('.modal-close').addEventListener('click', closeModal)
    modalRoot.querySelector('.modal-close').focus()
    const frame = modalRoot.querySelector('iframe')
    if (frame) {
      frame.addEventListener('load', () => {
        try { frame.contentWindow.addEventListener('keydown', onKey) } catch (error) { /* file:// pages can't share keys */ }
      })
    }
  }

  grid.addEventListener('click', (event) => {
    const card = event.target.closest('.experiment-preview')
    if (!card) return
    const exp = experiments.find((e) => e.id === card.dataset.id)
    if (exp) openModal(exp)
  })

  /* ---------- Playground ---------- */
  const playground = document.getElementById('playground')
  const xValue = playground.querySelector('.x-value')
  const yValue = playground.querySelector('.y-value')
  playground.addEventListener('pointermove', (event) => {
    const bounds = playground.getBoundingClientRect()
    const x = ((event.clientX - bounds.left) / bounds.width) * 100
    const y = ((event.clientY - bounds.top) / bounds.height) * 100
    playground.style.setProperty('--mouse-x', `${x}%`)
    playground.style.setProperty('--mouse-y', `${y}%`)
    xValue.textContent = Math.round(x * 10).toString().padStart(3, '0')
    yValue.textContent = Math.round(y * 10).toString().padStart(3, '0')
  })

  /* ---------- Ticker ----------
     One time-based loop moves the strip left at a constant speed, so it never restarts or jumps.
     "pitch" is the exact width of one copy of the text (measured, not guessed); when the strip has
     moved one pitch it wraps back by one pitch, which looks identical, so the loop is seamless. */
  const tickerTrack = document.querySelector('.ticker > div')
  const TICKER_SPEED = 110 // pixels per second
  let tickerSet = ''
  let tickerPitch = 1
  let tickerX = 0
  function fillTicker() {
    if (!tickerTrack) return
    if (!tickerSet) tickerSet = tickerTrack.innerHTML
    tickerTrack.innerHTML = tickerSet + tickerSet
    const half = tickerTrack.children.length / 2
    tickerPitch = tickerTrack.children[half].offsetLeft - tickerTrack.children[0].offsetLeft
    const copies = Math.ceil((window.innerWidth * 1.1) / tickerPitch) + 1
    tickerTrack.innerHTML = tickerSet.repeat(copies)
    tickerX %= tickerPitch
  }
  let tickerTimer
  window.addEventListener('resize', () => { clearTimeout(tickerTimer); tickerTimer = setTimeout(fillTicker, 150) })
  if (document.fonts) document.fonts.ready.then(fillTicker)

  if (tickerTrack && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    let tickerLast = performance.now()
    let tickerVisible = true
    new IntersectionObserver(([entry]) => (tickerVisible = entry.isIntersecting)).observe(tickerTrack.parentElement)
    const tickerStep = (now) => {
      const dt = Math.min((now - tickerLast) / 1000, 0.1)
      tickerLast = now
      if (tickerVisible) {
        tickerX = (tickerX + TICKER_SPEED * dt) % tickerPitch
        tickerTrack.style.transform = `translate3d(${-tickerX}px, 0, 0)`
      }
      requestAnimationFrame(tickerStep)
    }
    requestAnimationFrame(tickerStep)
  }

  /* ---------- Header: hides while scrolling down, comes back on scroll up (always shown near the top) ---------- */
  const header = document.querySelector('header')
  let lastY = window.scrollY
  let headerTick = false
  window.addEventListener('scroll', () => {
    if (headerTick) return
    headerTick = true
    requestAnimationFrame(() => {
      const y = window.scrollY
      if (y < 80 || y < lastY - 6) header.classList.remove('is-hidden')
      else if (y > lastY + 6) header.classList.add('is-hidden')
      if (Math.abs(y - lastY) > 6) lastY = y
      headerTick = false
    })
  }, { passive: true })
  header.addEventListener('focusin', () => header.classList.remove('is-hidden'))

  /* ---------- Start ---------- */
  document.getElementById('count').textContent = String(experiments.length).padStart(2, '0')
  document.getElementById('year').textContent = new Date().getFullYear()
  renderFilters()
  renderGrid()
  fillTicker()
})()
