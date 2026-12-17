let activeClinicWrites = 0;

/** Number of clinic mutation/upload requests currently awaiting an outcome. */
export function clinicWritesInFlight(): number {
  return activeClinicWrites;
}

/** Track a mutation for the duration of its request so workspace changes can wait for it. */
export async function trackClinicWrite<T>(request: () => Promise<T>): Promise<T> {
  activeClinicWrites += 1;
  try {
    return await request();
  } finally {
    activeClinicWrites = Math.max(0, activeClinicWrites - 1);
  }
}
