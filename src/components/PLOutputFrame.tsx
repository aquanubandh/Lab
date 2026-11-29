import { useRef, useEffect } from 'react'

export interface PLDetection {
  // Normalised centre coords (0-1) relative to image
  cx: number
  cy: number
  // Normalised box dimensions (0-1) relative to image
  w: number
  h: number
  // 'active' = swimming upright, 'weak' = bent/slow
  status: 'active' | 'weak'
}

export interface PLCountResult {
  detections: PLDetection[]
  plStage: 'PL5' | 'PL8' | 'PL10' | 'PL12' | 'PL15'
  frameCount: number
  sampleVolumeMl: number
  bagVolumeMl: number
}

interface PLOutputFrameProps {
  imageUrl: string
  result: PLCountResult
}

export default function PLOutputFrame({ imageUrl, result }: PLOutputFrameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const img = new Image()
    img.onload = () => {
      // Render at full native image resolution so the output is as crisp as the original
      const fullW = img.naturalWidth
      const fullH = img.naturalHeight
      const displayW = container.clientWidth || 640
      const uiScale = fullW / displayW

      canvas.width = fullW
      canvas.height = fullH

      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'

      // Draw full-resolution aligned & masked image
      ctx.drawImage(img, 0, 0, fullW, fullH)

      // Draw standard YOLO bounding boxes scaled to full resolution
      ctx.strokeStyle = '#124BCF'
      ctx.lineWidth = Math.max(1.5, 1.5 * uiScale)

      result.detections.forEach((det) => {
        const boxW = (det.w || 0.04) * fullW
        const boxH = (det.h || 0.04) * fullH
        const x = det.cx * fullW - boxW / 2
        const y = det.cy * fullH - boxH / 2

        ctx.strokeRect(x, y, boxW, boxH)
      })

      // Total count badge (top-right) scaled to native image resolution
      const totalText = `${result.frameCount} PLs`
      const fontSize = Math.round(13 * uiScale)
      ctx.font = `bold ${fontSize}px Inter, sans-serif`
      const tw = ctx.measureText(totalText).width
      const padX = 10 * uiScale
      const badgeH = 28 * uiScale
      const badgeW = tw + padX * 2
      const badgeX = fullW - badgeW - 10 * uiScale
      const badgeY = 10 * uiScale

      ctx.fillStyle = '#0891b2'
      ctx.beginPath()
      ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 6 * uiScale)
      ctx.fill()

      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      ctx.fillText(totalText, badgeX + badgeW - padX, badgeY + badgeH / 2)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
    }
    img.src = imageUrl
  }, [imageUrl, result])

  return (
    <div ref={containerRef} className="relative rounded-2xl overflow-hidden shadow-lg border border-slate-200 dark:border-slate-700 animate-fade-in bg-white">
      <canvas ref={canvasRef} className="w-full h-auto block" />
    </div>
  )
}
