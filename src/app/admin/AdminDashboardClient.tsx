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
    <div className="min-h-screen bg-slate-950 text-slate-100 p-3 sm:p-6 font-sans">
      {/* Encabezado Responsivo */}
      <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 sm:pb-6 border-b border-slate-800 gap-3">
        <div>
          <h1 className="text-lg sm:text-2xl font-bold flex items-center gap-2 text-white">
            <Shield className="w-5 h-5 sm:w-7 sm:h-7 text-emerald-400 flex-shrink-0" />
            <span>Panel Operativo - SecurApp</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">Supervisión directiva en tiempo real</p>
        </div>
        <div className="flex items-center gap-2.5 self-end sm:self-auto">
          <button
            onClick={() => {
              setIsRefreshing(true);
              router.refresh();
              setTimeout(() => setIsRefreshing(false), 500);
            }}
            className="p-1.5 sm:p-2 bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-400 hover:text-white rounded-xl transition"
            title="Refrescar Manualmente"
          >
            <RefreshCw className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isRefreshing ? 'animate-spin text-emerald-400' : ''}`} />
          </button>
          <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[11px] sm:text-xs px-2.5 py-1 rounded-full font-medium flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
            Auto-Refresh 5s
          </span>
        </div>
      </header>

      {/* KPI Cards Responsive Compactos */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-5 my-4 sm:my-6">
        {stats.map((item, index) => {
          const Icon = item.icon;
          return (
            <div key={index} className="p-3.5 sm:p-5 bg-slate-900 border border-slate-800 rounded-2xl flex items-center justify-between shadow-sm">
              <div>
                <p className="text-[10px] sm:text-xs text-slate-400 font-medium">{item.title}</p>
                <p className="text-lg sm:text-2xl font-extrabold mt-0.5 text-white">{item.value}</p>
              </div>
              <div className={`p-2.5 sm:p-3 bg-slate-800 rounded-xl ${item.color}`}>
                <Icon className="w-4 h-4 sm:w-6 sm:h-6" />
              </div>
            </div>
          );
        })}
      </section>

      {/* Content Grid Responsive */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        {/* Activity Table */}
        <section className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-lg">
          <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-800 flex justify-between items-center">
            <h2 className="text-xs sm:text-base font-bold text-slate-200 flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-400" />
              Bitácora de Checkpoints y Rondines
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm text-slate-300">
              <thead className="bg-slate-800/60 text-slate-400 text-[10px] sm:text-xs uppercase font-semibold">
                <tr>
                  <th className="px-3 sm:px-6 py-2.5 sm:py-3">Guardia</th>
                  <th className="px-3 sm:px-6 py-2.5 sm:py-3">Checkpoint</th>
                  <th className="px-3 sm:px-6 py-2.5 sm:py-3">Hora</th>
                  <th className="px-3 sm:px-6 py-2.5 sm:py-3">GPS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {initialData.recentPatrolLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-slate-500 text-xs">
                      Esperando registros de rondines...
                    </td>
                  </tr>
                ) : (
                  initialData.recentPatrolLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-800/40 transition text-xs">
                      <td className="px-3 sm:px-6 py-3 font-medium text-white">{log.user?.name || 'Guardia'}</td>
                      <td className="px-3 sm:px-6 py-3">{log.checkpoint?.name || log.checkpointId}</td>
                      <td className="px-3 sm:px-6 py-3 text-slate-400 whitespace-nowrap">
                        {new Date(log.scannedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="px-3 sm:px-6 py-3 text-sky-400 text-[11px] whitespace-nowrap">
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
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
        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-lg flex flex-col gap-3">
          <h2 className="text-xs sm:text-base font-bold text-slate-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            Evidencias e Incidencias Recientes
          </h2>

          <div className="flex flex-col gap-2.5">
            {initialData.recentIncidents.length === 0 ? (
              <p className="text-xs text-slate-500 py-3 text-center">No hay incidencias reportadas.</p>
            ) : (
              initialData.recentIncidents.map((inc) => (
                <div key={inc.id} className="p-3 bg-slate-800/60 border border-slate-700/60 rounded-xl flex flex-col gap-1">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-white truncate">{inc.title}</span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-medium">
                      {inc.severity}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">{inc.description}</p>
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
