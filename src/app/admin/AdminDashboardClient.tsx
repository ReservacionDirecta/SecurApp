'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Shield, Users, CheckCircle, AlertTriangle, Activity, MapPin, Clock, RefreshCw } from 'lucide-react';

interface AdminDashboardClientProps {
  initialData: {
    activeGuardsCount: number;
    completedShiftsCount: number;
    openIncidentsCount: number;
    totalScansCount: number;
    recentPatrolLogs: any[];
    recentIncidents: any[];
  };
}

export default function AdminDashboardClient({ initialData }: AdminDashboardClientProps) {
  const router = useRouter();
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Polling automático cada 5 segundos para actualización en tiempo real cuando entren registros de guardias
  useEffect(() => {
    const interval = setInterval(() => {
      setIsRefreshing(true);
      router.refresh();
      setTimeout(() => setIsRefreshing(false), 500);
    }, 5000);

    return () => clearInterval(interval);
  }, [router]);

  const stats = [
    { title: 'Guardias Activos', value: `${initialData.activeGuardsCount} / 80`, icon: Users, color: 'text-sky-400' },
    { title: 'Rondas Completadas', value: `${initialData.completedShiftsCount}`, icon: CheckCircle, color: 'text-emerald-400' },
    { title: 'Incidencias Registradas', value: `${initialData.openIncidentsCount}`, icon: AlertTriangle, color: 'text-amber-400' },
    { title: 'Checkpoints Escaneados', value: `${initialData.totalScansCount}`, icon: Activity, color: 'text-indigo-400' },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 font-sans">
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center pb-6 border-b border-slate-800 gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2 text-white">
            <Shield className="w-7 h-7 text-emerald-400" />
            Panel Operativo de Control - SecureAPP
          </h1>
          <p className="text-sm text-slate-400 mt-1">Supervisión directiva en tiempo real de patrullas, evidencias y guardias</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              setIsRefreshing(true);
              router.refresh();
              setTimeout(() => setIsRefreshing(false), 500);
            }}
            className="p-2 bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-400 hover:text-white rounded-xl transition"
            title="Refrescar Manualmente"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-emerald-400' : ''}`} />
          </button>
          <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs px-3 py-1.5 rounded-full font-medium flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            Monitoreo Auto-Refresh (5s)
          </span>
        </div>
      </header>

      {/* KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-5 my-6">
        {stats.map((item, index) => {
          const Icon = item.icon;
          return (
            <div key={index} className="p-5 bg-slate-900 border border-slate-800 rounded-2xl flex items-center justify-between shadow-sm">
              <div>
                <p className="text-xs text-slate-400 font-medium">{item.title}</p>
                <p className="text-2xl font-extrabold mt-1 text-white">{item.value}</p>
              </div>
              <div className={`p-3 bg-slate-800 rounded-xl ${item.color}`}>
                <Icon className="w-6 h-6" />
              </div>
            </div>
          );
        })}
      </section>

      {/* Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Activity Table */}
        <section className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-lg">
          <div className="px-6 py-4 border-b border-slate-800 flex justify-between items-center">
            <h2 className="text-base font-bold text-slate-200 flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-400" />
              Bitácora de Checkpoints y Rondines Recientes
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-300">
              <thead className="bg-slate-800/60 text-slate-400 text-xs uppercase font-semibold">
                <tr>
                  <th className="px-6 py-3">Guardia</th>
                  <th className="px-6 py-3">Checkpoint</th>
                  <th className="px-6 py-3">Hora Escaneo</th>
                  <th className="px-6 py-3">Coordenadas GPS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {initialData.recentPatrolLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-6 py-8 text-center text-slate-500 text-sm">
                      Esperando primeros registros de rondines...
                    </td>
                  </tr>
                ) : (
                  initialData.recentPatrolLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-800/40 transition">
                      <td className="px-6 py-4 font-medium text-white">{log.user?.name || 'Guardia'}</td>
                      <td className="px-6 py-4">{log.checkpoint?.name || log.checkpointId}</td>
                      <td className="px-6 py-4 text-slate-400 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        {new Date(log.scannedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="px-6 py-4 text-sky-400 text-xs">
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          {log.latitude.toFixed(4)}, {log.longitude.toFixed(4)}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Incidents Feed */}
        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg flex flex-col gap-4">
          <h2 className="text-base font-bold text-slate-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            Evidencias e Incidencias Recientes
          </h2>

          <div className="flex flex-col gap-3">
            {initialData.recentIncidents.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No hay incidencias reportadas recientemente.</p>
            ) : (
              initialData.recentIncidents.map((inc) => (
                <div key={inc.id} className="p-3.5 bg-slate-800/60 border border-slate-700/60 rounded-xl flex flex-col gap-1.5">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-white">{inc.title}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-medium">
                      {inc.severity}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{inc.description}</p>
                  <div className="flex justify-between items-center text-[10px] text-slate-500 pt-1 border-t border-slate-700/40">
                    <span>Guardia: {inc.user?.name || 'Guardia'}</span>
                    <span>{new Date(inc.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
