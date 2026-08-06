import { getAdminDashboardData } from '@/app/actions';
import AdminDashboardClient from './AdminDashboardClient';

export const revalidate = 0;

export default async function AdminDashboard() {
  const data = await getAdminDashboardData();
  return <AdminDashboardClient initialData={data} />;
}
