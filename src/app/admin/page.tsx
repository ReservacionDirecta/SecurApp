'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import {
  getGuardsWithStatus,
  getAdminDashboardData,
  getGuardDetailsAction,
  getIncidentsAction,
  getAssetsAction,
  getCheckpointsAction,
  getShiftsAction,
  getPropertiesAction,
  getPropertyAction,
  createPropertyAction,
  updatePropertyAction,
  deletePropertyAction,
  createCheckpointAction,
  updateCheckpointAction,
  deleteCheckpointAction,
  linkCheckpointToPropertyAction,
  endShiftAction,
  getCurrentUserAction,
  logoutAction,
} from '@/app/actions';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';

const LocationPicker = dynamic(() => import('@/components/LocationPicker'), { ssr: false });

// --- Interfaces ---
interface GuardSummary {
  id: string;
  name: string;
  email: string;
  isOnDuty: boolean;
  lastKnownLocation: { latitude: number; longitude: number } | null;
  lastKnownLocationTime: Date | string | null;
}

interface GuardDetail {
  id: string;
  name: string;
  email: string;
  role: string;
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
  patrolLogs: Array<{ checkpoint: { name: string } }>;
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

// --- Tabla base ---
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

// --- Modal ---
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

// --- Badge de severidad ---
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

// --- Badge de estado de activo ---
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

// --- Página principal ---
export default function AdminPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const [currentUser, setCurrentUser] = useState<{ role: string; name: string } | null>(null);
  const [loading, setLoading] = useState(true);

  // Dashboard
  const [dashboard, setDashboard] = useState<any>(null);

  // Guards
  const [guards, setGuards] = useState<GuardSummary[]>([]);

  // Incidents
  const [incidents, setIncidents] = useState<Incident[]>([]);

  // Assets
  const [assets, setAssets] = useState<Asset[]>([]);

  // Checkpoints
  const [checkpoints, setCheckpoints] = useState<Checkpoint[]>([]);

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

  // Modal guard detail
  const [selectedGuard, setSelectedGuard] = useState<GuardDetail | null>(null);
  const [loadingGuard, setLoadingGuard] = useState(false);

  // --- Cargar usuario actual ---
  useEffect(() => {
    getCurrentUserAction().then((r) => {
      if (r.success && r.user) setCurrentUser(r.user);
      else router.push('/login');
    });
  }, [router]);

  // --- Cargar datos del tab activo ---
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

  useEffect(() => { loadTab(activeTab); }, [activeTab, loadTab]);

  // --- Ver perfil de guardia ---
  const viewGuardProfile = async (guardId: string) => {
    setLoadingGuard(true);
    const r = await getGuardDetailsAction(guardId);
    if (r.success && r.guard) setSelectedGuard(r.guard);
    setLoadingGuard(false);
  };

  // --- Cerrar turno ---
  const handleEndShift = async (userId: string) => {
    const r = await endShiftAction(userId);
    if (r.success) {
      loadTab(activeTab);
    } else {
      alert(r.error || 'Error al cerrar turno');
    }
  };

  // --- Logout ---
  const handleLogout = async () => {
    await logoutAction();
    router.push('/login');
  };

  if (!currentUser) {
    return <div className="min-h-screen bg-slate-50 flex items-center justify-center text-slate-600">Cargando sesión...</div>;
  }

  // --- Métricas del dashboard ---
  const metrics = dashboard
    ? [
        { label: 'Guardias en Turno', value: dashboard.activeGuardsCount, color: 'text-emerald-600', bg: 'bg-emerald-50' },
        { label: 'Turnos Completados', value: dashboard.completedShiftsCount, color: 'text-blue-600', bg: 'bg-blue-50' },
        { label: 'Incidencias', value: dashboard.openIncidentsCount, color: 'text-orange-600', bg: 'bg-orange-50' },
        { label: 'Escaneos Totales', value: dashboard.totalScansCount, color: 'text-purple-600', bg: 'bg-purple-50' },
      ]
    : [];

  // --- Tabs config ---
  const tabs: { key: Tab; label: string; icon: string }[] = [
    { key: 'dashboard', label: 'Resumen', icon: '📊' },
    { key: 'guards', label: 'Guardias', icon: '🛡️' },
    { key: 'properties', label: 'Propiedades', icon: '🏢' },
    { key: 'incidents', label: 'Incidencias', icon: '⚠️' },
    { key: 'assets', label: 'Activos', icon: '📦' },
    { key: 'checkpoints', label: 'Checkpoints', icon: '📍' },
    { key: 'shifts', label: 'Turnos', icon: '🕐' },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between sticky top-0 z-40 shadow-sm">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Panel de Administración</h1>
          <p className="text-xs text-slate-500">Bienvenido, {currentUser.name}</p>
        </div>
        <button onClick={handleLogout} className="px-4 py-2 bg-red-50 hover:bg-red-100 text-red-600 text-sm font-medium rounded-lg transition">Cerrar Sesión</button>
      </header>

      {/* Tabs */}
      <div className="bg-white border-b border-slate-200 px-6">
        <div className="flex gap-1 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition ${
                activeTab === t.key
                  ? 'border-emerald-500 text-emerald-600'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              <span className="mr-1.5">{t.icon}</span>{t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <main className="p-6 max-w-7xl mx-auto">
        {loading && (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-500"></div>
            <span className="ml-3 text-slate-500">Cargando...</span>
          </div>
        )}

        {/* === TAB DASHBOARD === */}
        {!loading && activeTab === 'dashboard' && (
          <div className="space-y-6">
            {/* Métricas */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {metrics.map((m) => (
                <div key={m.label} className={`${m.bg} rounded-xl p-5 border border-slate-100`}>
                  <p className="text-xs font-medium text-slate-500 uppercase">{m.label}</p>
                  <p className={`text-3xl font-bold mt-1 ${m.color}`}>{m.value}</p>
                </div>
              ))}
            </div>

            {/* Últimos escaneos */}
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

            {/* Últimas incidencias */}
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

        {/* === TAB GUARDS === */}
        {!loading && activeTab === 'guards' && (
          <div className="space-y-4">
            <Table columns={['Nombre', 'Correo', 'Estado', 'Última Ubicación', 'Última Visto', 'Acciones']}>
              {guards.map((g) => (
                <tr key={g.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-sm font-medium text-slate-800">{g.name}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{g.email}</td>
                  <td className="px-4 py-3 text-sm">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${g.isOnDuty ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                      {g.isOnDuty ? 'En Turno' : 'Fuera de Turno'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-600">
                    {g.lastKnownLocation ? (
                      <a href={`https://www.openstreetmap.org/#map=18/${g.lastKnownLocation.latitude}/${g.lastKnownLocation.longitude}`} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">
                        {g.lastKnownLocation.latitude.toFixed(4)}, {g.lastKnownLocation.longitude.toFixed(4)}
                      </a>
                    ) : (
                      <span className="italic text-slate-400">Sin ubicación</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-500">
                    {g.lastKnownLocationTime ? new Date(g.lastKnownLocationTime).toLocaleString() : <span className="italic text-slate-400">Nunca</span>}
                  </td>
                  <td className="px-4 py-3 text-sm space-x-2">
                    <button onClick={() => viewGuardProfile(g.id)} className="px-3 py-1 bg-blue-500 hover:bg-blue-600 text-white text-xs rounded-lg transition">Ver Perfil</button>
                    {g.isOnDuty && (
                      <button onClick={() => handleEndShift(g.id)} className="px-3 py-1 bg-red-500 hover:bg-red-600 text-white text-xs rounded-lg transition">Cerrar Turno</button>
                    )}
                  </td>
                </tr>
              ))}
              {guards.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400 text-sm">No hay guardias registrados</td></tr>
              )}
            </Table>
          </div>
        )}

        {/* === TAB INCIDENTS === */}
        {!loading && activeTab === 'incidents' && (
          <Table columns={['Fecha', 'Título', 'Guardia', 'Severidad', 'Ubicación', 'Foto']}>
            {incidents.map((inc) => (
              <tr key={inc.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 text-sm text-slate-500">{new Date(inc.createdAt).toLocaleDateString()}</td>
                <td className="px-4 py-3 text-sm font-medium text-slate-800">{inc.title}</td>
                <td className="px-4 py-3 text-sm text-slate-600">{inc.user?.name}</td>
                <td className="px-4 py-3 text-sm"><SeverityBadge severity={inc.severity} /></td>
                <td className="px-4 py-3 text-sm text-slate-500">
                  {inc.latitude && inc.longitude ? (
                    <a href={`https://www.openstreetmap.org/#map=18/${inc.latitude}/${inc.longitude}`} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline text-xs">
                      {inc.latitude.toFixed(4)}, {inc.longitude.toFixed(4)}
                    </a>
                  ) : <span className="text-slate-400 italic">—</span>}
                </td>
                <td className="px-4 py-3 text-sm">
                  {inc.imageUrl ? <span className="text-green-600 text-xs font-medium">Sí</span> : <span className="text-slate-400 italic">No</span>}
                </td>
              </tr>
            ))}
            {incidents.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400 text-sm">Sin incidencias registradas</td></tr>
            )}
          </Table>
        )}

        {/* === TAB ASSETS === */}
        {!loading && activeTab === 'assets' && (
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
                  {a.assetLogs[0]?.action === 'CHECK_OUT' && <span className="text-orange-600 text-xs font-semibold">Entregado</span>}
                  {a.assetLogs[0]?.action === 'CHECK_IN' && <span className="text-green-600 text-xs font-semibold">Devuelto</span>}
                </td>
              </tr>
            ))}
            {assets.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400 text-sm">Sin activos registrados</td></tr>
            )}
          </Table>
        )}

        {/* === TAB CHECKPOINTS === */}
        {!loading && activeTab === 'checkpoints' && (
          <Table columns={['Código', 'Nombre', 'Latitud', 'Longitud', 'Último Escaneo', 'Creación']}>
            {checkpoints.map((cp) => (
              <tr key={cp.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 text-sm font-mono font-bold text-slate-800">{cp.code}</td>
                <td className="px-4 py-3 text-sm text-slate-600">{cp.name}</td>
                <td className="px-4 py-3 text-sm text-slate-500">{cp.latitude?.toFixed(4) ?? '—'}</td>
                <td className="px-4 py-3 text-sm text-slate-500">{cp.longitude?.toFixed(4) ?? '—'}</td>
                <td className="px-4 py-3 text-sm text-slate-500">
                  {cp.patrolLogs[0]?.scannedAt ? new Date(cp.patrolLogs[0].scannedAt).toLocaleString() : <span className="italic text-slate-400">Nunca</span>}
                </td>
                <td className="px-4 py-3 text-sm text-slate-400">{new Date(cp.createdAt).toLocaleDateString()}</td>
              </tr>
            ))}
            {checkpoints.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400 text-sm">Sin checkpoints registrados</td></tr>
            )}
          </Table>
        )}

        {/* === TAB SHIFTS === */}
        {!loading && activeTab === 'shifts' && (
          <Table columns={['Guardia', 'Inicio', 'Fin', 'Estado', 'Escaneos', 'Acciones']}>
            {shifts.map((s) => (
              <tr key={s.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 text-sm font-medium text-slate-800">{s.user?.name}</td>
                <td className="px-4 py-3 text-sm text-slate-600">{new Date(s.startTime).toLocaleString()}</td>
                <td className="px-4 py-3 text-sm text-slate-500">
                  {s.endTime ? new Date(s.endTime).toLocaleString() : <span className="italic text-slate-400">—</span>}
                </td>
                <td className="px-4 py-3 text-sm">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${s.status === 'ACTIVE' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600'}`}>
                    {s.status === 'ACTIVE' ? 'Activo' : 'Completado'}
                  </span>
                </td>
                <td className="px-4 py-3 text-sm text-slate-600">{s.patrolLogs?.length || 0}</td>
                <td className="px-4 py-3 text-sm">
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
        )}

        {/* === TAB PROPERTIES === */}
        {!loading && activeTab === 'properties' && (
          <div className="space-y-6">
            {/* Header con botón crear */}
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-800">Propiedades y Checkpoints</h2>
              <button
                onClick={() => { setEditingProperty(null); setShowPropertyForm(true); }}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium rounded-lg transition"
              >
                + Nueva Propiedad
              </button>
            </div>

            {/* Lista de propiedades */}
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

            {/* Detalle de propiedad seleccionada */}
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

                {/* Mapa de la propiedad con checkpoints */}
                <div className="rounded-lg overflow-hidden border border-slate-200">
                  <div className="h-[400px] bg-slate-100 flex items-center justify-center text-slate-400 text-sm relative">
                    {/* Dynamic import del mapa */}
                    {typeof window !== 'undefined' && (
                      <div className="w-full h-full relative">
                        <LocationPickerMapInline
                          key={selectedProperty.id}
                          latitude={selectedProperty.latitude}
                          longitude={selectedProperty.longitude}
                          checkpoints={selectedProperty.checkpoints}
                          onCheckpointClick={(cp) => setShowQRModal(cp)}
                          readonly
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Tabla de checkpoints */}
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
                              // Refresh property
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

      {/* === MODAL DETALLE GUARDIA === */}
      <Modal open={!!selectedGuard} onClose={() => setSelectedGuard(null)} title={`Perfil: ${selectedGuard?.name || ''}`}>
        {loadingGuard && <p className="text-center py-8 text-slate-400">Cargando detalles...</p>}
        {selectedGuard && !loadingGuard && (
          <div className="space-y-6">
            {/* Info general */}
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-slate-50 rounded-lg p-4">
                <p className="text-xs text-slate-500 uppercase font-medium">Nombre</p>
                <p className="text-sm font-bold text-slate-800">{selectedGuard.name}</p>
              </div>
              <div className="bg-slate-50 rounded-lg p-4">
                <p className="text-xs text-slate-500 uppercase font-medium">Correo</p>
                <p className="text-sm font-bold text-slate-800">{selectedGuard.email}</p>
              </div>
              <div className="bg-slate-50 rounded-lg p-4">
                <p className="text-xs text-slate-500 uppercase font-medium">Rol</p>
                <p className="text-sm font-bold text-slate-800">{selectedGuard.role}</p>
              </div>
              <div className="bg-slate-50 rounded-lg p-4">
                <p className="text-xs text-slate-500 uppercase font-medium">Registro</p>
                <p className="text-sm font-bold text-slate-800">{new Date(selectedGuard.createdAt).toLocaleDateString()}</p>
              </div>
            </div>

            {/* Turnos recientes */}
            <div>
              <h4 className="text-sm font-bold text-slate-700 mb-2">Turnos Recientes</h4>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {selectedGuard.shifts.map((s) => (
                  <div key={s.id} className="flex items-center justify-between text-sm py-2 px-3 bg-slate-50 rounded-lg">
                    <span className="text-slate-700">{new Date(s.startTime).toLocaleString()} — {s.endTime ? new Date(s.endTime).toLocaleString() : 'En curso'}</span>
                    <span className={`text-xs font-semibold ${s.status === 'ACTIVE' ? 'text-green-600' : 'text-slate-400'}`}>{s.status === 'ACTIVE' ? 'ACTIVO' : 'COMPLETADO'}</span>
                  </div>
                ))}
                {selectedGuard.shifts.length === 0 && <p className="text-sm text-slate-400 italic">Sin turnos</p>}
              </div>
            </div>

            {/* Últimos escaneos */}
            <div>
              <h4 className="text-sm font-bold text-slate-700 mb-2">Últimos Escaneos</h4>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {selectedGuard.patrolLogs.map((pl) => (
                  <div key={pl.id} className="flex items-center justify-between text-sm py-2 px-3 bg-slate-50 rounded-lg">
                    <span className="text-slate-700">{pl.checkpoint?.name} <span className="text-slate-400">({pl.checkpoint?.code})</span></span>
                    <span className="text-xs text-slate-400">{new Date(pl.scannedAt).toLocaleString()}</span>
                  </div>
                ))}
                {selectedGuard.patrolLogs.length === 0 && <p className="text-sm text-slate-400 italic">Sin escaneos</p>}
              </div>
            </div>

            {/* Incidencias */}
            <div>
              <h4 className="text-sm font-bold text-slate-700 mb-2">Incidencias Reportadas</h4>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {selectedGuard.incidents.map((inc) => (
                  <div key={inc.id} className="flex items-center justify-between text-sm py-2 px-3 bg-slate-50 rounded-lg">
                    <span className="text-slate-700">{inc.title}</span>
                    <div className="flex items-center gap-2">
                      <SeverityBadge severity={inc.severity} />
                      <span className="text-xs text-slate-400">{new Date(inc.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                ))}
                {selectedGuard.incidents.length === 0 && <p className="text-sm text-slate-400 italic">Sin incidencias</p>}
              </div>
            </div>

            {/* Activos */}
            <div>
              <h4 className="text-sm font-bold text-slate-700 mb-2">Movimiento de Activos</h4>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {selectedGuard.assetLogs.map((al) => (
                  <div key={al.id} className="flex items-center justify-between text-sm py-2 px-3 bg-slate-50 rounded-lg">
                    <span className="text-slate-700">{al.asset?.name} <span className="text-slate-400">({al.asset?.serialNumber})</span></span>
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-semibold ${al.action === 'CHECK_OUT' ? 'text-orange-600' : 'text-green-600'}`}>{al.action === 'CHECK_OUT' ? 'Entrega' : 'Recepción'}</span>
                      <span className="text-xs text-slate-400">{new Date(al.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                ))}
                {selectedGuard.assetLogs.length === 0 && <p className="text-sm text-slate-400 italic">Sin movimientos</p>}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* === MODAL FORMULARIO PROPIEDAD === */}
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
            // Si había una propiedad seleccionada, recargarla
            if (selectedProperty) {
              const r = await getPropertyAction(selectedProperty.id);
              if (r.success) setSelectedProperty(r.property!);
            }
          }}
        />
      </Modal>

      {/* === MODAL FORMULARIO CHECKPOINT === */}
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

      {/* === MODAL QR CODE === */}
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
    </div>
  );
}

// --- Sub-componentes ---

// Mapa inline que muestra la propiedad y sus checkpoints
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
  const initRef = useRef(false);

  useEffect(() => {
    if (!mapRef.current || initRef.current) return;
    initRef.current = true;

    Promise.all([
      import('leaflet'),
      import('leaflet/dist/leaflet.css'),
    ]).then(([leafletMod]) => {
      const L = leafletMod.default || leafletMod;

      // Fix default marker icon paths (broken in webpack/turbopack)
      delete (L.Icon.Default.prototype as any)._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
        iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      });

      const lat = latitude ?? -12.0464;
      const lng = longitude ?? -77.0428;

      const map = L.map(mapRef.current!).setView([lat, lng], 16);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
      }).addTo(map);

      if (latitude && longitude) {
        L.marker([latitude, longitude], {
          icon: L.divIcon({
            className: '',
            html: '<div style="background:#059669;color:white;border-radius:50%;width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-size:14px;border:2px solid white;box-shadow:0 2px 4px rgba(0,0,0,0.3)">🏢</div>',
            iconSize: [28, 28],
            iconAnchor: [14, 14],
          }),
        }).addTo(map).bindPopup(`<b>Propiedad</b><br/>${latitude.toFixed(4)}, ${longitude.toFixed(4)}`);
      }

      checkpoints.forEach((cp) => {
        if (cp.latitude && cp.longitude) {
          const marker = L.marker([cp.latitude, cp.longitude], {
            icon: L.divIcon({
              className: '',
              html: '<div style="background:#2563eb;color:white;border-radius:50%;width:24px;height:24px;display:flex;align-items:center;justify-content:center;font-size:12px;border:2px solid white;box-shadow:0 2px 4px rgba(0,0,0,0.3)">📍</div>',
              iconSize: [24, 24],
              iconAnchor: [12, 12],
            }),
          }).addTo(map).bindPopup(`<b>${cp.name}</b><br/>${cp.code}`);
          marker.on('click', () => onCheckpointClick?.(cp));
        }
      });

      mapInstance.current = map;
    }).catch(console.error);

    return () => {
      if (mapInstance.current) {
        mapInstance.current.remove();
        mapInstance.current = null;
        initRef.current = false;
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={mapRef} style={{ width: '100%', height: '100%' }} />;
}

// Formulario de propiedad con mapa para seleccionar ubicación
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
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500" placeholder="Ej: Propiedad Principal" />
      </div>
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Dirección</label>
        <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500" placeholder="Ej: Av. Principal 123" />
      </div>
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Descripción</label>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500" rows={2} placeholder="Descripción opcional..." />
      </div>
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Ubicación (clickea en el mapa)</label>
        <div className="rounded-lg overflow-hidden border border-slate-200">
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

// Formulario de checkpoint con mapa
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
          <input type="text" value={code} onChange={(e) => setCode(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none text-slate-900 focus:ring-2 focus:ring-emerald-500" placeholder="Ej: CP-001" />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Nombre *</label>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500" placeholder="Ej: Entrada Principal" />
        </div>
      </div>
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Propiedad</label>
        <select value={selectedPropId} onChange={(e) => setSelectedPropId(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500">
          <option value="">Sin propiedad</option>
          {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Descripción</label>
        <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500" placeholder="Descripción opcional" />
      </div>
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Ubicación (clickea en el mapa)</label>
        <div className="rounded-lg overflow-hidden border border-slate-200">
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

// Wrapper para QRCodeGenerator que se importa dinámicamente
function QRCodeGeneratorInline({ value, label, size }: { value: string; label?: string; size?: number }) {
  const [QRCodeGenerator, setQRCodeGenerator] = useState<any>(null);
  useEffect(() => {
    import('@/components/QRCodeGenerator').then((m) => setQRCodeGenerator(() => m.default));
  }, []);
  if (!QRCodeGenerator) return <div className="text-slate-400 text-sm">Cargando QR...</div>;
  return <QRCodeGenerator value={value} label={label} size={size} />;
}
