import * as ort from 'onnxruntime-web'

import ortWasmUrl from '../../node_modules/onnxruntime-web/dist/ort-wasm.wasm?url'
import ortWasmSimdUrl from '../../node_modules/onnxruntime-web/dist/ort-wasm-simd.wasm?url'

// 1. Configure ORT WASM correctly for Vite
ort.env.wasm.numThreads = 1
ort.env.wasm.wasmPaths = {
  'ort-wasm.wasm': ortWasmUrl,
  'ort-wasm-simd.wasm': ortWasmSimdUrl
}

// Match Colab: conf=0.25, iou=0.45, imgsz=1024, max_det=2000
const CONF_THRESHOLD = 0.35
const IOU_THRESHOLD  = 0.45
const MODEL_SIZE     = 1024      // Must match ONNX export imgsz

const MODEL_URL = 'https://ai.aquanubandh.com/model.onnx'

export interface Detection {
  // All values normalised 0–1 relative to original image dimensions
  cx: number
  cy: number
  w: number
  h: number
  classId: number
  confidence: number
}

export class YoloEngine {
  private session: ort.InferenceSession | null = null

  /** Load once; subsequent calls are no-ops. */
  async init() {
    if (this.session) return

    console.log('[YoloEngine] Verifying ORT WASM initialization...')
    try {
      // Diagnostic test: Initialize an empty session to verify WASM backend works
      await ort.InferenceSession.create(new Uint8Array(0), { executionProviders: ['wasm'] })
        .catch(e => {
          // It will fail because Uint8Array(0) isn't a valid model, but we want to see if
          // the failure is "invalid model" (success) or "no available backend" (failure)
          if (e.message.includes('backend') || e.message.includes('TypeError')) {
             throw e
          }
        })
      console.log('[YoloEngine] Diagnostic OK: ORT WASM initialized successfully.')
    } catch (e) {
      console.error('[YoloEngine] Diagnostic FAILED. ORT cannot initialize:', e)
      throw e
    }

    const options: ort.InferenceSession.SessionOptions = {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    }

    // Use Cache API so users only download the ~37 MB model once.
    let buffer: ArrayBuffer
    if (typeof caches !== 'undefined') {
      const cache = await caches.open('yolo-model-v2-1024')
      let res = await cache.match(MODEL_URL)
      if (!res) {
        console.log('[YoloEngine] Fetching model from network…')
        res = await fetch(MODEL_URL)
        if (!res.ok) throw new Error(`Model fetch failed: ${res.status}`)
        await cache.put(MODEL_URL, res.clone())
      } else {
        console.log('[YoloEngine] Loaded model from browser cache.')
      }
      buffer = await res.arrayBuffer()
    } else {
      const res = await fetch(MODEL_URL)
      if (!res.ok) throw new Error(`Model fetch failed: ${res.status}`)
      buffer = await res.arrayBuffer()
    }

    this.session = await ort.InferenceSession.create(buffer, options)
    console.log(
      '[YoloEngine] Session ready. Inputs:',  this.session.inputNames,
      'Outputs:', this.session.outputNames
    )
  }

  /**
   * Runs 3x3 overlapping tiled inference across the full image canvas.
   * Calls `onProgress(percent)` from 0 to 100 as each tile completes.
   */
  async detect(
    imageCanvas: HTMLCanvasElement,
    onProgress?: (percent: number) => void
  ): Promise<Detection[]> {
    if (!this.session) throw new Error('YoloEngine not initialised – call init() first')

    const origW = imageCanvas.width
    const origH = imageCanvas.height

    const GRID_SIZE     = 3    // 3x3 = 9 tiles
    const TILE_OVERLAP  = 0.15 // 15% overlap between adjacent tiles
    const IOS_THRESHOLD = 0.70 // Intersection-over-Smaller-Area to merge truncated border boxes

    // Calculate uniform overlapping tile dimensions for a GRID_SIZE x GRID_SIZE grid
    // Total span = tileSize * (1 + (GRID_SIZE - 1) * (1 - TILE_OVERLAP))
    const spanFactor = 1 + (GRID_SIZE - 1) * (1 - TILE_OVERLAP)
    const tileW = Math.min(origW, Math.round(origW / spanFactor))
    const tileH = Math.min(origH, Math.round(origH / spanFactor))

    const strideX = GRID_SIZE > 1 ? (origW - tileW) / (GRID_SIZE - 1) : 0
    const strideY = GRID_SIZE > 1 ? (origH - tileH) / (GRID_SIZE - 1) : 0

    // Reusable 1024x1024 letterbox canvas & tensor buffer across all 9 tiles
    const offCanvas = document.createElement('canvas')
    offCanvas.width  = MODEL_SIZE
    offCanvas.height = MODEL_SIZE
    const ctx = offCanvas.getContext('2d', { willReadFrequently: true })!

    const nPixels = MODEL_SIZE * MODEL_SIZE
    const float32 = new Float32Array(3 * nPixels)

    const totalTiles = GRID_SIZE * GRID_SIZE
    const allTileDetections: RawBox[] = []

    onProgress?.(4)
    await new Promise(r => setTimeout(r, 0))

    let completedTiles = 0

    for (let row = 0; row < GRID_SIZE; row++) {
      for (let col = 0; col < GRID_SIZE; col++) {
        const tileX = col === GRID_SIZE - 1 ? origW - tileW : Math.round(col * strideX)
        const tileY = row === GRID_SIZE - 1 ? origH - tileH : Math.round(row * strideY)

        // ── 1. Letterbox current tile to MODEL_SIZE×MODEL_SIZE keeping aspect ratio ──
        const fitScale = Math.min(MODEL_SIZE / tileW, MODEL_SIZE / tileH)
        const scaledW  = Math.round(tileW * fitScale)
        const scaledH  = Math.round(tileH * fitScale)
        const padX     = Math.round((MODEL_SIZE - scaledW) / 2)
        const padY     = Math.round((MODEL_SIZE - scaledH) / 2)

        // Fill with Ultralytics standard grey (114, 114, 114)
        ctx.fillStyle = 'rgb(114,114,114)'
        ctx.fillRect(0, 0, MODEL_SIZE, MODEL_SIZE)
        ctx.drawImage(
          imageCanvas,
          tileX, tileY, tileW, tileH,
          padX, padY, scaledW, scaledH
        )

        // ── 2. Build NCHW Float32 tensor, normalised to [0, 1] ──
        const imgData = ctx.getImageData(0, 0, MODEL_SIZE, MODEL_SIZE).data
        for (let i = 0; i < nPixels; i++) {
          float32[i]               = imgData[i * 4]     / 255.0  // R
          float32[nPixels + i]     = imgData[i * 4 + 1] / 255.0  // G
          float32[2 * nPixels + i] = imgData[i * 4 + 2] / 255.0  // B
        }

        const inputTensor = new ort.Tensor('float32', float32, [1, 3, MODEL_SIZE, MODEL_SIZE])
        const feeds: Record<string, ort.Tensor> = {
          [this.session.inputNames[0]]: inputTensor,
        }

        // ── 3. Run inference on this tile ──
        const results    = await this.session.run(feeds)
        const outputName = this.session.outputNames[0]
        const output     = results[outputName]
        const data       = output.data as Float32Array
        const dims       = output.dims   // expected [1, 5, numAnchors]

        // ── 4. Decode output: YOLOv8/26 format [1, (4+classes), anchors] ──
        const numAnchors = dims[2]
        const numRows    = dims[1]
        const numClasses = numRows - 4

        const tileRawBoxes: RawBox[] = []

        for (let anchor = 0; anchor < numAnchors; anchor++) {
          const cx = data[0 * numAnchors + anchor]
          const cy = data[1 * numAnchors + anchor]
          const bw = data[2 * numAnchors + anchor]
          const bh = data[3 * numAnchors + anchor]

          let maxConf  = 0
          let maxClass = 0
          for (let cls = 0; cls < numClasses; cls++) {
            const conf = data[(4 + cls) * numAnchors + anchor]
            if (conf > maxConf) { maxConf = conf; maxClass = cls }
          }

          if (maxConf >= CONF_THRESHOLD) {
            tileRawBoxes.push({ box: [cx, cy, bw, bh], conf: maxConf, classId: maxClass })
          }
        }

        // Per-tile NMS before projecting to global image coordinates
        const tileKept = nms(tileRawBoxes, IOU_THRESHOLD, IOS_THRESHOLD)

        // ── 5. Map tile letterbox coords → full original-image pixel coords ──
        for (const { box, conf, classId } of tileKept) {
          const [cx, cy, bw, bh] = box

          const localCx = (cx - padX) / fitScale
          const localCy = (cy - padY) / fitScale
          const origBw  = bw / fitScale
          const origBh  = bh / fitScale

          // Ignore spurious detections whose centres fall outside the active tile area
          if (localCx < 0 || localCx > tileW || localCy < 0 || localCy > tileH) {
            continue
          }

          const globalCx = tileX + localCx
          const globalCy = tileY + localCy

          allTileDetections.push({
            box: [globalCx, globalCy, origBw, origBh],
            conf,
            classId,
          })
        }

        completedTiles++
        const pct = Math.min(96, Math.round((completedTiles / totalTiles) * 95))
        onProgress?.(pct)
        // Yield briefly so the browser repaints the percentage progress bar smoothly
        await new Promise(r => setTimeout(r, 0))
      }
    }

    console.log(`[YoloEngine] Total detections across ${totalTiles} tiles (pre-global NMS): ${allTileDetections.length}`)

    // ── 6. Global NMS across overlapping tile borders (IoU + IoS deduplication) ──
    const globalKept = nms(allTileDetections, IOU_THRESHOLD, IOS_THRESHOLD)

    console.log(`[YoloEngine] Final post-global-NMS detections: ${globalKept.length}`)
    onProgress?.(100)

    // ── 7. Normalise to [0, 1] relative to full original image dimensions ──
    return globalKept.map(({ box, conf, classId }) => {
      const [origCx, origCy, origBw, origBh] = box
      return {
        cx:         origCx / origW,
        cy:         origCy / origH,
        w:          origBw / origW,
        h:          origBh / origH,
        classId,
        confidence: conf,
      }
    })
  }
}

interface RawBox {
  // Coordinates in pixel space: [cx, cy, w, h]
  box: [number, number, number, number]
  conf: number
  classId: number
}

/**
 * Class-agnostic NMS using both IoU and IoS (Intersection over Smaller box area)
 * so partial boxes truncated at a tile boundary are merged into full boxes from the overlapping tile.
 */
function nms(boxes: RawBox[], iouThreshold: number, iosThreshold: number): RawBox[] {
  const sorted = [...boxes].sort((a, b) => b.conf - a.conf)
  const kept: RawBox[] = []

  for (const candidate of sorted) {
    let suppress = false
    for (const s of kept) {
      const { iouVal, iosVal } = boxOverlap(candidate.box, s.box)
      if (iouVal > iouThreshold || iosVal > iosThreshold) {
        suppress = true
        break
      }
    }
    if (!suppress) kept.push(candidate)
  }

  return kept
}

// ── Overlap helper (boxes in [cx, cy, w, h] format) ──
function boxOverlap(
  a: [number, number, number, number],
  b: [number, number, number, number]
): { iouVal: number; iosVal: number } {
  const ax1 = a[0] - a[2] / 2, ay1 = a[1] - a[3] / 2
  const ax2 = a[0] + a[2] / 2, ay2 = a[1] + a[3] / 2
  const bx1 = b[0] - b[2] / 2, by1 = b[1] - b[3] / 2
  const bx2 = b[0] + b[2] / 2, by2 = b[1] + b[3] / 2

  const interW = Math.max(0, Math.min(ax2, bx2) - Math.max(ax1, bx1))
  const interH = Math.max(0, Math.min(ay2, by2) - Math.max(ay1, by1))
  const inter  = interW * interH
  if (inter === 0) return { iouVal: 0, iosVal: 0 }

  const aArea = a[2] * a[3]
  const bArea = b[2] * b[3]
  const union = aArea + bArea - inter
  const minArea = Math.min(aArea, bArea)

  return {
    iouVal: union > 0 ? inter / union : 0,
    iosVal: minArea > 0 ? inter / minArea : 0,
  }
}

/** Singleton – import and call .init() once, then .detect() per frame. */
export const yoloEngine = new YoloEngine()
