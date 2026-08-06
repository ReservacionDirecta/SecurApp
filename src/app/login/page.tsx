'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { loginAction } from '@/lib/actions/auth';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [loginMethod, setLoginMethod] = useState<'email' | 'pin'>('email');
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      let result;
      if (loginMethod === 'email') {
        result = await loginAction({ email, password });
      } else {
        result = await loginAction({ pin });
      }

      // If loginAction returns a NextResponse (redirect), the browser will redirect automatically.
      // If it returns an error object, we show the error.
      if (result && typeof result === 'object' && !('success' in result)) {
        // This is a Response object (redirect) - do nothing, let it redirect.
        return;
      }

      if (result && 'success' in result && !result.success) {
        setStatusMessage({ text: result.error || 'Error desconocido', type: 'error' });
      } else if (result && 'success' in result && result.success && result.redirectUrl) {
        router.push(result.redirectUrl);
      }
    });
  };

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6 bg-slate-950 p-8 rounded-xl shadow-lg border border-slate-800">
        <h2 className="text-2xl font-bold text-center text-slate-100">Iniciar Sesión</h2>

        {/* Toggle between email/password and PIN */}
        <div className="flex space-x-4">
          <button
            onClick={() => setLoginMethod('email')}
            className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
              loginMethod === 'email'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Email/Contraseña
          </button>
          <button
            onClick={() => setLoginMethod('pin')}
            className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
              loginMethod === 'pin'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            PIN (4 dígitos)
          </button>
        </div>

        {loginMethod === 'email' ? (
          <>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Correo electrónico"
              className="w-full bg-slate-800 border border-slate-700 rounded-lg p-3 text-white focus:outline-none focus:border-emerald-500"
              required
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Contraseña"
              className="w-full bg-slate-800 border border-slate-700 rounded-lg p-3 text-white focus:outline-none focus:border-emerald-500"
              required
            />
          </>
        ) : (
          <input
            type="text"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="PIN de 4 dígitos"
            className="w-full bg-slate-800 border border-slate-700 rounded-lg p-3 text-white focus:outline-none focus:border-emerald-500"
            maxLength={4}
            inputMode="numeric"
            pattern="[0-9]*"
            required
          />
        )}

        <button
          type="submit"
          onClick={handleLogin}
          disabled={isPending}
          className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-sm transition shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {isPending ? (
            <>
              <svg className="w-4 h-4 animate-spin" aria-hidden="true" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-13.897-2m0 0V9m11 11h-5" />
              </svg>
              <span>Iniciando sesión...</span>
            </>
          ) : (
            'Iniciar Sesión'
          )}
        </button>

        {statusMessage && (
          <div className={`mt-4 p-3 rounded-lg text-sm flex items-center justify-between ${
            statusMessage.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
              : 'bg-red-500/10 border-red-500/30 text-red-400'
          }`}>
            <span>{statusMessage.text}</span>
          </div>
        )}
      </div>
    </div>
  );
}