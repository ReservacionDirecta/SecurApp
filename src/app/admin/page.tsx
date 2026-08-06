'use client';

import { useEffect, useState, useCallback } from 'react';
import {
  getGuardsWithStatus,
  getAdminDashboardData,
  getGuardDetailsAction,
  getIncidentsAction,
  getAssetsAction,
  getCheckpointsAction,
  getShiftsAction,
  endShiftAction,
  getCurrentUserAction,
  logoutAction,
} from '@/app/actions';
import { useRouter } from 'next/navigation';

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

type Tab = 'dashboard' | 'guards' | 'incidents' | 'assets' | 'checkpoints' | 'shifts';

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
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
    </div>
  );
}
