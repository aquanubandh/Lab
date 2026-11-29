import { useState, useRef, useCallback, useEffect } from 'react'
import { ScanLine, RotateCcw } from 'lucide-react'
import jsPDF from 'jspdf'
import Header from '../components/Header'
import ImageUploadZone, {
  DEFAULT_CIRCLE_CROP,
  renderAlignedCircleCanvas,
  type CircleCrop,
} from '../components/ImageUploadZone'
import PLOutputFrame from '../components/PLOutputFrame'
import type { PLCountResult, PLDetection } from '../components/PLOutputFrame'
import PLAssessmentCard from '../components/PLAssessmentCard'
import { yoloEngine } from '../utils/yolo'
import { trackEvent } from '../utils/analytics'
import { useSEO } from '../hooks/useSEO'

const logoImg = new Image()
logoImg.src = '/logo.png'

const BAG_VOLUME_ML = 10000 // standard 10L transfer bag

interface PLCounterPageProps {
  dark: boolean
  setDark: (v: boolean) => void
}

type PageState = 'idle' | 'loaded' | 'processing' | 'results'

export default function PLCounterPage({ dark, setDark }: PLCounterPageProps) {
  useSEO({
    title: 'PL Counter | Aquanubandh Lab',
    description: 'High-speed AI post-larvae (PL) counting. Accurately count shrimp larvae from a single basin photo running entirely in your browser.'
  })

  const [pageState, setPageState] = useState<PageState>('idle')
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [processedImageUrl, setProcessedImageUrl] = useState<string | null>(null)
  const [circleCrop, setCircleCrop] = useState<CircleCrop>(DEFAULT_CIRCLE_CROP)
  const [result, setResult] = useState<PLCountResult | null>(null)
  const [processingMs, setProcessingMs] = useState(0)
  const [progress, setProgress] = useState(0)
  const resultsRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Start pre-loading ONNX model in background
    yoloEngine.init().catch(console.error)
  }, [])

  const handleImageSelected = useCallback((file: File, url: string) => {
    setImageFile(file)
    setPreviewUrl(url)
    setProcessedImageUrl(null)
    setCircleCrop(DEFAULT_CIRCLE_CROP)
    setPageState('loaded')
    setResult(null)
    setProgress(0)
  }, [])

  const handleClear = useCallback(() => {
    setImageFile(null)
    setPreviewUrl(null)
    setProcessedImageUrl(null)
    setCircleCrop(DEFAULT_CIRCLE_CROP)
    setPageState('idle')
    setResult(null)
    setProgress(0)
  }, [])

  const handleRunCount = async () => {
    if (!imageFile || !previewUrl) return
    setProgress(0)
    setPageState('processing')

    try {
      const img = new Image()
      img.src = previewUrl
      await new Promise((resolve, reject) => {
        img.onload = resolve
        img.onerror = reject
      })

      // Render the circularly aligned & white-masked image at full resolution
      const alignedCanvas = renderAlignedCircleCanvas(img, circleCrop)
      const alignedBlob = await new Promise<Blob | null>((resolve) =>
        alignedCanvas.toBlob(resolve, 'image/png')
      )
      const alignedUrl = alignedBlob
        ? URL.createObjectURL(alignedBlob)
        : alignedCanvas.toDataURL('image/png')

      const startTime = performance.now()

      await yoloEngine.init()
      const onnxDetections = await yoloEngine.detect(alignedCanvas, (pct) => {
        setProgress(pct)
      })

      const elapsed = performance.now() - startTime

      // Keep only detections whose centers lie inside the aligned circle (radius = 0.5 around (0.5, 0.5))
      const insideCircle = onnxDetections.filter((d) => {
        const dx = d.cx - 0.5
        const dy = d.cy - 0.5
        return dx * dx + dy * dy <= 0.5 * 0.5
      })

      const detections: PLDetection[] = insideCircle.map((d) => ({
        cx: d.cx,
        cy: d.cy,
        w: d.w,
        h: d.h,
        status: d.classId === 0 ? 'active' : 'weak',
      }))

      const mockResult: PLCountResult = {
        detections,
        plStage: 'PL15', // Static stage for now
        frameCount: detections.length,
        sampleVolumeMl: 500,
        bagVolumeMl: BAG_VOLUME_ML,
      }

      setProcessedImageUrl(alignedUrl)
      setProcessingMs(Math.round(elapsed))
      setResult(mockResult)
      setPageState('results')

      trackEvent('pl_scan_completed', {
        detection_count: detections.length,
        processing_time_ms: Math.round(elapsed)
      })

      setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 100)
    } catch (e: any) {
      console.error(e)
      alert("AI processing failed: " + (e.message || String(e)))
      setPageState('loaded')
      setProgress(0)
    }
  }

  const handleReset = () => handleClear()

  const handleSharePDF = async () => {
    try {
      const el = resultsRef.current
      if (!el || !result) return

      const diagCanvas = el.querySelector('canvas') as HTMLCanvasElement | null

      // ── PDF report canvas setup ──
      const scale    = 3          // 3× for crisp text
      const logicalW = 800
      const padding  = 24
      const canvasH  = diagCanvas ? (diagCanvas.height / diagCanvas.width) * logicalW : 0
      const logicalH = canvasH + 220
      const bgColor  = dark ? '#0f172a' : '#f8fafc'

      const off = document.createElement('canvas')
      off.width  = (logicalW + padding * 2) * scale
      off.height = (logicalH + padding * 2) * scale
      const ctx = off.getContext('2d')!
      ctx.scale(scale, scale)

      // Fixed brand stripe colour
      const headerColor = '#3263fe'

      // Background
      ctx.fillStyle = bgColor
      ctx.fillRect(0, 0, logicalW + padding * 2, logicalH + padding * 2)

      // Header stripe with logo
      ctx.fillStyle = headerColor
      ctx.fillRect(padding, padding, logicalW, 56)
      if (logoImg.width > 0) {
        ctx.drawImage(logoImg, padding + 12, padding + 12, 32, 32)
      }
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 20px Inter, system-ui, sans-serif'
      ctx.fillText('Aquanubandh - PL Count Report', padding + 12 + (logoImg.width > 0 ? 44 : 0), padding + 35)

      // Meta row
      ctx.fillStyle = dark ? '#94a3b8' : '#64748b'
      ctx.font = '13px Inter, system-ui, sans-serif'
      ctx.fillText(`Generated: ${new Date().toLocaleString()}`, padding + 12, padding + 76)
      ctx.fillText(`Engine: YOLOv26s  |  Processed in ${processingMs}ms`, padding + 12, padding + 96)

      // Output canvas image
      const imgTop = padding + 112
      if (diagCanvas && diagCanvas.width > 0) {
        ctx.drawImage(diagCanvas, padding, imgTop, logicalW, canvasH)
      }

      // PLs in Frame result block
      const textTop = imgTop + canvasH + 20
      ctx.fillStyle = headerColor
      ctx.fillRect(padding, textTop, logicalW, 36)
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 14px Inter, system-ui, sans-serif'
      ctx.fillText(`PLs in Frame: ${result.frameCount.toLocaleString()}`, padding + 12, textTop + 22)

      // Footer
      ctx.fillStyle = dark ? '#475569' : '#94a3b8'
      ctx.font = '11px Inter, system-ui, sans-serif'
      ctx.fillText('For informational use only. Verify counts with certified hatchery protocols before stocking.', padding + 12, logicalH + padding * 2 - 12)

      // Convert to PDF – JPEG + FAST compression
      const imgData = off.toDataURL('image/jpeg', 0.92)
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4', compress: true })
      const pdfW = pdf.internal.pageSize.getWidth()
      const pdfH = (off.height * pdfW) / off.width
      pdf.addImage(imgData, 'JPEG', 0, 0, pdfW, pdfH, undefined, 'FAST')
      const fileName = `aquanubandh-pl-count-${new Date().toISOString().slice(0, 10)}.pdf`
      const pdfBlob = pdf.output('blob')
      const file = new File([pdfBlob], fileName, { type: 'application/pdf' })

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            title: 'Aquanubandh PL Count Report',
            files: [file]
          })
        } catch (shareErr: any) {
          if (shareErr.name !== 'AbortError') {
            pdf.save(fileName)
          }
        }
      } else {
        // Fallback for desktop/unsupported browsers
        pdf.save(fileName)
      }
    } catch (err) {
      console.error('PDF export failed:', err)
      alert('PDF export failed. Please try again.')
    }
  }

  const canRun = (pageState === 'loaded' || pageState === 'results') && previewUrl
  const isProcessing = pageState === 'processing'

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col page-enter">
      <Header dark={dark} setDark={setDark} showShare={pageState === 'results'} onShare={handleSharePDF} />

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 py-6 space-y-5">

        {/* Page title */}
        <div className="text-center space-y-1.5">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white leading-tight">
            Post Larvae{' '}
            <span className="bg-gradient-to-r from-cyan-500 to-emerald-500 bg-clip-text text-transparent" style={{ WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              AI Counter
            </span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Accurate PL counts from tray photos - powered by YOLOv26s
          </p>
          <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">
            ⚠️ PL 10 and above only. Use a clear, close-up image for accurate counting.
          </p>
        </div>

        {/* Upper container */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-card dark:shadow-card-dark border border-slate-200 dark:border-slate-800 p-5 space-y-5">

          {/* Upload zone */}
          <ImageUploadZone
            onImageSelected={handleImageSelected}
            previewUrl={pageState === 'idle' ? null : previewUrl}
            onClear={handleClear}
            crop={circleCrop}
            onCropChange={setCircleCrop}
            disabled={isProcessing}
          />

          {/* Run button / Progress bar */}
          {isProcessing ? (
            <div className="space-y-2.5 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/60">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
                  <svg className="animate-spin h-4 w-4 text-cyan-500" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Counting PLs with AI...
                </span>
                <span className="font-extrabold tabular-nums text-cyan-600 dark:text-cyan-400">
                  {progress}%
                </span>
              </div>
              <div className="w-full h-3 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300 ease-out"
                  style={{
                    width: `${progress}%`,
                    background: 'linear-gradient(90deg, #06b6d4 0%, #10b981 100%)',
                  }}
                />
              </div>
            </div>
          ) : (
            <button
              onClick={handleRunCount}
              disabled={!canRun}
              className={`
                w-full py-4 rounded-2xl font-bold text-base relative overflow-hidden
                transition-all duration-200 active:scale-[0.98]
                ${canRun
                  ? 'text-white shadow-lg hover:opacity-95'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed'
                }
              `}
              style={canRun ? {
                background: 'linear-gradient(135deg, #06b6d4 0%, #10b981 100%)',
                boxShadow: '0 0 20px rgba(6,182,212,0.35)',
              } : {}}
            >
              <span className="flex items-center justify-center gap-2.5">
                <ScanLine size={19} />
                Run PL Count
              </span>
            </button>
          )}
        </div>

        {/* Lower container - Results */}
        {(pageState === 'results' || pageState === 'processing') && (
          <div
            ref={resultsRef}
            className="bg-white dark:bg-slate-900 rounded-3xl shadow-card dark:shadow-card-dark border border-slate-200 dark:border-slate-800 p-5 space-y-5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-1.5 h-5 rounded-full bg-gradient-to-b from-cyan-400 to-emerald-500" />
                <h2 className="text-sm font-bold text-slate-700 dark:text-slate-200 uppercase tracking-widest">
                  Count Results
                </h2>
              </div>
              <button
                onClick={handleReset}
                className="flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 transition-colors"
              >
                <RotateCcw size={13} />
                New Count
              </button>
            </div>

            {pageState === 'processing' ? (
              <div className="w-full h-64 rounded-2xl shimmer" />
            ) : (
              <>
                {(processedImageUrl || previewUrl) && result && (
                  <PLOutputFrame imageUrl={processedImageUrl || previewUrl!} result={result} />
                )}
                {result && (
                  <PLAssessmentCard result={result} processingMs={processingMs} />
                )}
              </>
            )}
          </div>
        )}

        {/* Footer note */}
        <p className="text-center text-xs text-slate-400 dark:text-slate-600 pb-4">
          Aquanubandh PL Counter - For informational use only - Verify with certified hatchery protocols before stocking
        </p>
      </main>
    </div>
  )
}
