'use client'

import { useEffect, useRef } from 'react'

type Node = { x: number; y: number; r: number; vx: number; vy: number }

export function DecoyNetworkCanvas() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let raf = 0
    let nodes: Node[] = []
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    function resize() {
      const parent = canvas!.parentElement
      const w = parent?.clientWidth || 640
      const h = parent?.clientHeight || 220
      canvas!.width = Math.floor(w * dpr)
      canvas!.height = Math.floor(h * dpr)
      canvas!.style.width = `${w}px`
      canvas!.style.height = `${h}px`
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (!nodes.length) {
        nodes = Array.from({ length: 28 }, () => ({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 1.5 + Math.random() * 2.2,
          vx: (Math.random() - 0.5) * 0.35,
          vy: (Math.random() - 0.5) * 0.35,
        }))
      }
    }

    function tick() {
      const w = canvas!.clientWidth
      const h = canvas!.clientHeight
      ctx!.clearRect(0, 0, w, h)

      for (const node of nodes) {
        node.x += node.vx
        node.y += node.vy
        if (node.x < 0 || node.x > w) node.vx *= -1
        if (node.y < 0 || node.y > h) node.vy *= -1
      }

      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i]
          const b = nodes[j]
          const dx = a.x - b.x
          const dy = a.y - b.y
          const dist = Math.hypot(dx, dy)
          if (dist < 110) {
            const alpha = (1 - dist / 110) * 0.45
            ctx!.strokeStyle = `rgba(34, 224, 255, ${alpha})`
            ctx!.lineWidth = 1
            ctx!.beginPath()
            ctx!.moveTo(a.x, a.y)
            ctx!.lineTo(b.x, b.y)
            ctx!.stroke()
          }
        }
      }

      for (const node of nodes) {
        ctx!.beginPath()
        ctx!.fillStyle = 'rgba(47, 123, 255, 0.9)'
        ctx!.arc(node.x, node.y, node.r, 0, Math.PI * 2)
        ctx!.fill()
        ctx!.beginPath()
        ctx!.fillStyle = 'rgba(34, 224, 255, 0.25)'
        ctx!.arc(node.x, node.y, node.r * 3, 0, Math.PI * 2)
        ctx!.fill()
      }

      raf = requestAnimationFrame(tick)
    }

    resize()
    tick()
    window.addEventListener('resize', resize)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return <canvas ref={ref} className="h-full w-full" aria-hidden />
}
