import { useEffect, useState } from 'react'
import { Image as KonvaImage, Rect } from 'react-konva'
import { BLANK_SHEET_WIDTH_PX, BLANK_SHEET_HEIGHT_PX, normalizedLayoutSize } from '@shared/constants/roomLayout'
import { useLayoutStoreState } from '@renderer/state/layoutStoreContext'
import { appFileUrl, renderPdfPage } from './renderPdfPage'

/** The page edge. Without it the sheet has none: it is white, and in light mode the stage around
 *  it is near-white too (1.22:1), so the canvas reads as an infinite white void rather than a
 *  piece of paper on a desk. A soft drop shadow rather than a stroke, because it has to work on
 *  the dark stage as well, where a gray outline would look like part of the drawing. Applied to
 *  the imported floor plans too, which are white sheets with the same problem. */
export const PAPER_SHADOW = {
  shadowColor: '#000000',
  shadowBlur: 18,
  shadowOpacity: 0.28,
  shadowOffsetY: 2
} as const

interface Props {
  studioId: number
  setupId: number | null
  onSize: (width: number, height: number) => void
  /** Whether this setup has no layout at all, once the lookup answers. */
  onMissing: (missing: boolean) => void
}

function loadImage(url: string): Promise<{ image: HTMLImageElement; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve({ image: img, width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = () => reject(new Error('Failed to load layout image'))
    img.src = url
  })
}

export default function LayoutBackground({ studioId, setupId, onSize, onMissing }: Props): JSX.Element | null {
  // The drawn size, in room pixels. For a PDF or a legacy image it is the bitmap's own size; for
  // any other image it is the image fitted to a Letter page (normalizedLayoutSize).
  const [image, setImage] = useState<{ source: HTMLCanvasElement | HTMLImageElement; width: number; height: number } | null>(
    null
  )
  const [blank, setBlank] = useState(false)
  const layoutBackgroundVersion = useLayoutStoreState((s) => s.layoutBackgroundVersion)
  // Bumped when any layout changes anywhere — Setup Settings, the studio editor, or another
  // window — so this canvas redraws the new floor plan without being reopened.
  const [changedCount, setChangedCount] = useState(0)
  useEffect(() => window.api.layoutFile.onChanged(() => setChangedCount((n) => n + 1)), [])

  useEffect(() => {
    let cancelled = false
    setImage(null)
    setBlank(false)

    async function render(): Promise<void> {
      const effective = await window.api.layoutFile.getEffectiveForSetup(setupId, studioId)
      if (cancelled) return
      onMissing(!effective)
      if (!effective) return

      if (effective.kind === 'blank') {
        setBlank(true)
        onSize(BLANK_SHEET_WIDTH_PX, BLANK_SHEET_HEIGHT_PX)
        return
      }

      const url = appFileUrl(effective.filePath)
      const isPdf = effective.filePath.toLowerCase().endsWith('.pdf')
      const result = isPdf ? await renderPdfPage(url) : await loadImage(url)
      if (cancelled) return

      let { width, height } = result
      if (!isPdf && !effective.legacyPixelUnits) {
        // An SVG with no size of its own reports 0 × 0; give it the landscape page outright.
        ;({ width, height } =
          width > 0 && height > 0
            ? normalizedLayoutSize(width, height)
            : { width: BLANK_SHEET_WIDTH_PX, height: BLANK_SHEET_HEIGHT_PX })
      }
      setImage({ source: result.image, width, height })
      onSize(width, height)
    }

    render().catch((err) => console.error('Failed to render layout background', err))

    return () => {
      cancelled = true
    }
  }, [studioId, setupId, layoutBackgroundVersion, changedCount])

  if (blank) {
    return (
      <Rect
        x={0}
        y={0}
        width={BLANK_SHEET_WIDTH_PX}
        height={BLANK_SHEET_HEIGHT_PX}
        fill="white"
        listening={false}
        {...PAPER_SHADOW}
      />
    )
  }
  if (!image) return null
  return (
    <KonvaImage
      image={image.source}
      x={0}
      y={0}
      width={image.width}
      height={image.height}
      listening={false}
      name="layout-bg-image"
      {...PAPER_SHADOW}
    />
  )
}
