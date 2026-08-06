import Link from 'next/link';
import { Shield, Smartphone, LayoutDashboard, CheckCircle2 } from 'lucide-react';

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-6 font-sans">
      <div className="max-w-md w-full text-center flex flex-col items-center gap-6">
        <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-3xl text-emerald-400">
          <Shield className="w-16 h-16" />
        </div>
        
        <div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight">SecureAPP</h1>
          <p className="text-sm text-slate-400 mt-2">
            Sistema operativo de campo para guardias y administración de seguridad privada.
          </p>
        </div>

        <div className="flex flex-col w-full gap-3 mt-4">
          <Link
            href="/guard"
            className="w-full py-4 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-2xl text-base flex items-center justify-center gap-3 transition shadow-lg shadow-emerald-950"
          >
            <Smartphone className="w-5 h-5" />
            Acceso Guardia (PWA Móvil)
          </Link>

          <Link
            href="/admin"
            className="w-full py-4 bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 font-bold rounded-2xl text-base flex items-center justify-center gap-3 transition"
          >
            <LayoutDashboard className="w-5 h-5 text-sky-400" />
            Dashboard Administrador
          </Link>
        </div>

        <div className="pt-6 border-t border-slate-900 w-full flex items-center justify-center gap-2 text-xs text-slate-500">
          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          <span>Versión Preliminar MVP Operativa</span>
        </div>
      </div>
    </main>
  );
}
