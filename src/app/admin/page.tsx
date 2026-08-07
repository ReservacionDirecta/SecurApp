'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { getCurrentUserAction, logoutAction } from '@/lib/actions/auth';
import { getShiftsAction, getGuardLocationAction, endShiftAction } from '@/lib/actions/patrol';
import { getIncidentsAction, getIncidentDetailAction, reviewIncidentAction, unreviewIncidentAction } from '@/lib/actions/incidents';
import { getAssetsAction } from '@/lib/actions/assets';
import {
  getGuardsWithStatus,
  getAdminDashboardData,
  getGuardDetailsAction,
  getCheckpointsAction,
  getPropertiesAction,
  getPropertyAction,
  createPropertyAction,
  updatePropertyAction,
  deletePropertyAction,
  createCheckpointAction,
  updateCheckpointAction,
  deleteCheckpointAction,
  createGuardAction,
  updateGuardAction,
  deleteGuardAction,
  getRecentActivityAction,
} from '@/lib/actions/admin';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';

const LocationPicker = dynamic(() => import('@/components/LocationPicker'), { ssr: false });

// ─── Interfaces ──────────────────────────────────────────────────────────────

interface GuardSummary {
  id: string;
  name: string;
  email: string;
  role: string;
  fotocheckUrl: string | null;
  isOnDuty: boolean;
  lastKnownLocation: { latitude: number; longitude: number } | null;
  lastKnownLocationTime: Date | string | null;
}

interface GuardDetail {
  id: string;
  name: string;
  email: string;
  role: string;
  fotocheckUrl: string | null;
  createdAt: Date | string;
  shifts: Array<{
    id: string;
    startTime: Date | string;
    endTime: Date | string | null;
    status: string;
    patrolLogs: Array<{
      id: string;
      scannedAt: Date | string;
      latitude: number;
      longitude: number;
      checkpoint: { name: string };
    }>;
  }>;
  patrolLogs: Array<{
    id: string;
    scannedAt: Date | string;
    latitude: number;
    longitude: number;
    checkpoint: { name: string; code: string };
  }>;
  incidents: Array<{
    id: string;
    title: string;
    severity: string;
    createdAt: Date | string;
  }>;
  assetLogs: Array<{
    id: string;
    action: string;
    createdAt: Date | string;
    asset: { name: string; serialNumber: string };
  }>;
}

interface Incident {
  id: string;
  title: string;
  description: string;
  severity: string;
  latitude: number | null;
  longitude: number | null;
  imageUrl: string | null;
  reviewed: boolean;
  reviewNotes: string | null;
  reviewedAt: Date | string | null;
  createdAt: Date | string;
  user: { name: string; email: string };
}

interface Asset {
  id: string;
  name: string;
  serialNumber: string;
  category: string;
  status: string;
  createdAt: Date | string;
  assetLogs: Array<{
    id: string;
    action: string;
    createdAt: Date | string;
    user: { name: string };
  }>;
}

interface Checkpoint {
  id: string;
  code: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
  createdAt: Date | string;
  patrolLogs: Array<{ scannedAt: Date | string }>;
}

interface Shift {
  id: string;
  startTime: Date | string;
  endTime: Date | string | null;
  status: string;
  user: { name: string; email: string };
  patrolLogs: Array<{
    id: string;
    scannedAt: Date | string;
    latitude: number;
    longitude: number;
    checkpoint: { name: string; code: string };
  }>;
}

interface Property {
  id: string;
  name: string;
  description: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  createdAt: Date | string;
  checkpoints: Array<{
    id: string;
    code: string;
    name: string;
    latitude: number | null;
    longitude: number | null;
  }>;
}

type Tab = 'dashboard' | 'guards' | 'incidents' | 'assets' | 'checkpoints' | 'shifts' | 'properties';

interface Notification {
  type: string;
  time: string;
  text: string;
  id: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function timeAgo(dateStr: string): string {
  const now = new Date();
  const date = new Date(dateStr);
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (seconds < 60) return 'ahora';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `hace ${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `hace ${hours}h`;
  const days = Math.floor(hours / 24);
  return `hace ${days}d`;
}

// ─── Sub-components ──────────────────────────────────────────────────────────

function Table({ columns, children }: { columns: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 shadow-sm">
      <table className="min-w-full bg-white divide-y divide-slate-200">
        <thead className="bg-slate-50">
          <tr>
            {columns.map((col) => (
              <th key={col} className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">{col}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
    </div>
  );
}

function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[500] flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto relative z-[501]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 className="text-lg font-bold text-slate-800">{title}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-2xl leading-none">&times;</button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

function SeverityBadge({ severity }: { severity: string }) {
  const colors: Record<string, string> = {
    LOW: 'bg-green-100 text-green-700',
    MEDIUM: 'bg-yellow-100 text-yellow-700',
    HIGH: 'bg-orange-100 text-orange-700',
    CRITICAL: 'bg-red-100 text-red-700',
  };
  const labels: Record<string, string> = { LOW: 'Baja', MEDIUM: 'Media', HIGH: 'Alta', CRITICAL: 'Crítica' };
  return <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${colors[severity] || 'bg-gray-100 text-gray-600'}`}>{labels[severity] || severity}</span>;
}

function AssetStatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    AVAILABLE: 'bg-green-100 text-green-700',
    ASSIGNED: 'bg-blue-100 text-blue-700',
    MAINTENANCE: 'bg-yellow-100 text-yellow-700',
    RETIRED: 'bg-gray-100 text-gray-600',
  };
  const labels: Record<string, string> = { AVAILABLE: 'Disponible', ASSIGNED: 'Asignado', MAINTENANCE: 'Mantenimiento', RETIRED: 'Retirado' };
  return <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${colors[status] || 'bg-gray-100 text-gray-600'}`}>{labels[status] || status}</span>;
}

// ─── Toast ───────────────────────────────────────────────────────────────────

function Toast({ message, visible, type, onClose }: { message: string; visible: boolean; type: string; onClose: () => void }) {
  useEffect(() => {
    if (visible) {
      const timer = setTimeout(onClose, 5000);
      return () => clearTimeout(timer);
    }
  }, [visible, onClose]);

  if (!visible) return null;

  const icons: Record<string, string> = { SCAN: '📍', INCIDENT: '⚠️', ASSET: '📦' };
  const bgColors: Record<string, string> = {
    SCAN: 'border-l-4 border-l-emerald-500',
    INCIDENT: 'border-l-4 border-l-red-500',
    ASSET: 'border-l-4 border-l-blue-500',
  };

  return (
    <div className={`fixed top-4 right-4 z-[600] bg-white border border-slate-200 shadow-xl rounded-lg p-4 max-w-sm ${bgColors[type] || 'border-l-4 border-l-slate-400'} animate-[slideIn_0.3s_ease-out]`}>
      <div className="flex items-center gap-3">
        <span className="text-xl">{icons[type] || '🔔'}</span>
        <p className="text-sm text-slate-700 flex-1">{message}</p>
        <button onClick={onClose} className="text-slate-400 hover:text-slate-600 ml-2 text-lg">&times;</button>
      </div>
    </div>
  );
}

// ─── Notification Bell ───────────────────────────────────────────────────────

function NotificationBell({
  notifications,
  unreadCount,
  onToggle,
  show,
}: {
  notifications: Notification[];
  unreadCount: number;
  onToggle: () => void;
  show: boolean;
}) {
  return (
    <div className="relative">
      <button
        onClick={onToggle}
        className="relative p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition"
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center font-bold">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>
      {show && (
        <div className="absolute right-0 top-full mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-2xl z-[500] max-h-96 overflow-y-auto">
          <div className="p-3 border-b border-slate-100 sticky top-0 bg-white">
            <h3 className="text-sm font-bold text-slate-700">Notificaciones</h3>
          </div>
          {notifications.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-400">Sin notificaciones</div>
          ) : (
            notifications.slice(0, 20).map((n, i) => (
              <div key={`${n.id}-${i}`} className="px-3 py-2.5 border-b border-slate-50 hover:bg-slate-50 transition">
                <div className="flex items-start gap-2.5">
                  <span className="text-base mt-0.5">
                    {n.type === 'SCAN' ? '📍' : n.type === 'INCIDENT' ? '⚠️' : '📦'}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-slate-700 leading-relaxed">{n.text}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{timeAgo(n.time)}</p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

// ─── Guard Form ──────────────────────────────────────────────────────────────

function GuardForm({
  initialData,
  onSuccess,
}: {
  initialData?: GuardSummary | null;
  onSuccess: () => void;
}) {
  const [name, setName] = useState(initialData?.name || '');
  const [email, setEmail] = useState(initialData?.email || '');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [role, setRole] = useState(initialData?.role || 'GUARD');
  const [fotocheckUrl, setFotocheckUrl] = useState(initialData?.fotocheckUrl || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) { setError('Nombre y email son obligatorios'); return; }
    if (!initialData && !password.trim()) { setError('La contraseña es obligatoria para nuevos guardias'); return; }
    setSaving(true);
    setError('');
    try {
      const data: any = {
        name: name.trim(),
        email: email.trim(),
        role,
        pin: pin.trim() || undefined,
        fotocheckUrl: fotocheckUrl.trim() || undefined,
      };
      if (password.trim()) data.password = password.trim();
      const r = initialData
        ? await updateGuardAction(initialData.id, data)
        : await createGuardAction(data);
      if (r.success) onSuccess();
      else setError(r.error || 'Error al guardar');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <p className="text-sm text-red-600 bg-red-50 p-2 rounded-lg">{error}</p>}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Nombre *</label>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900" placeholder="Nombre completo" />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Email *</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900" placeholder="correo@ejemplo.com" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Contraseña {initialData ? '(vacío = no cambiar)' : '*'}
          </label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900" placeholder="••••••••" />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">PIN</label>
          <input type="text" value={pin} onChange={(e) => setPin(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900" placeholder="4-6 dígitos" maxLength={6} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Rol</label>
          <select value={role} onChange={(e) => setRole(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900">
            <option value="GUARD">Guardia</option>
            <option value="SUPERVISOR">Supervisor</option>
            <option value="ADMIN">Administrador</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Fotocheck URL</label>
          <input type="text" value={fotocheckUrl} onChange={(e) => setFotocheckUrl(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900" placeholder="https://..." />
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" onClick={onSuccess} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg transition">Cancelar</button>
        <button type="submit" disabled={saving} className="px-4 py-2 text-sm bg-emerald-600 hover:bg-emerald-500 text-white font-medium rounded-lg transition disabled:opacity-50">
          {saving ? 'Guardando...' : initialData ? 'Actualizar' : 'Crear Guardia'}
        </button>
      </div>
    </form>
  );
}

// ─── Guard Profile Modal ─────────────────────────────────────────────────────

function GuardProfileModal({
  guard,
  loading,
  onClose,
}: {
  guard: GuardDetail | null;
  loading: boolean;
  onClose: () => void;
}) {
  return (
    <Modal open={!!guard || loading} onClose={onClose} title={`Perfil: ${guard?.name || ''}`}>
      {loading && <p className="text-center py-8 text-slate-400">Cargando detalles...</p>}
      {guard && !loading && (
        <div className="space-y-6">
          {/* Fotocheck */}
          {guard.fotocheckUrl && (
            <div className="flex justify-center">
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200">
                <img src={guard.fotocheckUrl} alt={`Fotocheck de ${guard.name}`} className="w-40 h-48 object-cover rounded-lg" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                <p className="text-xs text-slate-400 text-center mt-2">Fotocheck</p>
              </div>
            </div>
          )}

          {/* Info general */}
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-slate-50 rounded-lg p-4">
              <p className="text-xs text-slate-500 uppercase font-medium">Nombre</p>
              <p className="text-sm font-bold text-slate-800">{guard.name}</p>
            </div>
            <div className="bg-slate-50 rounded-lg p-4">
              <p className="text-xs text-slate-500 uppercase font-medium">Correo</p>
              <p className="text-sm font-bold text-slate-800">{guard.email}</p>
            </div>
            <div className="bg-slate-50 rounded-lg p-4">
              <p className="text-xs text-slate-500 uppercase font-medium">Rol</p>
              <p className="text-sm font-bold text-slate-800">{guard.role}</p>
            </div>
            <div className="bg-slate-50 rounded-lg p-4">
              <p className="text-xs text-slate-500 uppercase font-medium">Registro</p>
              <p className="text-sm font-bold text-slate-800">{new Date(guard.createdAt).toLocaleDateString()}</p>
            </div>
          </div>

          {/* Turnos recientes */}
          <div>
            <h4 className="text-sm font-bold text-slate-700 mb-2">Turnos Recientes</h4>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {guard.shifts.map((s) => (
                <div key={s.id} className="flex items-center justify-between text-sm py-2 px-3 bg-slate-50 rounded-lg">
                  <span className="text-slate-700">{new Date(s.startTime).toLocaleString()} — {s.endTime ? new Date(s.endTime).toLocaleString() : 'En curso'}</span>
                  <span className={`text-xs font-semibold ${s.status === 'ACTIVE' ? 'text-green-600' : 'text-slate-400'}`}>{s.status === 'ACTIVE' ? 'ACTIVO' : 'COMPLETADO'}</span>
                </div>
              ))}
              {guard.shifts.length === 0 && <p className="text-sm text-slate-400 italic">Sin turnos</p>}
            </div>
          </div>

          {/* Últimos escaneos */}
          <div>
            <h4 className="text-sm font-bold text-slate-700 mb-2">Últimos Escaneos</h4>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {guard.patrolLogs.map((pl) => (
                <div key={pl.id} className="flex items-center justify-between text-sm py-2 px-3 bg-slate-50 rounded-lg">
                  <span className="text-slate-700">{pl.checkpoint?.name} <span className="text-slate-400">({pl.checkpoint?.code})</span></span>
                  <span className="text-xs text-slate-400">{new Date(pl.scannedAt).toLocaleString()}</span>
                </div>
              ))}
              {guard.patrolLogs.length === 0 && <p className="text-sm text-slate-400 italic">Sin escaneos</p>}
            </div>
          </div>

          {/* Incidencias */}
          <div>
            <h4 className="text-sm font-bold text-slate-700 mb-2">Incidencias Reportadas</h4>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {guard.incidents.map((inc) => (
                <div key={inc.id} className="flex items-center justify-between text-sm py-2 px-3 bg-slate-50 rounded-lg">
                  <span className="text-slate-700">{inc.title}</span>
                  <div className="flex items-center gap-2">
                    <SeverityBadge severity={inc.severity} />
                    <span className="text-xs text-slate-400">{new Date(inc.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>
              ))}
              {guard.incidents.length === 0 && <p className="text-sm text-slate-400 italic">Sin incidencias</p>}
            </div>
          </div>

          {/* Activos */}
          <div>
            <h4 className="text-sm font-bold text-slate-700 mb-2">Movimiento de Activos</h4>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {guard.assetLogs.map((al) => (
                <div key={al.id} className="flex items-center justify-between text-sm py-2 px-3 bg-slate-50 rounded-lg">
                  <span className="text-slate-700">{al.asset?.name} <span className="text-slate-400">({al.asset?.serialNumber})</span></span>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-semibold ${al.action === 'CHECK_OUT' ? 'text-orange-600' : 'text-green-600'}`}>{al.action === 'CHECK_OUT' ? 'Retirado' : 'Devuelto'}</span>
                    <span className="text-xs text-slate-400">{new Date(al.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>
              ))}
              {guard.assetLogs.length === 0 && <p className="text-sm text-slate-400 italic">Sin movimientos</p>}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

// ─── Incident Detail Modal ───────────────────────────────────────────────────

function IncidentDetailModal({
  incidentId,
  onClose,
  onSaved,
}: {
  incidentId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [incident, setIncident] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [reviewed, setReviewed] = useState(false);
  const [reviewNotes, setReviewNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (incidentId) {
      setLoading(true);
      getIncidentDetailAction(incidentId).then((r) => {
        if (r.success && r.incident) {
          setIncident(r.incident);
          setReviewed(r.incident.reviewed || false);
          setReviewNotes(r.incident.reviewNotes || '');
        }
        setLoading(false);
      });
    }
  }, [incidentId]);

  const handleSaveReview = async () => {
    setSaving(true);
    try {
      if (reviewed) {
        await reviewIncidentAction(incidentId, reviewNotes);
      } else {
        await unreviewIncidentAction(incidentId);
      }
      onSaved();
      onClose();
    } catch (e) {
      console.error('Error saving review:', e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={!!incidentId} onClose={onClose} title="Detalle de Incidencia">
      {loading && <p className="text-center py-8 text-slate-400">Cargando...</p>}
      {incident && !loading && (
        <div className="space-y-6">
          {/* Título y severidad */}
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-xl font-bold text-slate-800">{incident.title}</h3>
              <p className="text-sm text-slate-500 mt-1">
                Reportada por <span className="font-medium text-slate-700">{incident.user?.name}</span>
                {' · '}
                {new Date(incident.createdAt).toLocaleString()}
              </p>
            </div>
            <SeverityBadge severity={incident.severity} />
          </div>

          {/* Descripción */}
          <div>
            <h4 className="text-xs font-semibold text-slate-500 uppercase mb-1">Descripción</h4>
            <p className="text-sm text-slate-700 bg-slate-50 rounded-lg p-3">{incident.description || 'Sin descripción'}</p>
          </div>

          {/* Foto */}
          {incident.imageUrl && (
            <div>
              <h4 className="text-xs font-semibold text-slate-500 uppercase mb-2">Foto adjunta</h4>
              <div className="rounded-lg overflow-hidden border border-slate-200">
                <img src={incident.imageUrl} alt="Foto de la incidencia" className="max-w-full max-h-80 object-contain mx-auto" />
              </div>
            </div>
          )}

          {/* Ubicación en mapa */}
          {incident.latitude && incident.longitude && (
            <div>
              <h4 className="text-xs font-semibold text-slate-500 uppercase mb-2">Ubicación</h4>
              <div className="rounded-lg overflow-hidden border border-slate-200 h-[250px]">
                <IncidentMapInline latitude={incident.latitude} longitude={incident.longitude} />
              </div>
              <a
                href={`https://www.openstreetmap.org/#map=18/${incident.latitude}/${incident.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="text-xs text-blue-600 hover:underline mt-1 inline-block"
              >
                Abrir en OpenStreetMap ↗
              </a>
            </div>
          )}

          {/* Sección de revisión */}
          <div className="border-t border-slate-200 pt-4">
            <h4 className="text-sm font-bold text-slate-700 mb-3">Revisión</h4>
            <div className="space-y-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={reviewed}
                  onChange={(e) => setReviewed(e.target.checked)}
                  className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 text-slate-900"
                />
                <span className="text-sm text-slate-700">Marcada como revisada</span>
              </label>
              {reviewed && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Anotaciones</label>
                  <textarea
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900"
                    rows={3}
                    placeholder="Escribe tus notas de revisión..."
                  />
                </div>
              )}
              <div className="flex justify-end">
                <button
                  onClick={handleSaveReview}
                  disabled={saving}
                  className="px-4 py-2 text-sm bg-emerald-600 hover:bg-emerald-500 text-white font-medium rounded-lg transition disabled:opacity-50"
                >
                  {saving ? 'Guardando...' : 'Guardar Revisión'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

// ─── Incident Map (small inline Leaflet for modal) ───────────────────────────

function IncidentMapInline({ latitude, longitude }: { latitude: number; longitude: number }) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<any>(null);
  const initRef = useRef(false);

  useEffect(() => {
    if (!mapRef.current || initRef.current) return;
    initRef.current = true;

    import('leaflet').then((leafletMod) => {
      const L = leafletMod.default || leafletMod;
      delete (L.Icon.Default.prototype as any)._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
        iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      });

      const map = L.map(mapRef.current!).setView([latitude, longitude], 16);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
      }).addTo(map);

      L.marker([latitude, longitude]).addTo(map).bindPopup('Ubicación de incidencia').openPopup();
      mapInstance.current = map;
    }).catch(console.error);

    return () => {
      if (mapInstance.current) {
        mapInstance.current.remove();
        mapInstance.current = null;
        initRef.current = false;
      }
    };
  }, [latitude, longitude]);

  return <div ref={mapRef} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} />;
}

// ─── LocationPickerMapInline (property map with checkpoints) ─────────────────

function LocationPickerMapInline({
  latitude,
  longitude,
  checkpoints,
  onCheckpointClick,
  readonly,
}: {
  latitude?: number | null;
  longitude?: number | null;
  checkpoints: Array<{ id: string; name: string; code: string; latitude: number | null; longitude: number | null }>;
  onCheckpointClick?: (cp: any) => void;
  readonly?: boolean;
}) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<any>(null);
  const markersRef = useRef<any[]>([]);
  const leafletRef = useRef<any>(null);

  // Initialize map once
  useEffect(() => {
    if (!mapRef.current) return;

    let isCancelled = false;

    import('leaflet').then((leafletMod) => {
      if (isCancelled || !mapRef.current) return;
      const L = leafletMod.default || leafletMod;
      leafletRef.current = L;

      delete (L.Icon.Default.prototype as any)._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
        iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      });

      if (mapInstance.current) {
        mapInstance.current.remove();
      }

      const map = L.map(mapRef.current, {
        zoomControl: true,
        scrollWheelZoom: true,
      }).setView([-12.0464, -77.0428], 15);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);

      mapInstance.current = map;

      // Invalidate size multiple times to ensure full tile rendering after DOM transitions
      [50, 150, 400, 800].forEach((delay) => {
        setTimeout(() => {
          if (mapInstance.current) {
            mapInstance.current.invalidateSize();
          }
        }, delay);
      });
    }).catch(console.error);

    return () => {
      isCancelled = true;
      if (mapInstance.current) {
        mapInstance.current.remove();
        mapInstance.current = null;
      }
    };
  }, []);

  // Update view and markers when props change
  useEffect(() => {
    const map = mapInstance.current;
    const L = leafletRef.current || (typeof window !== 'undefined' ? (window as any).L : null);
    if (!map || !L) return;

    // Clear old markers
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    const bounds: any[] = [];

    // Property marker
    if (latitude && longitude) {
      const propMarker = L.marker([latitude, longitude], {
        icon: L.divIcon({
          className: '',
          html: '<div style="background:#059669;color:white;border-radius:50%;width:32px;height:32px;display:flex;align-items:center;justify-content:center;font-size:16px;border:2px solid white;box-shadow:0 3px 6px rgba(0,0,0,0.4)">🏢</div>',
          iconSize: [32, 32],
          iconAnchor: [16, 16],
        }),
      }).addTo(map).bindPopup(`<b>Propiedad Principal</b><br/>Lat: ${latitude.toFixed(4)}, Lng: ${longitude.toFixed(4)}`);
      markersRef.current.push(propMarker);
      bounds.push([latitude, longitude]);
    }

    // Checkpoint markers
    checkpoints.forEach((cp) => {
      if (cp.latitude && cp.longitude) {
        const cpMarker = L.marker([cp.latitude, cp.longitude], {
          icon: L.divIcon({
            className: '',
            html: '<div style="background:#2563eb;color:white;border-radius:50%;width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-size:14px;border:2px solid white;box-shadow:0 3px 6px rgba(0,0,0,0.4)">📍</div>',
            iconSize: [28, 28],
            iconAnchor: [14, 14],
          }),
        }).addTo(map).bindPopup(`<b>${cp.name}</b><br/>Código: ${cp.code}`);
        cpMarker.on('click', () => onCheckpointClick?.(cp));
        markersRef.current.push(cpMarker);
        bounds.push([cp.latitude, cp.longitude]);
      }
    });

    // Center map on property or fit all markers
    [100, 300].forEach((delay) => {
      setTimeout(() => {
        if (!mapInstance.current) return;
        mapInstance.current.invalidateSize();
        if (bounds.length > 1) {
          mapInstance.current.fitBounds(bounds, { padding: [40, 40] });
        } else if (bounds.length === 1) {
          mapInstance.current.setView(bounds[0], 16);
        } else {
          const defaultLat = latitude ?? -12.0464;
          const defaultLng = longitude ?? -77.0428;
          mapInstance.current.setView([defaultLat, defaultLng], 15);
        }
      }, delay);
    });
  }, [latitude, longitude, checkpoints, onCheckpointClick]);

  return <div ref={mapRef} className="w-full h-full rounded-xl border border-slate-200" />;
}

// ─── Property Form ───────────────────────────────────────────────────────────

function PropertyForm({
  initialData,
  onSuccess,
}: {
  initialData?: Property | null;
  onSuccess: () => void;
}) {
  const [name, setName] = useState(initialData?.name || '');
  const [description, setDescription] = useState(initialData?.description || '');
  const [address, setAddress] = useState(initialData?.address || '');
  const [latitude, setLatitude] = useState<number | null>(initialData?.latitude ?? null);
  const [longitude, setLongitude] = useState<number | null>(initialData?.longitude ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError('El nombre es obligatorio'); return; }
    setSaving(true);
    setError('');
    try {
      const data = { name: name.trim(), description: description.trim() || undefined, address: address.trim() || undefined, latitude: latitude ?? undefined, longitude: longitude ?? undefined };
      const r = initialData
        ? await updatePropertyAction(initialData.id, data)
        : await createPropertyAction(data);
      if (r.success) onSuccess();
      else setError(r.error || 'Error al guardar');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <p className="text-sm text-red-600 bg-red-50 p-2 rounded">{error}</p>}
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Nombre *</label>
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900" placeholder="Ej: Propiedad Principal" />
      </div>
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Dirección</label>
        <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900" placeholder="Ej: Av. Principal 123" />
      </div>
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Descripción</label>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900" rows={2} placeholder="Descripción opcional..." />
      </div>
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Ubicación (clickea en el mapa)</label>
        <div className="rounded-xl overflow-hidden border border-slate-200 shadow-sm bg-slate-50">
          <LocationPicker latitude={latitude} longitude={longitude} onLocationChange={(lat, lng) => { setLatitude(lat); setLongitude(lng); }} height="250px" />
        </div>
        {latitude && longitude && <p className="text-xs text-slate-400 mt-1">Lat: {latitude.toFixed(4)}, Lng: {longitude.toFixed(4)}</p>}
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" onClick={onSuccess} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg transition">Cancelar</button>
        <button type="submit" disabled={saving} className="px-4 py-2 text-sm bg-emerald-600 hover:bg-emerald-500 text-white font-medium rounded-lg transition disabled:opacity-50">
          {saving ? 'Guardando...' : initialData ? 'Actualizar' : 'Crear Propiedad'}
        </button>
      </div>
    </form>
  );
}

// ─── Checkpoint Form ─────────────────────────────────────────────────────────

function CheckpointForm({
  initialData,
  propertyId,
  properties,
  onSuccess,
}: {
  initialData?: any;
  propertyId?: string;
  properties: Property[];
  onSuccess: () => void;
}) {
  const [code, setCode] = useState(initialData?.code || '');
  const [name, setName] = useState(initialData?.name || '');
  const [description, setDescription] = useState(initialData?.description || '');
  const [latitude, setLatitude] = useState<number | null>(initialData?.latitude ?? null);
  const [longitude, setLongitude] = useState<number | null>(initialData?.longitude ?? null);
  const [selectedPropId, setSelectedPropId] = useState(initialData?.propertyId || propertyId || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) { setError('Código y nombre son obligatorios'); return; }
    setSaving(true);
    setError('');
    try {
      const data = {
        code: code.trim().toUpperCase(),
        name: name.trim(),
        description: description.trim() || undefined,
        latitude: latitude ?? undefined,
        longitude: longitude ?? undefined,
        propertyId: selectedPropId || undefined,
      };
      const r = initialData
        ? await updateCheckpointAction(initialData.id, data)
        : await createCheckpointAction(data);
      if (r.success) onSuccess();
      else setError(r.error || 'Error al guardar');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <p className="text-sm text-red-600 bg-red-50 p-2 rounded">{error}</p>}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Código QR *</label>
          <input type="text" value={code} onChange={(e) => setCode(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900" placeholder="Ej: CP-001" />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Nombre *</label>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900" placeholder="Ej: Entrada Principal" />
        </div>
      </div>
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Propiedad</label>
        <select value={selectedPropId} onChange={(e) => setSelectedPropId(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900">
          <option value="">Sin propiedad</option>
          {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Descripción</label>
        <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900" placeholder="Descripción opcional" />
      </div>
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Ubicación (clickea en el mapa)</label>
        <div className="rounded-xl overflow-hidden border border-slate-200 shadow-sm bg-slate-50">
          <LocationPicker latitude={latitude} longitude={longitude} onLocationChange={(lat, lng) => { setLatitude(lat); setLongitude(lng); }} height="200px" />
        </div>
        {latitude && longitude && <p className="text-xs text-slate-400 mt-1">Lat: {latitude.toFixed(4)}, Lng: {longitude.toFixed(4)}</p>}
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" onClick={onSuccess} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg transition">Cancelar</button>
        <button type="submit" disabled={saving} className="px-4 py-2 text-sm bg-blue-600 hover:bg-blue-500 text-white font-medium rounded-lg transition disabled:opacity-50">
          {saving ? 'Guardando...' : initialData ? 'Actualizar' : 'Crear Checkpoint'}
        </button>
      </div>
    </form>
  );
}

// ─── QR Code Generator (dynamic import) ─────────────────────────────────────

function QRCodeGeneratorInline({ value, label, size }: { value: string; label?: string; size?: number }) {
  const [QRCodeGenerator, setQRCodeGenerator] = useState<any>(null);
  useEffect(() => {
    import('@/components/QRCodeGenerator').then((m) => setQRCodeGenerator(() => m.default));
  }, []);
  if (!QRCodeGenerator) return <div className="text-slate-400 text-sm">Cargando QR...</div>;
  return <QRCodeGenerator value={value} label={label} size={size} />;
}

// ─── Shift Detail Modal (Bitácora) ─────────────────────────────────────

function ShiftDetailModal({ shift, onClose }: { shift: Shift; onClose: () => void }) {
  const duration = shift.endTime
    ? Math.round((new Date(shift.endTime).getTime() - new Date(shift.startTime).getTime()) / 60000)
    : null;

  return (
    <Modal open={true} onClose={onClose} title={`Bitácora: ${shift.user?.name}`}>
      <div className="space-y-5">
        {/* Resumen del turno */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-slate-50 rounded-lg p-3">
            <p className="text-xs text-slate-500 uppercase font-medium">Guardia</p>
            <p className="text-sm font-bold text-slate-800">{shift.user?.name}</p>
          </div>
          <div className="bg-slate-50 rounded-lg p-3">
            <p className="text-xs text-slate-500 uppercase font-medium">Inicio</p>
            <p className="text-sm font-bold text-slate-800">{new Date(shift.startTime).toLocaleString()}</p>
          </div>
          <div className="bg-slate-50 rounded-lg p-3">
            <p className="text-xs text-slate-500 uppercase font-medium">Fin</p>
            <p className="text-sm font-bold text-slate-800">
              {shift.endTime ? new Date(shift.endTime).toLocaleString() : <span className="text-green-600">En curso</span>}
            </p>
          </div>
          <div className="bg-slate-50 rounded-lg p-3">
            <p className="text-xs text-slate-500 uppercase font-medium">Duración</p>
            <p className="text-sm font-bold text-slate-800">
              {duration !== null ? `${duration} min` : <span className="text-green-600">Activo</span>}
            </p>
          </div>
        </div>

        {/* Estado */}
        <div className="flex items-center gap-2">
          <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${shift.status === 'ACTIVE' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600'}`}>
            {shift.status === 'ACTIVE' ? '🟢 Turno Activo' : '✅ Turno Completado'}
          </span>
          <span className="text-sm text-slate-500">{shift.patrolLogs?.length || 0} escaneos registrados</span>
        </div>

        {/* Timeline de escaneos */}
        <div>
          <h4 className="text-sm font-bold text-slate-700 mb-3">Secuencia de Escaneos</h4>
          {shift.patrolLogs && shift.patrolLogs.length > 0 ? (
            <div className="space-y-0">
              {shift.patrolLogs
                .sort((a, b) => new Date(a.scannedAt).getTime() - new Date(b.scannedAt).getTime())
                .map((log, idx) => (
                <div key={log.id} className="flex gap-3">
                  {/* Línea vertical */}
                  <div className="flex flex-col items-center">
                    <div className={`w-3 h-3 rounded-full flex-shrink-0 ${idx === 0 ? 'bg-emerald-500' : idx === shift.patrolLogs.length - 1 ? 'bg-blue-500' : 'bg-slate-300'}`} />
                    {idx < shift.patrolLogs.length - 1 && <div className="w-0.5 flex-1 bg-slate-200" />}
                  </div>
                  {/* Contenido */}
                  <div className="pb-4 flex-1">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">{log.checkpoint?.name}</p>
                        <p className="text-xs text-slate-400 font-mono">{log.checkpoint?.code}</p>
                      </div>
                      <span className="text-xs text-slate-500">{new Date(log.scannedAt).toLocaleTimeString()}</span>
                    </div>
                    <div className="flex items-center gap-3 mt-1">
                      <a
                        href={`https://www.openstreetmap.org/#map=18/${log.latitude}/${log.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-blue-600 hover:underline"
                      >
                        📍 {log.latitude.toFixed(4)}, {log.longitude.toFixed(4)}
                      </a>
                      {idx === 0 && <span className="text-[10px] bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded font-semibold">PRIMERO</span>}
                      {idx === shift.patrolLogs.length - 1 && shift.patrolLogs.length > 1 && (
                        <span className="text-[10px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-semibold">ÚLTIMO</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-slate-400 text-sm">
              <p>Sin escaneos registrados en este turno</p>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// ─── Main Admin Page ─────────────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════════════════════

export default function AdminPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const [currentUser, setCurrentUser] = useState<{ role: string; name: string } | null>(null);
  const [loading, setLoading] = useState(true);

  // Dashboard
  const [dashboard, setDashboard] = useState<any>(null);

  // Guards
  const [guards, setGuards] = useState<GuardSummary[]>([]);
  const [showGuardForm, setShowGuardForm] = useState(false);
  const [editingGuard, setEditingGuard] = useState<GuardSummary | null>(null);
  const [selectedGuard, setSelectedGuard] = useState<GuardDetail | null>(null);
  const [loadingGuard, setLoadingGuard] = useState(false);
  const [guardLocations, setGuardLocations] = useState<Record<string, { lat: number; lng: number; time: Date | string } | null>>({});

  // Incidents
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);

  // Assets
  const [assets, setAssets] = useState<Asset[]>([]);

  // Checkpoints
  const [checkpoints, setCheckpoints] = useState<Checkpoint[]>([]);
  const [selectedCheckpoint, setSelectedCheckpoint] = useState<Checkpoint | null>(null);

  // Shifts
  const [shifts, setShifts] = useState<Shift[]>([]);

  // Properties
  const [properties, setProperties] = useState<Property[]>([]);
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(null);
  const [showPropertyForm, setShowPropertyForm] = useState(false);
  const [editingProperty, setEditingProperty] = useState<Property | null>(null);
  const [showCheckpointForm, setShowCheckpointForm] = useState(false);
  const [editingCheckpoint, setEditingCheckpoint] = useState<any>(null);
  const [showQRModal, setShowQRModal] = useState<any>(null);
  const [selectedShift, setSelectedShift] = useState<Shift | null>(null);

  // Notifications
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const lastCheckTime = useRef<string>(new Date().toISOString());

  // Toast
  const [toast, setToast] = useState<{ message: string; visible: boolean; type: string }>({ message: '', visible: false, type: 'info' });

  // ─── Load current user ───────────────────────────────────────────────────

  useEffect(() => {
    getCurrentUserAction().then((r) => {
      if (r.success && r.user) setCurrentUser(r.user);
      else router.push('/login');
    });
  }, [router]);

  // ─── Load tab data ───────────────────────────────────────────────────────

  const loadTab = useCallback(async (tab: Tab) => {
    setLoading(true);
    try {
      switch (tab) {
        case 'dashboard': {
          const [dRes, gRes] = await Promise.all([getAdminDashboardData(), getGuardsWithStatus()]);
          setDashboard(dRes);
          setGuards(gRes.guards || []);
          break;
        }
        case 'guards': {
          const r = await getGuardsWithStatus();
          setGuards(r.guards || []);
          break;
        }
        case 'incidents': {
          const r = await getIncidentsAction();
          setIncidents(r.incidents || []);
          break;
        }
        case 'assets': {
          const r = await getAssetsAction();
          setAssets(r.assets || []);
          break;
        }
        case 'checkpoints': {
          const r = await getCheckpointsAction();
          setCheckpoints(r.checkpoints || []);
          break;
        }
        case 'shifts': {
          const r = await getShiftsAction();
          setShifts(r.shifts || []);
          break;
        }
        case 'properties': {
          const r = await getPropertiesAction();
          setProperties(r.properties || []);
          break;
        }
      }
    } catch (e) {
      console.error('Error loading tab:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  // ─── Silent refresh (no loading spinner) ────────────────────────────────

  const refreshTabData = useCallback(async () => {
    try {
      switch (activeTab) {
        case 'dashboard': {
          const [dRes, gRes] = await Promise.all([getAdminDashboardData(), getGuardsWithStatus()]);
          setDashboard(dRes);
          setGuards(gRes.guards || []);
          break;
        }
        case 'guards': {
          const r = await getGuardsWithStatus();
          setGuards(r.guards || []);
          break;
        }
        case 'incidents': {
          const r = await getIncidentsAction();
          setIncidents(r.incidents || []);
          break;
        }
        case 'assets': {
          const r = await getAssetsAction();
          setAssets(r.assets || []);
          break;
        }
        case 'checkpoints': {
          const r = await getCheckpointsAction();
          setCheckpoints(r.checkpoints || []);
          break;
        }
        case 'shifts': {
          const r = await getShiftsAction();
          setShifts(r.shifts || []);
          break;
        }
        case 'properties': {
          const r = await getPropertiesAction();
          setProperties(r.properties || []);
          // Also refresh selected property detail
          if (selectedProperty) {
            const pr = await getPropertyAction(selectedProperty.id);
            if (pr.success) setSelectedProperty(pr.property!);
          }
          break;
        }
      }
    } catch (e) {
      // Silently fail
    }
  }, [activeTab, selectedProperty]);

  useEffect(() => { loadTab(activeTab); }, [activeTab, loadTab]);

  // ─── Fetch guard GPS locations ───────────────────────────────────────────

  useEffect(() => {
    if ((activeTab === 'guards' || activeTab === 'dashboard') && guards.length > 0) {
      const fetchLocations = async () => {
        const locs: Record<string, { lat: number; lng: number; time: Date | string } | null> = {};
        await Promise.all(
          guards.map(async (g) => {
            try {
              const r = await getGuardLocationAction(g.id);
              locs[g.id] = r.success ? (r.location || null) : null;
            } catch {
              locs[g.id] = null;
            }
          })
        );
        setGuardLocations(locs);
      };
      fetchLocations();
    }
  }, [activeTab, guards]);

  // ─── Notification polling + Real-time SSE Stream ────────────────────

  useEffect(() => {
    // 1. Polling de respaldo
    const interval = setInterval(async () => {
      try {
        const result = await getRecentActivityAction(lastCheckTime.current);
        if (result.success && result.activity && result.activity.length > 0) {
          const newNotifs: Notification[] = result.activity.map((a: any) => ({
            type: a.type,
            time: a.time,
            text: a.text,
            id: a.id,
          }));
          setNotifications((prev) => [...newNotifs, ...prev].slice(0, 20));
          setUnreadCount((prev) => prev + newNotifs.length);
          setToast({ message: newNotifs[0].text, visible: true, type: newNotifs[0].type });
          await refreshTabData();
        }
        lastCheckTime.current = new Date().toISOString();
        await refreshTabData();
      } catch (e) {
        // Fallback silencioso
      }
    }, 10000);

    // 2. Conexión SSE en tiempo real para actualizaciones instantáneas sin espera
    let eventSource: EventSource | null = null;
    try {
      eventSource = new EventSource('/api/realtime/stream');
      
      const handleRealtimeEvent = () => {
        refreshTabData();
      };

      eventSource.addEventListener('SCAN_LOGGED', handleRealtimeEvent);
      eventSource.addEventListener('INCIDENT_REPORTED', handleRealtimeEvent);
      eventSource.addEventListener('SHIFT_CHANGED', handleRealtimeEvent);
    } catch (_err) {
      // Ignorar si EventSource no está disponible
    }

    return () => {
      clearInterval(interval);
      if (eventSource) {
        eventSource.close();
      }
    };
  }, []);

  // ─── Handlers ────────────────────────────────────────────────────────────

  const viewGuardProfile = async (guardId: string) => {
    setLoadingGuard(true);
    setSelectedGuard(null);
    const r = await getGuardDetailsAction(guardId);
    if (r.success && r.guard) setSelectedGuard(r.guard);
    setLoadingGuard(false);
  };

  const handleEndShift = async (userId: string) => {
    const r = await endShiftAction(userId);
    if (r.success) {
      loadTab(activeTab);
    } else {
      alert(r.error || 'Error al cerrar turno');
    }
  };

  const handleDeleteGuard = async (guardId: string, guardName: string) => {
    if (!confirm(`¿Eliminar al guardia "${guardName}"? Esta acción no se puede deshacer.`)) return;
    const r = await deleteGuardAction(guardId);
    if (r.success) {
      await loadTab('guards');
    } else {
      alert(r.error || 'Error al eliminar');
    }
  };

  const toggleNotifications = () => {
    setShowNotifications((prev) => !prev);
    if (!showNotifications) {
      setUnreadCount(0);
    }
  };

  const handleLogout = async () => {
    await logoutAction();
    router.push('/login');
  };

  const dismissToast = useCallback(() => {
    setToast((prev) => ({ ...prev, visible: false }));
  }, []);

  // ─── Render guards ──────────────────────────────────────────────────────

  if (!currentUser) {
    return <div className="min-h-screen bg-slate-50 flex items-center justify-center text-slate-600">Cargando sesión...</div>;
  }

  // ─── Dashboard metrics ──────────────────────────────────────────────────

  const metrics = dashboard
    ? [
        { label: 'Guardias en Turno', value: dashboard.activeGuardsCount, color: 'text-emerald-600', bg: 'bg-emerald-50' },
        { label: 'Turnos Completados', value: dashboard.completedShiftsCount, color: 'text-blue-600', bg: 'bg-blue-50' },
        { label: 'Incidencias', value: dashboard.openIncidentsCount, color: 'text-orange-600', bg: 'bg-orange-50' },
        { label: 'Escaneos Totales', value: dashboard.totalScansCount, color: 'text-purple-600', bg: 'bg-purple-50' },
      ]
    : [];

  // ─── Tabs config ────────────────────────────────────────────────────────

  const tabs: { key: Tab; label: string; icon: string }[] = [
    { key: 'dashboard', label: 'Dashboard', icon: '📊' },
    { key: 'guards', label: 'Guardias', icon: '🛡️' },
    { key: 'properties', label: 'Propiedades', icon: '🏢' },
    { key: 'incidents', label: 'Incidencias', icon: '⚠️' },
    { key: 'assets', label: 'Activos', icon: '📦' },
    { key: 'checkpoints', label: 'Checkpoints', icon: '📍' },
    { key: 'shifts', label: 'Turnos', icon: '🕐' },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      {/* ─── Header Responsivo ─── */}
      <header className="bg-white border-b border-slate-200 px-3 sm:px-6 py-3 flex items-center justify-between sticky top-0 z-40 shadow-sm">
        <div className="min-w-0 flex-1">
          <h1 className="text-base sm:text-xl font-bold text-slate-800 truncate">Panel de Administración</h1>
          <p className="text-[11px] sm:text-xs text-slate-500 truncate">Bienvenido, {currentUser.name}</p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <NotificationBell
            notifications={notifications}
            unreadCount={unreadCount}
            onToggle={toggleNotifications}
            show={showNotifications}
          />
          <button onClick={handleLogout} className="px-2.5 sm:px-4 py-1.5 sm:py-2 bg-red-50 hover:bg-red-100 text-red-600 text-xs sm:text-sm font-medium rounded-lg transition">
            Salir
          </button>
        </div>
      </header>

      {/* ─── Tabs Responsivas ─── */}
      <div className="bg-white border-b border-slate-200 px-2 sm:px-6 sticky top-[53px] z-30 shadow-xs">
        <div className="flex gap-1 overflow-x-auto no-scrollbar py-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => { setActiveTab(t.key); setShowNotifications(false); }}
              className={`px-3 py-2 text-xs sm:text-sm font-medium whitespace-nowrap border-b-2 rounded-t-lg transition flex items-center gap-1.5 ${
                activeTab === t.key
                  ? 'border-emerald-600 text-emerald-700 bg-emerald-50/50 font-bold'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <span>{t.icon}</span>
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ─── Content Responsivo ─── */}
      <main className="p-3 sm:p-6 max-w-7xl mx-auto space-y-4 sm:space-y-6">
        {loading && (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-500"></div>
            <span className="ml-3 text-slate-500">Cargando...</span>
          </div>
        )}

        {/* ═══════ TAB DASHBOARD ═══════ */}
        {!loading && activeTab === 'dashboard' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {metrics.map((m) => (
                <div key={m.label} className={`${m.bg} rounded-xl p-5 border border-slate-100`}>
                  <p className="text-xs font-medium text-slate-500 uppercase">{m.label}</p>
                  <p className={`text-3xl font-bold mt-1 ${m.color}`}>{m.value}</p>
                </div>
              ))}
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="text-sm font-bold text-slate-700 mb-3">Últimos Escaneos de Patrulla</h3>
              {dashboard?.recentPatrolLogs?.length > 0 ? (
                <div className="space-y-2">
                  {dashboard.recentPatrolLogs.map((log: any) => (
                    <div key={log.id} className="flex items-center justify-between text-sm py-2 border-b border-slate-100 last:border-0">
                      <div>
                        <span className="font-medium text-slate-800">{log.user?.name}</span>
                        <span className="text-slate-400 mx-2">→</span>
                        <span className="text-slate-600">{log.checkpoint?.name}</span>
                      </div>
                      <span className="text-xs text-slate-400">{new Date(log.scannedAt).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-400">Sin escaneos recientes</p>
              )}
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="text-sm font-bold text-slate-700 mb-3">Últimas Incidencias</h3>
              {dashboard?.recentIncidents?.length > 0 ? (
                <div className="space-y-2">
                  {dashboard.recentIncidents.map((inc: any) => (
                    <div key={inc.id} className="flex items-center justify-between text-sm py-2 border-b border-slate-100 last:border-0">
                      <div>
                        <span className="font-medium text-slate-800">{inc.title}</span>
                        <span className="text-slate-400 mx-2">·</span>
                        <span className="text-slate-600">{inc.user?.name}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <SeverityBadge severity={inc.severity} />
                        <span className="text-xs text-slate-400">{new Date(inc.createdAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-400">Sin incidencias</p>
              )}
            </div>
          </div>
        )}

        {/* ═══════ TAB GUARDS ═══════ */}
        {!loading && activeTab === 'guards' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-800">Gestión de Guardias</h2>
              <button
                onClick={() => { setEditingGuard(null); setShowGuardForm(true); }}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium rounded-lg transition"
              >
                + Nuevo Guardia
              </button>
            </div>

            <Table columns={['Nombre', 'Correo', 'Rol', 'Estado', 'GPS', 'Última Visto', 'Acciones']}>
              {guards.map((g) => (
                <tr key={g.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-sm font-medium text-slate-800">{g.name}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{g.email}</td>
                  <td className="px-4 py-3 text-sm">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                      g.role === 'ADMIN' ? 'bg-purple-100 text-purple-700' :
                      g.role === 'SUPERVISOR' ? 'bg-blue-100 text-blue-700' :
                      'bg-slate-100 text-slate-700'
                    }`}>
                      {g.role === 'ADMIN' ? 'Admin' : g.role === 'SUPERVISOR' ? 'Supervisor' : 'Guardia'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${g.isOnDuty ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                      {g.isOnDuty ? 'En Turno' : 'Fuera de Turno'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-600">
                    {guardLocations[g.id] ? (
                      <a
                        href={`https://www.openstreetmap.org/#map=18/${guardLocations[g.id]!.lat}/${guardLocations[g.id]!.lng}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-600 hover:underline text-xs"
                      >
                        {guardLocations[g.id]!.lat.toFixed(4)}, {guardLocations[g.id]!.lng.toFixed(4)}
                      </a>
                    ) : g.lastKnownLocation ? (
                      <a
                        href={`https://www.openstreetmap.org/#map=18/${g.lastKnownLocation.latitude}/${g.lastKnownLocation.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-600 hover:underline text-xs"
                      >
                        {g.lastKnownLocation.latitude.toFixed(4)}, {g.lastKnownLocation.longitude.toFixed(4)}
                      </a>
                    ) : (
                      <span className="italic text-slate-400 text-xs">Sin ubicación</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-500">
                    {g.lastKnownLocationTime ? new Date(g.lastKnownLocationTime).toLocaleString() : <span className="italic text-slate-400">Nunca</span>}
                  </td>
                  <td className="px-4 py-3 text-sm space-x-1">
                    <button onClick={() => viewGuardProfile(g.id)} className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-600 text-xs rounded-lg transition">Ver Perfil</button>
                    <button onClick={() => { setEditingGuard(g); setShowGuardForm(true); }} className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs rounded-lg transition">Editar</button>
                    <button onClick={() => handleDeleteGuard(g.id, g.name)} className="px-2 py-1 bg-red-50 hover:bg-red-100 text-red-600 text-xs rounded-lg transition">Eliminar</button>
                    {g.isOnDuty && (
                      <button onClick={() => handleEndShift(g.id)} className="px-2 py-1 bg-orange-50 hover:bg-orange-100 text-orange-600 text-xs rounded-lg transition">Cerrar Turno</button>
                    )}
                  </td>
                </tr>
              ))}
              {guards.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400 text-sm">No hay guardias registrados</td></tr>
              )}
            </Table>
          </div>
        )}

        {/* ═══════ TAB INCIDENTS ═══════ */}
        {!loading && activeTab === 'incidents' && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-800">Incidencias</h2>
            <Table columns={['Fecha', 'Título', 'Guardia', 'Severidad', 'Ubicación', 'Foto', 'Revisada']}>
              {incidents.map((inc) => (
                <tr
                  key={inc.id}
                  className="hover:bg-slate-50 cursor-pointer transition"
                  onClick={() => setSelectedIncidentId(inc.id)}
                >
                  <td className="px-4 py-3 text-sm text-slate-500">{new Date(inc.createdAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3 text-sm font-medium text-slate-800">{inc.title}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{inc.user?.name}</td>
                  <td className="px-4 py-3 text-sm"><SeverityBadge severity={inc.severity} /></td>
                  <td className="px-4 py-3 text-sm text-slate-500">
                    {inc.latitude && inc.longitude ? (
                      <a
                        href={`https://www.openstreetmap.org/#map=18/${inc.latitude}/${inc.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-600 hover:underline text-xs"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {inc.latitude.toFixed(4)}, {inc.longitude.toFixed(4)}
                      </a>
                    ) : <span className="text-slate-400 italic">—</span>}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {inc.imageUrl ? <span className="text-green-600 text-xs font-medium">📷 Sí</span> : <span className="text-slate-400 italic">No</span>}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {inc.reviewed ? (
                      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700">Revisada</span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-500">Pendiente</span>
                    )}
                  </td>
                </tr>
              ))}
              {incidents.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400 text-sm">Sin incidencias registradas</td></tr>
              )}
            </Table>
          </div>
        )}

        {/* ═══════ TAB ASSETS ═══════ */}
        {!loading && activeTab === 'assets' && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-800">Activos</h2>
            <Table columns={['Nombre', 'Serie', 'Categoría', 'Estado', 'Último Registro', 'Acción']}>
              {assets.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-sm font-medium text-slate-800">{a.name}</td>
                  <td className="px-4 py-3 text-sm text-slate-600 font-mono">{a.serialNumber}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{a.category}</td>
                  <td className="px-4 py-3 text-sm"><AssetStatusBadge status={a.status} /></td>
                  <td className="px-4 py-3 text-sm text-slate-500">
                    {a.assetLogs[0] ? (
                      <span>{a.assetLogs[0].user?.name} — {a.assetLogs[0].action === 'CHECK_OUT' ? 'Entrega' : 'Recepción'} <span className="text-xs text-slate-400">{new Date(a.assetLogs[0].createdAt).toLocaleDateString()}</span></span>
                    ) : <span className="italic text-slate-400">Sin registros</span>}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {a.assetLogs[0]?.action === 'CHECK_OUT' && <span className="text-orange-600 text-xs font-semibold">En posesión del guardia</span>}
                    {a.assetLogs[0]?.action === 'CHECK_IN' && <span className="text-green-600 text-xs font-semibold">En resguardo</span>}
                  </td>
                </tr>
              ))}
              {assets.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400 text-sm">Sin activos registrados</td></tr>
              )}
            </Table>
          </div>
        )}

        {/* ═══════ TAB CHECKPOINTS ═══════ */}
        {!loading && activeTab === 'checkpoints' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-800">Checkpoints y Puntos de Control</h2>
                <p className="text-xs text-slate-500">Toca cualquier checkpoint para ver su mapa e historial de escaneos</p>
              </div>
            </div>
            <Table columns={['Código', 'Nombre', 'Coordenadas GPS', 'Último Escaneo', 'Acción']}>
              {checkpoints.map((cp) => (
                <tr
                  key={cp.id}
                  className="hover:bg-slate-50 cursor-pointer transition"
                  onClick={() => setSelectedCheckpoint(cp)}
                >
                  <td className="px-3 sm:px-4 py-3 text-xs sm:text-sm font-mono font-bold text-slate-800">{cp.code}</td>
                  <td className="px-3 sm:px-4 py-3 text-xs sm:text-sm text-slate-600 font-medium">{cp.name}</td>
                  <td className="px-3 sm:px-4 py-3 text-xs text-sky-600 font-mono">
                    {cp.latitude && cp.longitude ? `${cp.latitude.toFixed(4)}, ${cp.longitude.toFixed(4)}` : <span className="text-slate-400 italic">Sin GPS</span>}
                  </td>
                  <td className="px-3 sm:px-4 py-3 text-xs text-slate-500">
                    {cp.patrolLogs[0]?.scannedAt ? new Date(cp.patrolLogs[0].scannedAt).toLocaleString() : <span className="italic text-slate-400">Nunca</span>}
                  </td>
                  <td className="px-3 sm:px-4 py-3 text-xs">
                    <button
                      onClick={(e) => { e.stopPropagation(); setSelectedCheckpoint(cp); }}
                      className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold rounded-lg border border-emerald-200 transition"
                    >
                      Ver Detalle / Mapa
                    </button>
                  </td>
                </tr>
              ))}
              {checkpoints.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400 text-sm">Sin checkpoints registrados</td></tr>
              )}
            </Table>
          </div>
        )}

        {/* ═══════ TAB SHIFTS ═══════ */}
        {!loading && activeTab === 'shifts' && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-800">Bitácora de Turnos</h2>
            <p className="text-sm text-slate-500">Selecciona un turno para ver el detalle de escaneos y ubicaciones del guardia.</p>
            <Table columns={['Guardia', 'Inicio', 'Fin', 'Estado', 'Escaneos', 'Acciones']}>
              {shifts.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => setSelectedShift(s)}>
                  <td className="px-4 py-3 text-sm font-medium text-slate-800">{s.user?.name}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{new Date(s.startTime).toLocaleString()}</td>
                  <td className="px-4 py-3 text-sm text-slate-500">
                    {s.endTime ? new Date(s.endTime).toLocaleString() : <span className="italic text-slate-400">En curso</span>}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${s.status === 'ACTIVE' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600'}`}>
                      {s.status === 'ACTIVE' ? 'Activo' : 'Completado'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-600">{s.patrolLogs?.length || 0}</td>
                  <td className="px-4 py-3 text-sm space-x-2" onClick={(e) => e.stopPropagation()}>
                    <button onClick={() => setSelectedShift(s)} className="px-3 py-1 bg-blue-500 hover:bg-blue-600 text-white text-xs rounded-lg transition">Ver Detalle</button>
                    {s.status === 'ACTIVE' && (
                      <button onClick={() => handleEndShift(s.user?.name || '')} className="px-3 py-1 bg-red-500 hover:bg-red-600 text-white text-xs rounded-lg transition">Cerrar Turno</button>
                    )}
                  </td>
                </tr>
              ))}
              {shifts.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400 text-sm">Sin turnos registrados</td></tr>
              )}
            </Table>
          </div>
        )}

        {/* ═══════ TAB PROPERTIES ═══════ */}
        {!loading && activeTab === 'properties' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-800">Propiedades y Checkpoints</h2>
              <button
                onClick={() => { setEditingProperty(null); setShowPropertyForm(true); }}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium rounded-lg transition"
              >
                + Nueva Propiedad
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {properties.map((prop) => (
                <div
                  key={prop.id}
                  className={`bg-white rounded-xl border p-5 transition cursor-pointer hover:shadow-md ${
                    selectedProperty?.id === prop.id ? 'border-emerald-500 ring-2 ring-emerald-200' : 'border-slate-200'
                  }`}
                  onClick={() => setSelectedProperty(selectedProperty?.id === prop.id ? null : prop)}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h3 className="font-bold text-slate-800">{prop.name}</h3>
                      {prop.address && <p className="text-xs text-slate-500 mt-0.5">{prop.address}</p>}
                    </div>
                    <div className="flex gap-1">
                      <button
                        onClick={(e) => { e.stopPropagation(); setEditingProperty(prop); setShowPropertyForm(true); }}
                        className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-600 px-2 py-1 rounded transition"
                      >
                        Editar
                      </button>
                      <button
                        onClick={async (e) => {
                          e.stopPropagation();
                          if (confirm('¿Eliminar esta propiedad? Los checkpoints se desvincularán.')) {
                            await deletePropertyAction(prop.id);
                            loadTab('properties');
                            if (selectedProperty?.id === prop.id) setSelectedProperty(null);
                          }
                        }}
                        className="text-xs bg-red-50 hover:bg-red-100 text-red-600 px-2 py-1 rounded transition"
                      >
                        Eliminar
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-slate-500">
                    <span>📍 {prop.latitude?.toFixed(4) ?? 'Sin ubicación'}</span>
                    <span>🔐 {prop.checkpoints.length} checkpoint{prop.checkpoints.length !== 1 ? 's' : ''}</span>
                  </div>
                </div>
              ))}
              {properties.length === 0 && (
                <div className="col-span-full text-center py-12 text-slate-400">
                  <p className="text-lg mb-2">Sin propiedades registradas</p>
                  <p className="text-sm">Crea una propiedad para comenzar a gestionar checkpoints y QR</p>
                </div>
              )}
            </div>

            {selectedProperty && (
              <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-slate-800">{selectedProperty.name} — Checkpoints</h3>
                  <button
                    onClick={() => { setEditingCheckpoint(null); setShowCheckpointForm(true); }}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium rounded-lg transition"
                  >
                    + Nuevo Checkpoint
                  </button>
                </div>

                <div className="rounded-xl overflow-hidden border border-slate-200 shadow-sm bg-slate-50">
                  <div className="h-[350px] relative">
                    {typeof window !== 'undefined' ? (
                      <LocationPickerMapInline
                        latitude={selectedProperty.latitude}
                        longitude={selectedProperty.longitude}
                        checkpoints={selectedProperty.checkpoints}
                        onCheckpointClick={(cp) => setShowQRModal(cp)}
                        readonly
                      />
                    ) : (
                      <div className="flex items-center justify-center h-full text-slate-400 text-sm">Cargando mapa...</div>
                    )}
                  </div>
                </div>

                <Table columns={['Código', 'Nombre', 'Lat', 'Lng', 'QR', 'Acciones']}>
                  {selectedProperty.checkpoints.map((cp) => (
                    <tr key={cp.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-sm font-mono font-bold text-slate-800">{cp.code}</td>
                      <td className="px-4 py-3 text-sm text-slate-600">{cp.name}</td>
                      <td className="px-4 py-3 text-sm text-slate-500">{cp.latitude?.toFixed(4) ?? '—'}</td>
                      <td className="px-4 py-3 text-sm text-slate-500">{cp.longitude?.toFixed(4) ?? '—'}</td>
                      <td className="px-4 py-3 text-sm">
                        <button
                          onClick={() => setShowQRModal(cp)}
                          className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs rounded transition"
                        >
                          Ver QR
                        </button>
                      </td>
                      <td className="px-4 py-3 text-sm space-x-1">
                        <button
                          onClick={() => { setEditingCheckpoint(cp); setShowCheckpointForm(true); }}
                          className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-600 text-xs rounded transition"
                        >
                          Editar
                        </button>
                        <button
                          onClick={async () => {
                            if (confirm('¿Eliminar checkpoint?')) {
                              await deleteCheckpointAction(cp.id);
                              const r = await getPropertyAction(selectedProperty.id);
                              if (r.success) setSelectedProperty(r.property!);
                              loadTab('properties');
                            }
                          }}
                          className="px-2 py-1 bg-red-50 hover:bg-red-100 text-red-600 text-xs rounded transition"
                        >
                          Eliminar
                        </button>
                      </td>
                    </tr>
                  ))}
                  {selectedProperty.checkpoints.length === 0 && (
                    <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-400 text-sm">Sin checkpoints — crea uno para generar su QR</td></tr>
                  )}
                </Table>
              </div>
            )}
          </div>
        )}
      </main>

      {/* ═══════ MODALS ═══════ */}

      {/* Guard Form Modal */}
      <Modal
        open={showGuardForm}
        onClose={() => { setShowGuardForm(false); setEditingGuard(null); }}
        title={editingGuard ? 'Editar Guardia' : 'Nuevo Guardia'}
      >
        <GuardForm
          initialData={editingGuard}
          onSuccess={async () => {
            setShowGuardForm(false);
            setEditingGuard(null);
            await loadTab('guards');
          }}
        />
      </Modal>

      {/* Guard Profile Modal */}
      <GuardProfileModal
        guard={selectedGuard}
        loading={loadingGuard}
        onClose={() => { setSelectedGuard(null); setLoadingGuard(false); }}
      />

      {/* Incident Detail Modal */}
      <IncidentDetailModal
        incidentId={selectedIncidentId || ''}
        onClose={() => setSelectedIncidentId(null)}
        onSaved={() => loadTab('incidents')}
      />

      {/* Property Form Modal */}
      <Modal
        open={showPropertyForm}
        onClose={() => { setShowPropertyForm(false); setEditingProperty(null); }}
        title={editingProperty ? 'Editar Propiedad' : 'Nueva Propiedad'}
      >
        <PropertyForm
          initialData={editingProperty}
          onSuccess={async () => {
            setShowPropertyForm(false);
            setEditingProperty(null);
            await loadTab('properties');
            if (selectedProperty) {
              const r = await getPropertyAction(selectedProperty.id);
              if (r.success) setSelectedProperty(r.property!);
            }
          }}
        />
      </Modal>

      {/* Checkpoint Form Modal */}
      <Modal
        open={showCheckpointForm}
        onClose={() => { setShowCheckpointForm(false); setEditingCheckpoint(null); }}
        title={editingCheckpoint ? 'Editar Checkpoint' : 'Nuevo Checkpoint'}
      >
        <CheckpointForm
          initialData={editingCheckpoint}
          propertyId={selectedProperty?.id}
          properties={properties}
          onSuccess={async () => {
            setShowCheckpointForm(false);
            setEditingCheckpoint(null);
            if (selectedProperty) {
              const r = await getPropertyAction(selectedProperty.id);
              if (r.success) setSelectedProperty(r.property!);
            }
            await loadTab('properties');
          }}
        />
      </Modal>

      {/* QR Code Modal */}
      <Modal
        open={!!showQRModal}
        onClose={() => setShowQRModal(null)}
        title={`QR: ${showQRModal?.name || ''}`}
      >
        {showQRModal && (
          <div className="flex flex-col items-center gap-4 py-4">
            <QRCodeGeneratorInline value={showQRModal.code} label={showQRModal.name} size={250} />
            <div className="text-center">
              <p className="text-sm text-slate-600">Código: <span className="font-mono font-bold">{showQRModal.code}</span></p>
              {showQRModal.latitude && showQRModal.longitude && (
                <p className="text-xs text-slate-400 mt-1">
                  📍 {showQRModal.latitude.toFixed(4)}, {showQRModal.longitude.toFixed(4)}
                </p>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* ═══════ MODAL DETALLE DE CHECKPOINT CON MAPA E HISTORIAL ═══════ */}
      {selectedCheckpoint && (
        <Modal
          open={!!selectedCheckpoint}
          onClose={() => setSelectedCheckpoint(null)}
          title={`Checkpoint: ${selectedCheckpoint.name} (${selectedCheckpoint.code})`}
        >
          <div className="space-y-5">
            {/* Mapa de ubicación del Checkpoint */}
            <div className="rounded-xl overflow-hidden border border-slate-200 shadow-sm bg-slate-50">
              <div className="h-[250px] relative">
                <LocationPickerMapInline
                  latitude={selectedCheckpoint.latitude}
                  longitude={selectedCheckpoint.longitude}
                  checkpoints={[selectedCheckpoint]}
                  readonly
                />
              </div>
            </div>

            {/* Datos generales */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                <span className="text-slate-400 font-medium block uppercase">Código QR</span>
                <span className="font-mono font-bold text-slate-800 text-sm">{selectedCheckpoint.code}</span>
              </div>
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                <span className="text-slate-400 font-medium block uppercase">Coordenadas GPS</span>
                <span className="font-mono font-bold text-slate-800 text-sm">
                  {selectedCheckpoint.latitude && selectedCheckpoint.longitude
                    ? `${selectedCheckpoint.latitude.toFixed(4)}, ${selectedCheckpoint.longitude.toFixed(4)}`
                    : 'Sin GPS asignado'}
                </span>
              </div>
            </div>

            {/* Historial de Bitácora / Escaneos de Guardias */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-xs sm:text-sm font-bold text-slate-800 flex items-center gap-1.5">
                  <span>🛡️ Historial de Escaneos de Guardias</span>
                </h4>
                <button
                  onClick={() => setShowQRModal(selectedCheckpoint)}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs rounded-lg font-medium transition"
                >
                  Ver Código QR
                </button>
              </div>

              <div className="max-h-60 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                {selectedCheckpoint.patrolLogs && selectedCheckpoint.patrolLogs.length > 0 ? (
                  selectedCheckpoint.patrolLogs.map((log: any, idx: number) => (
                    <div key={log.id || `log-${idx}`} className="p-3 bg-white flex items-center justify-between text-xs">
                      <div>
                        <p className="font-bold text-slate-800">{log.user?.name || 'Guardia'}</p>
                        <p className="text-[11px] text-slate-500 font-mono">
                          GPS: {log.latitude?.toFixed(4)}, {log.longitude?.toFixed(4)}
                        </p>
                      </div>
                      <span className="text-slate-400 font-medium">
                        {new Date(log.scannedAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="p-6 text-center text-slate-400 text-xs">
                    No hay escaneos registrados aún para este checkpoint.
                  </div>
                )}
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* ═══════ MODAL BITÁCORA DE TURNO ═══════ */}
      {selectedShift && (
        <ShiftDetailModal shift={selectedShift} onClose={() => setSelectedShift(null)} />
      )}

      {/* Toast */}
      <Toast message={toast.message} visible={toast.visible} type={toast.type} onClose={dismissToast} />
    </div>
  );
}
