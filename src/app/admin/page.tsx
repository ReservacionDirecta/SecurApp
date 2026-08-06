'use client';

import { useEffect, useState } from 'react';
import { getGuardsWithStatus, getCurrentUserAction } from '@/app/actions';

export default function AdminPage() {
  const [guards, setGuards] = useState<Array<any>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<{ role: string } | null>(null);

  // Fetch current user to check role
  useEffect(() => {
    const fetchCurrentUser = async () => {
      const result = await getCurrentUserAction();
      if (result.success && result.user) {
        setCurrentUser(result.user);
      } else {
        // If no user, redirect to login (handled by middleware)
        setCurrentUser(null);
      }
    };

    fetchCurrentUser();
  }, []);

  // Fetch guards with status
  useEffect(() => {
    const fetchGuards = async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await getGuardsWithStatus();
        if (result.success) {
          setGuards(result.guards);
        } else {
          setError(result.error || 'Failed to fetch guards');
        }
      } catch (err: any) {
        setError(err.message || 'An unexpected error occurred');
      } finally {
        setLoading(false);
      }
    };

    fetchGuards();

    // Set up polling to update every 10 seconds
    const intervalId = setInterval(fetchGuards, 10000);
    return () => clearInterval(intervalId);
  }, []);

  // If not authenticated or not authorized, we can redirect or show a message.
  // We rely on middleware for authentication, but we can add an extra role check here.
  if (!currentUser) {
    return <div className="p-4">Redirecting to login...</div>;
  }

  if (currentUser.role !== 'ADMIN' && currentUser.role !== 'SUPERVISOR') {
    return (
      <div className="p-4 text-center">
        <h2 className="text-xl font-bold text-red-600">Acceso Denegado</h2>
        <p className="mt-2">No tienes permiso para acceder a esta página.</p>
      </div>
    );
  }

  if (loading) {
    return <div className="p-4 flex items-center justify-center">Cargando...</div>;
  }

  if (error) {
    return (
      <div className="p-4">
        <h2 className="text-xl font-bold text-red-600 mb-2">Error</h2>
        <p className="mb-4">{error}</p>
      </div>
    );
  }

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">Panel de Control - Guardias</h1>
      <div className="overflow-x-auto">
        <table className="min-w-full bg-white border border-gray-200 rounded-lg shadow">
          <thead className="bg-gray-100">
            <tr>
              <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Nombre</th>
              <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Correo</th>
              <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Estado</th>
              <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Última Ubicación</th>
              <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Última Visto</th>
              <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {guards.map((guard) => (
              <tr key={guard.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 text-sm font-medium text-gray-800">{guard.name}</td>
                <td className="px-4 py-3 text-sm text-gray-600">{guard.email}</td>
                <td className="px-4 py-3 text-sm">
                  <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                    guard.isOnDuty ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                  }`}>
                    {guard.isOnDuty ? 'En Turno' : 'Fuera de Turno'}
                  </span>
                </td>
                <td className="px-4 py-3 text-sm text-gray-600">
                  {guard.lastKnownLocation ? (
                    <>
                      Lat: {guard.lastKnownLocation.latitude.toFixed(4)}, Lng: {guard.lastKnownLocation.longitude.toFixed(4)}
                      <br />
                      <a
                        href={`https://www.openstreetmap.org/#map=18/${guard.lastKnownLocation.latitude}/${guard.lastKnownLocation.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sm text-blue-600 hover:underline"
                      >
                        Ver en Mapa
                      </a>
                    </>
                  ) : (
                    <span className="italic">Sin ubicación conocida</span>
                  )}
                </td>
                <td className="px-4 py-3 text-sm text-gray-600">
                  {guard.lastKnownLocationTime ? (
                    new Date(guard.lastKnownLocationTime).toLocaleString()
                  ) : (
                    <span className="italic">Nunca</span>
                  )}
                </td>
                <td className="px-4 py-3 text-sm space-x-2">
                  {/* Example action: View detailed profile */}
                  <button
                    className="px-3 py-1 bg-blue-500 hover:bg-blue-600 text-white text-xs rounded"
                  >
                    Ver Perfil
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-sm text-gray-500">
        Los datos se actualizan automáticamente cada 10 segundos.
      </p>
    </div>
  );
}