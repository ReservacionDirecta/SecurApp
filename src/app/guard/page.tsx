'use client';

import { useState, useTransition, useEffect, useCallback } from 'react';
import QRScanner from '@/components/QRScanner';
import SignaturePad from '@/components/SignaturePad';
import { logPatrolScanAction, createIncidentAction, logAssetTransferAction } from '@/app/actions';
import { Shield, QrCode, PenTool, AlertTriangle, CheckCircle, MapPin, Loader2, PackageCheck } from 'lucide-react';

export default function GuardDashboard() {
  const [activeTab, setActiveTab] = useState<'patrol' | 'signature' | 'incident'>('patrol');
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [isPending, startTransition] = useTransition();

  // Datos simulados de guardia activo
  const currentGuard = { id: 'guard-001', name: 'Anthony Leon' };

  // Formulario Incidente
  const [incidentTitle, setIncidentTitle] = useState('');
  const [incidentDesc, setIncidentDesc] = useState('');
  const [severity, setSeverity] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'>('MEDIUM');

  // Formulario Activos
  const [assetSerial, setAssetSerial] = useState('EQUIPO-RADIO-01');
  const [transferType, setTransferType] = useState<'CHECK_OUT' | 'CHECK_IN'>('CHECK_OUT');

  const captureGPS = useCallback((silent = false) => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          if (!silent) {
            setStatusMessage({ text: 'GPS actualizado con éxito.', type: 'success' });
          }
        },
        (err) => {
          // Fallback silencioso / coordenadas por defecto si falla permisos/entorno
          setLocation({ lat: 19.4326, lng: -99.1332 });
          if (!silent) {
            setStatusMessage({ text: `GPS (ubicación por defecto): ${err.message}`, type: 'success' });
          }
        },
        { enableHighAccuracy: true, timeout: 5000 }
      );
    } else {
      setLocation({ lat: 19.4326, lng: -99.1332 });
    }
  }, []);

  // Actualización automática e invisible de la ubicación en cada carga/refresh de la web
  useEffect(() => {
    captureGPS(true);
  }, [captureGPS]);

  const handleQRScan = (code: string) => {
    const lat = location?.lat || 19.4326;
    const lng = location?.lng || -99.1332;

    startTransition(async () => {
      const res = await logPatrolScanAction({
        userId: currentGuard.id,
        checkpointCode: code,
        latitude: lat,
        longitude: lng,
      });

      if (res.success) {
        setStatusMessage({ text: `Rondín registrado: ${res.checkpointName}`, type: 'success' });
      } else {
        setStatusMessage({ text: `Error: ${res.error}`, type: 'error' });
      }
    });
  };

  const handleSignatureSave = (signatureBase64: string) => {
    startTransition(async () => {
      const res = await logAssetTransferAction({
        userId: currentGuard.id,
        assetSerialNumber: assetSerial,
        action: transferType,
        signatureBase64,
      });

      if (res.success) {
        setStatusMessage({ text: `Entrega de ${assetSerial} registrada con firma digital.`, type: 'success' });
      } else {
        setStatusMessage({ text: `Error: ${res.error}`, type: 'error' });
      }
    });
  };

  const handleIncidentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!incidentTitle || !incidentDesc) return;

    startTransition(async () => {
      const res = await createIncidentAction({
        userId: currentGuard.id,
        title: incidentTitle,
        description: incidentDesc,
        severity,
        latitude: location?.lat,
        longitude: location?.lng,
      });

      if (res.success) {
        setStatusMessage({ text: 'Incidencia reportada e integrada al panel directivo.', type: 'success' });
        setIncidentTitle('');
        setIncidentDesc('');
      } else {
        setStatusMessage({ text: `Error: ${res.error}`, type: 'error' });
      }
    });
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* Header Mobile */}
      <header className="px-5 py-4 bg-slate-900 border-b border-slate-800 flex justify-between items-center sticky top-0 z-50 shadow-md">
        <div className="flex items-center gap-2">
          <Shield className="w-6 h-6 text-emerald-400" />
          <span className="font-bold text-lg tracking-wide text-white">SecureAPP</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="bg-emerald-500/10 text-emerald-400 text-xs px-2.5 py-1 rounded-full border border-emerald-500/20 font-medium">
            Guardia: {currentGuard.name}
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-4 max-w-md mx-auto w-full flex flex-col gap-4">
        {statusMessage && (
          <div
            className={`p-3.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-between transition shadow-md ${
              statusMessage.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                : 'bg-red-500/10 border-red-500/30 text-red-400'
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 flex-shrink-0" />
              <span>{statusMessage.text}</span>
            </div>
          </div>
        )}

        {/* GPS Status Card */}
        <div className="p-3.5 bg-slate-900 rounded-xl border border-slate-800 flex justify-between items-center shadow-sm">
          <div className="flex items-center gap-3">
            <MapPin className="w-5 h-5 text-sky-400 flex-shrink-0 animate-pulse" />
            <div>
              <p className="text-xs text-slate-400 font-medium">Ubicación GPS Guardia (Auto)</p>
              <p className="text-xs font-semibold text-slate-200 mt-0.5">
                {location ? `${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}` : 'Obteniendo GPS...'}
              </p>
            </div>
          </div>
          <button
            onClick={() => captureGPS(false)}
            className="text-xs bg-slate-800 hover:bg-slate-700 text-sky-400 px-3 py-1.5 rounded-lg border border-slate-700 font-medium transition"
          >
            Refrescar GPS
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-900 rounded-xl border border-slate-800 shadow-inner">
          <button
            onClick={() => setActiveTab('patrol')}
            className={`py-2.5 rounded-lg text-xs font-semibold flex flex-col items-center gap-1 transition ${
              activeTab === 'patrol' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <QrCode className="w-4 h-4" />
            Rondín
          </button>
          <button
            onClick={() => setActiveTab('signature')}
            className={`py-2.5 rounded-lg text-xs font-semibold flex flex-col items-center gap-1 transition ${
              activeTab === 'signature' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <PenTool className="w-4 h-4" />
            Entrega
          </button>
          <button
            onClick={() => setActiveTab('incident')}
            className={`py-2.5 rounded-lg text-xs font-semibold flex flex-col items-center gap-1 transition ${
              activeTab === 'incident' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
            Incidente
          </button>
        </div>

        {/* Dynamic Views */}
        <div className="flex-1">
          {activeTab === 'patrol' && (
            <div className="flex flex-col gap-4">
              <QRScanner onScanSuccess={handleQRScan} />
            </div>
          )}

          {activeTab === 'signature' && (
            <div className="flex flex-col gap-4 bg-slate-900 p-4 rounded-2xl border border-slate-800">
              <div className="flex items-center gap-2 text-slate-200 font-semibold text-sm">
                <PackageCheck className="w-4 h-4 text-emerald-400" />
                <span>Control de Activo / Equipo</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={assetSerial}
                  onChange={(e) => setAssetSerial(e.target.value)}
                  placeholder="Código/Serie de Activo"
                  className="flex-1 bg-slate-800 border border-slate-700 rounded-lg p-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
                <select
                  value={transferType}
                  onChange={(e) => setTransferType(e.target.value as any)}
                  className="bg-slate-800 border border-slate-700 rounded-lg p-2 text-xs text-white focus:outline-none"
                >
                  <option value="CHECK_OUT">Entrega</option>
                  <option value="CHECK_IN">Recepción</option>
                </select>
              </div>

              <SignaturePad onSave={handleSignatureSave} />
            </div>
          )}

          {activeTab === 'incident' && (
            <form onSubmit={handleIncidentSubmit} className="p-4 bg-slate-900 rounded-2xl border border-slate-800 flex flex-col gap-3">
              <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                Reporte de Evidencia de Incidencia
              </h3>
              <input
                type="text"
                value={incidentTitle}
                onChange={(e) => setIncidentTitle(e.target.value)}
                placeholder="Título de la Incidencia"
                required
                className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as any)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2.5 text-xs text-white focus:outline-none"
              >
                <option value="LOW">Severidad: Baja</option>
                <option value="MEDIUM">Severidad: Media</option>
                <option value="HIGH">Severidad: Alta</option>
                <option value="CRITICAL">Severidad: Crítica</option>
              </select>
              <textarea
                value={incidentDesc}
                onChange={(e) => setIncidentDesc(e.target.value)}
                placeholder="Detalla los hechos acontecidos..."
                rows={3}
                required
                className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                disabled={isPending}
                className="w-full py-3 bg-red-600 hover:bg-red-500 text-white font-bold rounded-xl text-sm transition shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Registrar e Informar a Dirección'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
