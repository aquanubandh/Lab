import { useRef, useState, useCallback, useEffect } from 'react'
import { UploadCloud, X, ZoomIn, ZoomOut, RotateCcw, Move } from 'lucide-react'

export interface CircleCrop {
  /** Center of image relative to circle center, normalised by baseScale * radius */
  offsetX: number
  offsetY: number
  /** Zoom factor >= 0.5 (1 = min(imgW, imgH) exactly spans the circle diameter) */
  zoom: number
}

export const DEFAULT_CIRCLE_CROP: CircleCrop = {
  offsetX: 0,
  offsetY: 0,
  zoom: 1,
}

/**
 * Renders the circularly aligned & white-masked image onto a square canvas of full resolution.
 */
export function renderAlignedCircleCanvas(
  img: HTMLImageElement,
  crop: CircleCrop
): HTMLCanvasElement {
  const natW = img.naturalWidth
  const natH = img.naturalHeight
  const minDim = Math.min(natW, natH)

  // Output canvas size keeps native pixel resolution (capped at 4096 to avoid browser memory limits)
  const outSize = Math.min(4096, Math.max(1024, Math.round(minDim)))
  const radius = outSize / 2
  const cx = radius
  const cy = radius

  const canvas = document.createElement('canvas')
  canvas.width = outSize
  canvas.height = outSize
  const ctx = canvas.getContext('2d')!

  // 1. Fill entire canvas with pure white (whitened outside circle & behind image)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, outSize, outSize)

  // 2. Clip to the alignment circle
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.closePath()
  ctx.clip()

  // 3. Draw transformed image inside the circle at full quality
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  // At zoom=1, minDim spans 2 * radius (= outSize)
  const baseScale = outSize / minDim
  const scale = baseScale * crop.zoom

  const drawW = natW * scale
  const drawH = natH * scale
  const drawX = cx - drawW / 2 + crop.offsetX * radius
  const drawY = cy - drawH / 2 + crop.offsetY * radius

  ctx.drawImage(img, drawX, drawY, drawW, drawH)
  ctx.restore()

  return canvas
}

interface ImageUploadZoneProps {
  onImageSelected: (file: File, previewUrl: string) => void
  previewUrl: string | null
  onClear: () => void
  crop: CircleCrop
  onCropChange: (crop: CircleCrop) => void
  disabled?: boolean
}

export default function ImageUploadZone({
  onImageSelected,
  previewUrl,
  onClear,
  crop,
  onCropChange,
  disabled = false,
}: ImageUploadZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const [dragOver, setDragOver] = useState(false)
  const [imgSize, setImgSize] = useState<{ w: number; h: number } | null>(null)
  const [viewportSize, setViewportSize] = useState<number>(320)
  const [isDragging, setIsDragging] = useState(false)
  const dragStartRef = useRef<{ x: number; y: number; startOffsetX: number; startOffsetY: number } | null>(null)

  const handleFile = useCallback((file: File) => {
    if (!file.type.match(/image\/(jpeg|jpg|png)/i)) return
    const url = URL.createObjectURL(file)
    onImageSelected(file, url)
  }, [onImageSelected])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files[0]
    if (file) handleFile(file)
  }, [handleFile])

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) handleFile(file)
  }

  // Track loaded image natural dimensions
  useEffect(() => {
    if (!previewUrl) {
      setImgSize(null)
      return
    }
    const img = new Image()
    img.onload = () => {
      setImgSize({ w: img.naturalWidth, h: img.naturalHeight })
    }
    img.src = previewUrl
  }, [previewUrl])

  // Track square viewport dimensions
  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const updateSize = () => {
      if (el.clientWidth > 0) setViewportSize(el.clientWidth)
    }
    updateSize()
    const ro = new ResizeObserver(updateSize)
    ro.observe(el)
    return () => ro.disconnect()
  }, [previewUrl])

  // Pointer drag handlers for panning image inside the circle
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    setIsDragging(true)
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      startOffsetX: crop.offsetX,
      startOffsetY: crop.offsetY,
    }
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current || disabled) return
    const radius = viewportSize / 2
    if (radius <= 0) return
    const dx = (e.clientX - dragStartRef.current.x) / radius
    const dy = (e.clientY - dragStartRef.current.y) / radius
    onCropChange({
      ...crop,
      offsetX: dragStartRef.current.startOffsetX + dx,
      offsetY: dragStartRef.current.startOffsetY + dy,
    })
  }

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return
    setIsDragging(false)
    dragStartRef.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
  }

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (disabled) return
    e.preventDefault()
    const delta = -e.deltaY * 0.0015
    const nextZoom = Math.min(3, Math.max(0.6, Number((crop.zoom + delta).toFixed(2))))
    onCropChange({ ...crop, zoom: nextZoom })
  }

  if (previewUrl) {
    const radius = viewportSize / 2
    const minDim = imgSize ? Math.min(imgSize.w, imgSize.h) : 1
    const baseScale = imgSize ? viewportSize / minDim : 1
    const scale = baseScale * crop.zoom
    const dispW = imgSize ? imgSize.w * scale : viewportSize
    const dispH = imgSize ? imgSize.h * scale : viewportSize
    const left = radius - dispW / 2 + crop.offsetX * radius
    const top = radius - dispH / 2 + crop.offsetY * radius

    return (
      <div className="space-y-3 animate-fade-in">
        {/* Interactive Circular Tray Aligner */}
        <div
          ref={viewportRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          className={`relative w-full max-w-md mx-auto aspect-square rounded-2xl overflow-hidden shadow-lg border border-slate-200 dark:border-slate-700 bg-white select-none touch-none ${
            disabled ? 'cursor-default' : isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          {/* Transformed Original Photo */}
          {imgSize && (
            <img
              src={previewUrl}
              alt="Align tray inside circle"
              draggable={false}
              style={{
                position: 'absolute',
                width: `${dispW}px`,
                height: `${dispH}px`,
                left: `${left}px`,
                top: `${top}px`,
                maxWidth: 'none',
              }}
              className="pointer-events-none select-none"
            />
          )}

          {/* Whitened mask outside the circle + alignment ring */}
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            <defs>
              <mask id="tray-circle-mask">
                <rect x="0" y="0" width="100" height="100" fill="white" />
                <circle cx="50" cy="50" r="49" fill="black" />
              </mask>
            </defs>
            {/* Solid white mask outside the circular tray area */}
            <rect
              x="0"
              y="0"
              width="100"
              height="100"
              fill="#ffffff"
              fillOpacity="0.92"
              mask="url(#tray-circle-mask)"
            />
            {/* Circular alignment border */}
            <circle
              cx="50"
              cy="50"
              r="49"
              fill="none"
              stroke="#06b6d4"
              strokeWidth="0.7"
              strokeDasharray="2.5 1.5"
            />
          </svg>

          {/* Remove button (top-right) */}
          {!disabled && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onClear()
              }}
              title="Remove image"
              className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-red-500/90 hover:bg-red-600 text-white flex items-center justify-center shadow-md transition-transform active:scale-95"
            >
              <X size={16} />
            </button>
          )}

          {/* Drag instruction badge */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 pointer-events-none">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-900/70 text-white backdrop-blur-sm whitespace-nowrap shadow-sm">
              <Move size={12} />
              Drag & zoom to align tray inside circle
            </span>
          </div>
        </div>

        {/* Zoom & Reset Controls */}
        <div className="max-w-md mx-auto flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/60">
          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              onCropChange({
                ...crop,
                zoom: Math.max(0.6, Number((crop.zoom - 0.1).toFixed(2))),
              })
            }
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 transition-colors"
            title="Zoom out"
          >
            <ZoomOut size={16} />
          </button>

          <input
            type="range"
            min={0.6}
            max={2.5}
            step={0.02}
            disabled={disabled}
            value={crop.zoom}
            onChange={(e) =>
              onCropChange({ ...crop, zoom: parseFloat(e.target.value) })
            }
            className="flex-1 bg-slate-300 dark:bg-slate-600"
          />

          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              onCropChange({
                ...crop,
                zoom: Math.min(2.5, Number((crop.zoom + 0.1).toFixed(2))),
              })
            }
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 transition-colors"
            title="Zoom in"
          >
            <ZoomIn size={16} />
          </button>

          <span className="text-xs font-bold tabular-nums text-slate-600 dark:text-slate-300 w-11 text-right">
            {Math.round(crop.zoom * 100)}%
          </span>

          <button
            type="button"
            disabled={disabled}
            onClick={() => onCropChange(DEFAULT_CIRCLE_CROP)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 transition-colors"
            title="Reset alignment"
          >
            <RotateCcw size={12} />
            Reset
          </button>
        </div>
      </div>
    )
  }

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      onClick={() => inputRef.current?.click()}
      className={`
        relative cursor-pointer rounded-2xl min-h-52 flex flex-col items-center justify-center gap-4 px-6 py-10
        dashed-upload-border
        transition-all duration-300
        ${dragOver
          ? 'bg-indigo-50 dark:bg-indigo-950/50 scale-[1.01]'
          : 'bg-slate-50/80 dark:bg-slate-900/60 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30 hover:scale-[1.005]'
        }
      `}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".jpg,.jpeg,.png,image/jpeg,image/png"
        className="hidden"
        onChange={handleChange}
      />

      {/* Upload Icon */}
      <div className={`
        w-16 h-16 rounded-2xl flex items-center justify-center transition-all duration-300
        ${dragOver
          ? 'bg-indigo-100 dark:bg-indigo-900/60 scale-110'
          : 'bg-indigo-50 dark:bg-indigo-950/50 animate-bounce-gentle'
        }
      `}>
        <UploadCloud
          size={32}
          className={`transition-colors duration-300 ${dragOver ? 'text-indigo-600' : 'text-indigo-400 dark:text-indigo-400'}`}
        />
      </div>

      {/* Text */}
      <div className="text-center space-y-1.5">
        <p className="text-base font-semibold text-slate-700 dark:text-slate-200">
          {dragOver ? 'Drop your shrimp photo here' : 'Click or Drag Shrimp Photo to Scan'}
        </p>
      </div>

      {dragOver && (
        <div className="absolute inset-0 rounded-2xl border-2 border-indigo-500 animate-pulse pointer-events-none" />
      )}
    </div>
  )
}
