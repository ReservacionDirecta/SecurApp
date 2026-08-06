'use server';

import * as auth from '@/lib/actions/auth';
import * as patrol from '@/lib/actions/patrol';
import * as incidents from '@/lib/actions/incidents';
import * as assets from '@/lib/actions/assets';
import * as admin from '@/lib/actions/admin';

// Auth
export async function loginAction(data: Parameters<typeof auth.loginAction>[0]) {
  return auth.loginAction(data);
}
export async function logoutAction() {
  return auth.logoutAction();
}
export async function validateSessionAction() {
  return auth.validateSessionAction();
}
export async function getCurrentUserAction() {
  return auth.getCurrentUserAction();
}
export async function getUserById(userId: string) {
  return auth.getUserById(userId);
}

// Patrol
export async function logPatrolScanAction(data: Parameters<typeof patrol.logPatrolScanAction>[0]) {
  return patrol.logPatrolScanAction(data);
}
export async function getActiveShiftAction(userId: string) {
  return patrol.getActiveShiftAction(userId);
}
export async function startShiftAction(userId: string) {
  return patrol.startShiftAction(userId);
}
export async function endShiftAction(userId: string) {
  return patrol.endShiftAction(userId);
}
export async function getShiftsAction(filter?: Parameters<typeof patrol.getShiftsAction>[0]) {
  return patrol.getShiftsAction(filter);
}
export async function getGuardLocationAction(userId: string) {
  return patrol.getGuardLocationAction(userId);
}

// Incidents
export async function createIncidentAction(data: Parameters<typeof incidents.createIncidentAction>[0]) {
  return incidents.createIncidentAction(data);
}
export async function getIncidentsAction() {
  return incidents.getIncidentsAction();
}
export async function getIncidentDetailAction(id: string) {
  return incidents.getIncidentDetailAction(id);
}
export async function reviewIncidentAction(id: string, reviewNotes: string) {
  return incidents.reviewIncidentAction(id, reviewNotes);
}
export async function unreviewIncidentAction(id: string) {
  return incidents.unreviewIncidentAction(id);
}

// Assets
export async function logAssetTransferAction(data: Parameters<typeof assets.logAssetTransferAction>[0]) {
  return assets.logAssetTransferAction(data);
}
export async function getAssetsAction() {
  return assets.getAssetsAction();
}

// Admin
export async function getAdminDashboardData() {
  return admin.getAdminDashboardData();
}
export async function getGuardDetailsAction(guardId: string) {
  return admin.getGuardDetailsAction(guardId);
}
export async function getGuardsWithStatus() {
  return admin.getGuardsWithStatus();
}
export async function getPropertiesAction() {
  return admin.getPropertiesAction();
}
export async function getPropertyAction(id: string) {
  return admin.getPropertyAction(id);
}
export async function createPropertyAction(data: Parameters<typeof admin.createPropertyAction>[0]) {
  return admin.createPropertyAction(data);
}
export async function updatePropertyAction(id: string, data: Parameters<typeof admin.updatePropertyAction>[1]) {
  return admin.updatePropertyAction(id, data);
}
export async function deletePropertyAction(id: string) {
  return admin.deletePropertyAction(id);
}
export async function getCheckpointsAction() {
  return admin.getCheckpointsAction();
}
export async function createCheckpointAction(data: Parameters<typeof admin.createCheckpointAction>[0]) {
  return admin.createCheckpointAction(data);
}
export async function updateCheckpointAction(id: string, data: Parameters<typeof admin.updateCheckpointAction>[1]) {
  return admin.updateCheckpointAction(id, data);
}
export async function deleteCheckpointAction(id: string) {
  return admin.deleteCheckpointAction(id);
}
export async function linkCheckpointToPropertyAction(checkpointId: string, propertyId: string | null) {
  return admin.linkCheckpointToPropertyAction(checkpointId, propertyId);
}
export async function createGuardAction(data: Parameters<typeof admin.createGuardAction>[0]) {
  return admin.createGuardAction(data);
}
export async function updateGuardAction(id: string, data: Parameters<typeof admin.updateGuardAction>[1]) {
  return admin.updateGuardAction(id, data);
}
export async function deleteGuardAction(id: string) {
  return admin.deleteGuardAction(id);
}
export async function getRecentActivityAction(since?: string) {
  return admin.getRecentActivityAction(since);
}