'use client';

import { useEffect, useRef, useState } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { QrCode, Camera, CheckCircle2, ShieldCheck, Zap, AlertCircle } from 'lucide-react';

interface QRScannerProps {
  onScanSuccess: (decodedText: string) => void;
  onScanError?: (errorMessage: string) => void;
}

export default function QRScanner({ onScanSuccess, onScanError }: QRScannerProps) {
  const scannerRef = useRef<Html5QrcodeScanner | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [lastScanned, setLastScanned] = useState<string | null>(null);

  useEffect(() => {
    // Configuración optimizada para lectura ultra-rápida y limpia
    scannerRef.current = new Html5QrcodeScanner(
      'qr-reader',
      {
        fps: 15,
        qrbox: (viewfinderWidth, viewfinderHeight) => {
          const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
          const qrboxSize = Math.floor(minEdge * 0.75);
          return { width: qrboxSize, height: qrboxSize };
        },
        aspectRatio: 1.0,
        showTorchButtonIfSupported: true,
      },
      /* verbose= */ false
    );

    scannerRef.current.render(
      (decodedText) => {
        setIsScanning(false);
        setLastScanned(decodedText);
        
        // Feedback táctil/vibración si el dispositivo lo soporta
        if (typeof window !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate(100);
          } catch (e) {
            // Ignorar si no está permitido
          }
        }

        if (scannerRef.current) {
          scannerRef.current.clear().catch(() => {});
        }
        onScanSuccess(decodedText);
      },
      (error) => {
        if (onScanError) onScanError(error);
      }
    );

    setIsScanning(true);

    return () => {
      if (scannerRef.current) {
        scannerRef.current.clear().catch(() => {});
      }
    };
  }, [onScanSuccess, onScanError]);

  return (
    <div className="w-full flex flex-col items-center justify-center p-5 bg-slate-900/90 border border-slate-800 rounded-3xl shadow-2xl backdrop-blur-md text-white transition-all">
      {/* Encabezado Didáctico y Estado */}
      <div className="w-full flex items-center justify-between mb-4 px-1">
        <div className="flex items-center gap-2.5">
          <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl text-emerald-400">
            <QrCode className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold tracking-tight text-slate-100">Checkpoint QR</h3>
            <p className="text-[11px] text-slate-400 font-medium">Escaneo automático en campo</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-800/80 px-2.5 py-1 rounded-full border border-slate-700/60">
          <span className={`w-2 h-2 rounded-full ${isScanning ? 'bg-emerald-400 animate-ping' : 'bg-slate-500'}`} />
          <span className="text-[10px] font-semibold tracking-wider text-slate-300 uppercase">
            {isScanning ? 'Cámara Activa' : 'Pausado'}
          </span>
        </div>
      </div>

      {/* Visor Didáctico con Guías Visuales */}
      <div className="relative w-full max-w-sm flex flex-col items-center">
        {/* Marco de Cámara Limpio */}
        <div className="w-full rounded-2xl overflow-hidden border border-slate-700/80 bg-slate-950 shadow-inner relative">
          <div id="qr-reader" className="w-full"></div>
        </div>

        {/* Guía didáctica para el guardia */}
        <div className="w-full mt-3.5 p-3 bg-slate-950/60 border border-slate-800/80 rounded-2xl flex items-center justify-between text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-400 flex-shrink-0" />
            <span className="text-[11px] text-slate-300 leading-tight">
              Apunta la cámara al código QR impreso en el punto de control.
            </span>
          </div>
        </div>

        {/* Notificación de Último Escaneo Exitoso */}
        {lastScanned && (
          <div className="w-full mt-3 p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl flex items-center gap-2.5 text-emerald-400 text-xs font-semibold animate-fade-in">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <div className="truncate">
              <span className="text-[10px] text-emerald-400/80 block uppercase font-mono">Último escaneo registrado:</span>
              <span className="font-bold text-white truncate">{lastScanned}</span>
            </div>
          </div>
        )}
      </div>

      {/* Pasos / Tips Operativos Didácticos */}
      <div className="grid grid-cols-3 gap-2 w-full mt-4 pt-3.5 border-t border-slate-800/80 text-[10px] text-slate-400 text-center">
        <div className="flex flex-col items-center gap-1">
          <Camera className="w-3.5 h-3.5 text-slate-400" />
          <span>1. Encuadra el QR</span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>2. Valida GPS</span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5 text-sky-400" />
          <span>3. Guarda automático</span>
        </div>
      </div>
    </div>
  );
}
