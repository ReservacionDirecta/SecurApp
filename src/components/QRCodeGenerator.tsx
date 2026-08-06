'use client';

import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';

interface QRCodeGeneratorProps {
  value: string;
  size?: number;
  label?: string;
  onDownload?: () => void;
}

export default function QRCodeGenerator({ value, size = 200, label, onDownload }: QRCodeGeneratorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    if (!value || !canvasRef.current) return;

    QRCode.toCanvas(canvasRef.current, value, {
      width: size,
      margin: 2,
      color: { dark: '#000000', light: '#ffffff' },
    }, (error) => {
      if (error) console.error('QR generation error:', error);
    });

    QRCode.toDataURL(value, { width: size, margin: 2 }, (err, url) => {
      if (!err) setDataUrl(url);
    });
  }, [value, size]);

  const handleDownload = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.download = `QR-${label || value}.png`;
    link.href = dataUrl;
    link.click();
    onDownload?.();
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <canvas ref={canvasRef} className="rounded-lg border border-slate-200" />
      {label && <p className="text-xs text-slate-500 font-medium">{label}</p>}
      <button
        onClick={handleDownload}
        className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1 rounded-lg transition font-medium"
      >
        Descargar QR
      </button>
    </div>
  );
}
