const releaseRoutes = {
  assignments: '/children/{childId}/service-assignments',
  createAssignment: '/service-assignments',
  extendAssignment: '/service-assignments/{assignmentId}/extend',
  appointments: '/appointments',
  createAppointment: '/appointments',
  commitAttendance: '/appointments/{appointmentId}/attendance',
  topUp: '/payments/top-up',
  myTransactions: '/parent/my-transactions',
};

/** Build-time gate; local development and unit tests do not require release env. */
export function validateReleaseConfig(env: Record<string, string | undefined>): void {
  if (env.VITE_API_URL !== '/api/v1') {
    throw new Error('Release requires VITE_API_URL=/api/v1 through the same-origin HTTPS proxy.');
  }

  let contract: Record<string, unknown>;
  try {
    contract = JSON.parse(env.VITE_CLINIC_WORKFLOW_CONTRACT ?? 'null');
  } catch {
    throw new Error('Release requires a valid VITE_CLINIC_WORKFLOW_CONTRACT JSON.');
  }
  if (!contract || contract.version !== 1 || contract.atomicAttendanceBilling !== true ||
      contract.familyWallet !== true || contract.currencyUnit !== 'UZS' ||
      Object.entries(releaseRoutes).some(([key, route]) => contract[key] !== route)) {
    throw new Error('Release requires the complete v1 atomic attendance/family wallet workflow contract.');
  }
}
