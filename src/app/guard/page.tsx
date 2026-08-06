'use client';

import { useState, useTransition, useEffect, useCallback } from 'react';
import QRScanner from '@/components/QRScanner';
import SignaturePad from '@/components/SignaturePad';
import { logPatrolScanAction, createIncidentAction, logAssetTransferAction, getCurrentUserAction, logoutAction, endShiftAction, getActiveShiftAction, startShiftAction } from '@/app/actions';
import { useRouter } from 'next/navigation';
import { Shield, QrCode, PenTool, AlertTriangle, CheckCircle, MapPin, Loader2, PackageCheck, Camera, LogOut } from 'lucide-react';

export default function GuardDashboard() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'patrol' | 'signature' | 'incident'>('patrol');
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [currentUser, setCurrentUser] = useState<{ id: string; name: string; role: string } | null>(null);
  const [isLoadingUser, setIsLoadingUser] = useState(true);

  // Formulario Incidente
  const [incidentTitle, setIncidentTitle] = useState('');
  const [incidentDesc, setIncidentDesc] = useState('');
  const [severity, setSeverity] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'>('MEDIUM');
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  // Formulario Activos
  const [assetSerial, setAssetSerial] = useState('EQUIPO-RADIO-01');
  const [transferType, setTransferType] = useState<'CHECK_OUT' | 'CHECK_IN'>('CHECK_OUT');

  // Turno activo
  const [activeShift, setActiveShift] = useState<{ id: string; startTime: Date | string } | null>(null);

  // Fetch current user on mount
  useEffect(() => {
    const fetchCurrentUser = async () => {
      setIsLoadingUser(true);
      const result = await getCurrentUserAction();
      if (result.success && result.user) {
        setCurrentUser(result.user);
      } else {
        setCurrentUser(null);
      }
      setIsLoadingUser(false);
    };

    fetchCurrentUser();
  }, []);

  // Fetch active shift on mount and after scan
  useEffect(() => {
    if (!currentUser) return;
    const fetchActiveShift = async () => {
      const r = await getActiveShiftAction(currentUser.id);
      if (r.success && r.shift) {
        setActiveShift({ id: r.shift.id, startTime: r.shift.startTime });
      }
    };
    fetchActiveShift();
  }, [currentUser]);

  // Logout handler
  const handleLogout = async () => {
    await logoutAction();
    router.push('/login');
  };

  // End shift handler
  const handleEndShift = async () => {
    if (!currentUser) return;
    const r = await endShiftAction(currentUser.id);
    if (r.success) {
      setActiveShift(null);
      setStatusMessage({ text: 'Turno finalizado correctamente.', type: 'success' });
    } else {
      setStatusMessage({ text: r.error || 'Error al finalizar turno', type: 'error' });
    }
  };

  // Start shift handler
  const handleStartShift = async () => {
    if (!currentUser) return;
    const r = await startShiftAction(currentUser.id);
    if (r.success && r.shift) {
      setActiveShift({ id: r.shift.id, startTime: r.shift.startTime });
      setStatusMessage({ text: 'Turno iniciado correctamente.', type: 'success' });
    } else {
      setStatusMessage({ text: r.error || 'Error al iniciar turno', type: 'error' });
    }
  };

  // Función robusta para capturar GPS
  const captureGPS = useCallback((silent = false) => {
    if (typeof window !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          if (!silent) setStatusMessage({ text: 'GPS actualizado.', type: 'success' });
        },
        (err) => {
          // Fallback a coordenadas por defecto si no hay señal o permiso
          setLocation((prev) => prev || { lat: 19.4326, lng: -99.1332 });
          if (!silent) setStatusMessage({ text: `GPS: ${err.message}`, type: 'error' });
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    } else {
      setLocation({ lat: 19.4326, lng: -99.1332 });
    }
  }, []);

  // Captura automática de GPS al montar la vista / refrescar la web
  useEffect(() => {
    captureGPS(true);
  }, [captureGPS]);

  const handlePhotoCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setPhotoPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleQRScan = async (code: string) => {
    if (!currentUser) return;
    setIsPending(true);
    const lat = location?.lat || 19.4326;
    const lng = location?.lng || -99.1332;

    const res = await logPatrolScanAction({
      userId: currentUser.id,
      checkpointCode: code,
      latitude: lat,
      longitude: lng,
    });

    setIsPending(false);
    if (res.success) {
      setStatusMessage({ text: `Rondín registrado: ${res.checkpointName}`, type: 'success' });
      // Set active shift indicator (shift was created/exists)
      if (res.log?.shiftId) {
        setActiveShift({ id: res.log.shiftId, startTime: new Date().toISOString() });
      }
    } else {
      setStatusMessage({ text: `Error: ${res.error}`, type: 'error' });
    }
  };

  const handleSignatureSave = async (signatureBase64: string) => {
    if (!currentUser) return;
    setIsPending(true);
    const res = await logAssetTransferAction({
      userId: currentUser.id,
      assetSerialNumber: assetSerial,
      action: transferType,
      signatureBase64,
    });

    setIsPending(false);
    if (res.success) {
      setStatusMessage({ text: `Entrega de ${assetSerial} registrada con firma.`, type: 'success' });
    } else {
      setStatusMessage({ text: `Error: ${res.error}`, type: 'error' });
    }
  };

  const handleIncidentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incidentTitle || !incidentDesc) return;
    if (!currentUser) return;

    setIsPending(true);
    const res = await createIncidentAction({
      userId: currentUser.id,
      title: incidentTitle,
      description: incidentDesc,
      severity,
      latitude: location?.lat,
      longitude: location?.lng,
      imageBase64: photoPreview || undefined,
    });

    setIsPending(false);
    if (res.success) {
      setStatusMessage({ text: 'Incidencia con evidencia foto enviada a dirección.', type: 'success' });
      setIncidentTitle('');
      setIncidentDesc('');
      setPhotoPreview(null);
    } else {
      setStatusMessage({ text: `Error: ${res.error}`, type: 'error' });
    }
  };

  if (isLoadingUser) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-slate-100 flex items-center gap-2">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
          <span>Cargando sesión...</span>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <div className="text-slate-100 text-center">Sesión no válida. Redirigiendo al inicio de sesión...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* Header Mobile */}
      <header className="px-5 py-4 bg-slate-900 border-b border-slate-800 flex justify-between items-center sticky top-0 z-50 shadow-md">
        <div className="flex items-center gap-2">
          <Shield className="w-6 h-6 text-emerald-400" />
          <span className="font-bold text-lg tracking-wide text-white">SecurApp</span>
        </div>
        <div className="flex items-center gap-3">
          {activeShift ? (
            <span className="bg-green-500/10 text-green-400 text-xs px-2.5 py-1 rounded-full border border-green-500/20 font-medium animate-pulse">
              Turno Activo
            </span>
          ) : (
            <button
              onClick={handleStartShift}
              className="text-xs bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 rounded-lg font-medium transition"
            >
              Iniciar Turno
            </button>
          )}
          <span className="bg-emerald-500/10 text-emerald-400 text-xs px-2.5 py-1 rounded-full border border-emerald-500/20 font-medium">
            {currentUser.name} ({currentUser.role})
          </span>
          {activeShift && (
            <button
              onClick={handleEndShift}
              className="text-xs bg-slate-800 hover:bg-slate-700 text-sky-400 px-3 py-1.5 rounded-lg border border-slate-700 font-medium transition"
            >
              Fin Turno
            </button>
          )}
          <button
            onClick={handleLogout}
            className="text-xs bg-slate-800 hover:bg-red-900/50 text-red-400 px-3 py-1.5 rounded-lg border border-slate-700 font-medium transition"
          >
            <LogOut className="w-3 h-3 inline mr-1" />Salir
          </button>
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
            GPS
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
              {/* Botón de Captura de Foto */}
              <div className="flex flex-col gap-2">
                <label className="flex items-center justify-center gap-2 p-3 bg-slate-800 hover:bg-slate-700 border border-dashed border-slate-600 rounded-xl cursor-pointer text-xs font-semibold text-sky-400 transition">
                  <Camera className="w-4 h-4" />
                  <span>{photoPreview ? 'Cambiar Foto de Evidencia' : 'Tomar / Adjuntar Foto de Campo'}</span>
                  <input type="file" accept="image/*" capture="environment" onChange={handlePhotoCapture} className="hidden" />
                </label>
                {photoPreview && (
                  <div className="relative rounded-lg overflow-hidden border border-slate-700 max-h-40">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photoPreview} alt="Preview Evidencia" className="w-full h-full object-cover" />
                  </div>
                )}
              </div>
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