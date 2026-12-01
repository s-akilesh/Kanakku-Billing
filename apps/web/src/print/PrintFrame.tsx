import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Box } from '@mui/material';

export interface PrintFrameHandle { print: () => void }

/**
 * Shows a rendered document in an isolated frame and prints exactly that.
 * sandbox without allow-scripts: nothing inside a template can run code.
 * With `fitWidth` the page is scaled down to fit the available width (designer / bill preview).
 */
export const PrintFrame = forwardRef<PrintFrameHandle, { page: string; pageWidthPx: number; fitWidth?: boolean; hidden?: boolean }>(
  ({ page, pageWidthPx, fitWidth, hidden }, ref) => {
    const frame = useRef<HTMLIFrameElement>(null);
    const box = useRef<HTMLDivElement>(null);
    const [height, setHeight] = useState(400);
    const [scale, setScale] = useState(1);

    useImperativeHandle(ref, () => ({
      print() {
        const w = frame.current?.contentWindow;
        if (!w) return;
        w.focus();
        w.print();
      },
    }));

    // Fit the page into the container width.
    useEffect(() => {
      if (!fitWidth || !box.current) return;
      const ro = new ResizeObserver(([e]) => setScale(Math.min(1, e.contentRect.width / pageWidthPx)));
      ro.observe(box.current);
      return () => ro.disconnect();
    }, [fitWidth, pageWidthPx]);

    const measure = () => {
      const doc = frame.current?.contentDocument;
      if (doc?.body) setHeight(Math.max(200, doc.documentElement.scrollHeight));
    };
    // Images (logo) and fonts can change the height after load.
    useEffect(() => { const t = setTimeout(measure, 300); return () => clearTimeout(t); }, [page]);

    return (
      <Box ref={box} sx={hidden ? { position: 'absolute', width: 0, height: 0, overflow: 'hidden', opacity: 0, pointerEvents: 'none' } : { width: '100%', overflow: 'hidden' }}>
        <Box sx={{ width: pageWidthPx, height: height * scale, transformOrigin: 'top left' }}>
          <iframe
            ref={frame}
            title="print preview"
            sandbox="allow-same-origin allow-modals"
            srcDoc={page}
            onLoad={measure}
            style={{ width: pageWidthPx, height, border: 0, background: '#fff', transform: `scale(${scale})`, transformOrigin: 'top left', display: 'block' }}
          />
        </Box>
      </Box>
    );
  },
);
PrintFrame.displayName = 'PrintFrame';
