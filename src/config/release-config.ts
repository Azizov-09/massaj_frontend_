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
  const apiUrl = env.VITE_API_URL;
  if (apiUrl !== '/api/v1') {
    let url: URL;
    try {
      url = new URL(apiUrl ?? '');
    } catch {
      throw new Error('Release requires VITE_API_URL=/api/v1 or an approved HTTPS API URL.');
    }
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
        !/^\/api\/v1\/?$/.test(url.pathname)) {
      throw new Error('Release VITE_API_URL must use HTTPS and the /api/v1 base path.');
    }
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
