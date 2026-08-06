'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { Html5Qrcode, Html5QrcodeCameraScanConfig } from 'html5-qrcode';
import { QrCode, Camera, CheckCircle2, ShieldCheck, Zap, SwitchCamera, AlertCircle, RefreshCw } from 'lucide-react';

interface QRScannerProps {
  onScanSuccess: (decodedText: string) => void;
  onScanError?: (errorMessage: string) => void;
}

interface CameraDevice {
  id: string;
  label: string;
}

export default function QRScanner({ onScanSuccess, onScanError }: QRScannerProps) {
  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [lastScanned, setLastScanned] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  const html5QrcodeRef = useRef<Html5Qrcode | null>(null);

  // Formatear nombres de cámaras para el guardia
  const formatCameraLabel = (label: string, index: number): string => {
    const lower = label.toLowerCase();
    if (lower.includes('back') || lower.includes('rear') || lower.includes('trasera') || lower.includes('environment')) {
      return `Cámara Trasera ${cameras.length > 1 ? index + 1 : ''}`.trim();
    }
    if (lower.includes('front') || lower.includes('frontal') || lower.includes('user') || lower.includes('selfie')) {
      return `Cámara Frontal ${cameras.length > 1 ? index + 1 : ''}`.trim();
    }
    if (lower.includes('integrated') || lower.includes('webcam')) {
      return `Cámara Integrada (${index + 1})`;
    }
    return label.length > 25 ? `${label.substring(0, 25)}...` : label || `Cámara ${index + 1}`;
  };

  // Cargar lista de dispositivos
  const loadCameras = useCallback(async () => {
    try {
      setScanError(null);
      const devices = await Html5Qrcode.getCameras();
      if (devices && devices.length > 0) {
        const formattedDevices = devices.map((d, i) => ({
          id: d.id,
          label: formatCameraLabel(d.label, i),
        }));
        setCameras(formattedDevices);

        // Priorizar cámara trasera
        const backCamera = devices.find(
          (d) =>
            d.label.toLowerCase().includes('back') ||
            d.label.toLowerCase().includes('rear') ||
            d.label.toLowerCase().includes('environment') ||
            d.label.toLowerCase().includes('trasera')
        );

        const defaultId = backCamera ? backCamera.id : devices[0].id;
        setSelectedCameraId((prev) => prev || defaultId);
      } else {
        setScanError('No se detectaron cámaras en este dispositivo.');
      }
    } catch (err: any) {
      setScanError('Presiona "Activar Cámara" y otorga los permisos necesarios.');
    }
  }, []);

  useEffect(() => {
    loadCameras();
  }, [loadCameras]);

  // Manejo de la cámara seleccionada
  useEffect(() => {
    if (!selectedCameraId) return;

    const qrContainerId = 'qr-reader-container';
    let isMounted = true;
    let scannerInstance: Html5Qrcode | null = null;

    const startCamera = async () => {
      try {
        setScanError(null);

        // Si ya había un scanner instanciado, detenerlo limpiamente
        if (html5QrcodeRef.current) {
          try {
            if (html5QrcodeRef.current.isScanning) {
              await html5QrcodeRef.current.stop();
            }
            html5QrcodeRef.current.clear();
          } catch (e) {
            // Ignorar errores al detener la cámara previa
          }
        }

        if (!isMounted) return;

        scannerInstance = new Html5Qrcode(qrContainerId);
        html5QrcodeRef.current = scannerInstance;

        const config: Html5QrcodeCameraScanConfig = {
          fps: 15,
          qrbox: (viewfinderWidth, viewfinderHeight) => {
            const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
            const qrboxSize = Math.floor(minEdge * 0.75);
            return { width: qrboxSize, height: qrboxSize };
          },
          aspectRatio: 1.0,
        };

        await scannerInstance.start(
          selectedCameraId,
          config,
          (decodedText) => {
            if (!isMounted) return;
            setLastScanned(decodedText);
            if (typeof window !== 'undefined' && 'vibrate' in navigator) {
              try {
                navigator.vibrate(100);
              } catch (e) {}
            }
            onScanSuccess(decodedText);
          },
          (errorMessage) => {
            if (onScanError) onScanError(errorMessage);
          }
        );

        if (isMounted) {
          setIsScanning(true);
        } else {
          // Si el componente se desmontó durante el inicio, detener inmediatamente
          scannerInstance.stop().catch(() => {});
        }
      } catch (err: any) {
        // Ignorar AbortError provocado por desinstalación/remoción de elemento de video
        if (err?.name === 'AbortError' || err?.message?.includes('interrupted')) {
          return;
        }
        if (isMounted) {
          setIsScanning(false);
          setScanError('No se pudo acceder a la cámara. Revisa que no esté usada por otra app.');
        }
      }
    };

    // Pequeño timeout para permitir que el elemento DOM del contenedor esté 100% montado
    const timer = setTimeout(() => {
      startCamera();
    }, 100);

    return () => {
      isMounted = false;
      clearTimeout(timer);
      if (scannerInstance) {
        if (scannerInstance.isScanning) {
          scannerInstance.stop().then(() => scannerInstance?.clear()).catch(() => {});
        } else {
          try {
            scannerInstance.clear();
          } catch (e) {}
        }
      }
    };
  }, [selectedCameraId, onScanSuccess, onScanError]);

  const handleSwitchCamera = () => {
    if (cameras.length < 2) return;
    const currentIndex = cameras.findIndex((c) => c.id === selectedCameraId);
    const nextIndex = (currentIndex + 1) % cameras.length;
    setSelectedCameraId(cameras[nextIndex].id);
  };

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
            {isScanning ? 'Cámara Activa' : 'Detenido'}
          </span>
        </div>
      </div>

      {/* Selector Personalizado de Cámaras */}
      <div className="w-full mb-3 flex items-center gap-2">
        <div className="relative flex-1">
          <select
            value={selectedCameraId}
            onChange={(e) => setSelectedCameraId(e.target.value)}
            disabled={cameras.length === 0}
            className="w-full bg-slate-950 border border-slate-700/80 text-slate-200 text-xs rounded-xl px-3 py-2.5 pr-8 appearance-none focus:outline-none focus:border-emerald-500 font-medium shadow-sm transition"
          >
            {cameras.length === 0 ? (
              <option value="">Buscando cámaras disponibles...</option>
            ) : (
              cameras.map((cam) => (
                <option key={cam.id} value={cam.id}>
                  📷 {cam.label}
                </option>
              ))
            )}
          </select>
          <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
            <Camera className="w-4 h-4" />
          </div>
        </div>

        {cameras.length > 1 && (
          <button
            onClick={handleSwitchCamera}
            title="Alternar Cámara"
            className="p-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-400 rounded-xl transition flex items-center justify-center shadow-sm"
          >
            <SwitchCamera className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Visor Didáctico con Guías Visuales */}
      <div className="relative w-full max-w-sm flex flex-col items-center">
        {/* Marco de Cámara Limpio */}
        <div className="w-full rounded-2xl overflow-hidden border border-slate-700/80 bg-slate-950 shadow-inner relative min-h-[250px] flex items-center justify-center">
          <div id="qr-reader-container" className="w-full"></div>

          {scanError && (
            <div className="absolute inset-0 p-4 bg-slate-950/95 flex flex-col items-center justify-center text-center gap-2 text-slate-200 z-20">
              <AlertCircle className="w-8 h-8 text-amber-400" />
              <p className="text-xs font-semibold text-slate-300">{scanError}</p>
              <button
                onClick={loadCameras}
                className="mt-2 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reintentar Permisos</span>
              </button>
            </div>
          )}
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
