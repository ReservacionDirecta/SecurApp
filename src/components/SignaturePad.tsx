'use client';

import { useRef } from 'react';
import SignatureCanvas from 'react-signature-canvas';

interface SignaturePadProps {
  onSave: (signatureBase64: string) => void;
  onClear?: () => void;
}

export default function SignaturePad({ onSave, onClear }: SignaturePadProps) {
  const sigCanvasRef = useRef<SignatureCanvas | null>(null);

  const handleClear = () => {
    sigCanvasRef.current?.clear();
    if (onClear) onClear();
  };

  const handleSave = () => {
    if (sigCanvasRef.current && !sigCanvasRef.current.isEmpty()) {
      const dataUrl = sigCanvasRef.current.getTrimmedCanvas().toDataURL('image/png');
      onSave(dataUrl);
    }
  };

  return (
    <div className="w-full flex flex-col items-center p-4 bg-slate-800 rounded-2xl shadow-lg border border-slate-700">
      <h3 className="text-sm font-semibold text-slate-300 mb-2">Firma Digital de Recepción / Entrega</h3>
      <div className="w-full h-48 bg-white rounded-lg border-2 border-slate-600 overflow-hidden touch-none">
        <SignatureCanvas
          ref={sigCanvasRef}
          canvasProps={{ className: 'w-full h-full sigCanvas' }}
          penColor="black"
        />
      </div>
      <div className="flex gap-3 mt-4 w-full justify-end">
        <button
          onClick={handleClear}
          className="px-4 py-2 bg-slate-600 hover:bg-slate-500 text-white font-medium rounded-lg text-sm transition"
        >
          Limpiar
        </button>
        <button
          onClick={handleSave}
          className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-sm transition shadow-md"
        >
          Confirmar Firma
        </button>
      </div>
    </div>
  );
}
