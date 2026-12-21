/**
 * Core Business Logic for "The Intelligent Queue"
 * Pure, deterministic functions for priority scoring, anti-starvation fairness,
 * arrival classification, multi-test dependency unlocking, load-balanced routing,
 * and transparent ETA calculation.
 */

const BASE_SCORES = {
  URGENT: 1000,
  ON_TIME: 300,
  RETURNING_HOLD: 260,
  CONTINUATION: 210,
  WALK_IN: 100,
  LATE: 80,
  EARLY: 50
};

const AGING_POINTS_PER_MINUTE = 3;
const MAX_AGING_BONUS = 450;
const ESCALATION_WAIT_MINUTES = 60;

/**
 * Classifies how a patient arrived relative to their scheduled appointment.
 */
function classifyArrivalStatus(visitType, scheduledTime, checkedInAt = new Date()) {
  if (visitType === 'WALK_IN' || !scheduledTime) {
    return 'WALK_IN';
  }
  const scheduled = new Date(scheduledTime).getTime();
  const checkedIn = new Date(checkedInAt).getTime();
  const diffMinutes = (checkedIn - scheduled) / 60000;

  if (diffMinutes < -30) return 'EARLY';
  if (diffMinutes > 15) return 'LATE';
  return 'ON_TIME';
}

/**
 * Computes dynamic priority score with anti-starvation aging.
 */
function computePriorityScore({
  urgencyLevel = 'NORMAL',
  arrivalStatus = 'WALK_IN',
  waitMinutes = 0,
  isContinuation = false,
  isReturningHold = false
}) {
  let base = BASE_SCORES[arrivalStatus] ?? BASE_SCORES.WALK_IN;
  const reasons = [];

  if (urgencyLevel === 'URGENT') {
    base = BASE_SCORES.URGENT;
    reasons.push('Clinical Urgent (+1000)');
  } else if (isReturningHold) {
    base = Math.max(base, BASE_SCORES.RETURNING_HOLD);
    reasons.push('Returned from Hold (+260)');
  } else if (isContinuation) {
    base = Math.max(base, BASE_SCORES.CONTINUATION);
    reasons.push('Multi-test Continuation (+210)');
  } else if (arrivalStatus === 'ON_TIME') {
    reasons.push('On-time Appointment (+300)');
  } else if (arrivalStatus === 'EARLY') {
    reasons.push('Early Arrival Pool (+50)');
  } else if (arrivalStatus === 'LATE') {
    reasons.push('Late Arrival Grace (+80)');
  } else {
    reasons.push('Walk-in (+100)');
  }

  const safeWait = Math.max(0, Math.floor(waitMinutes));
  const agingBonus = Math.min(safeWait * AGING_POINTS_PER_MINUTE, MAX_AGING_BONUS);
  if (agingBonus > 0) {
    reasons.push(`Wait Aging +${agingBonus} (${safeWait}m)`);
  }

  const score = base + agingBonus;
  const isEscalated = safeWait >= ESCALATION_WAIT_MINUTES && urgencyLevel !== 'URGENT';
  if (isEscalated) {
    reasons.push('Fairness Escalation (>60m)');
  }

  return {
    score,
    reason: reasons.join(' · '),
    isEscalated
  };
}

/**
 * Checks whether a blocked multi-test step has all its prerequisite steps completed.
 */
function canUnlockStep(step, allStepsForVisit) {
  let deps = step.depends_on_step_ids;
  if (!deps) return true;
  if (typeof deps === 'string') {
    try {
      deps = JSON.parse(deps);
    } catch {
      deps = [];
    }
  }
  if (!Array.isArray(deps) || deps.length === 0) return true;

  const byId = new Map(allStepsForVisit.map((s) => [s.id, s]));
  return deps.every((depId) => {
    const depStep = byId.get(depId);
    return depStep && depStep.status === 'COMPLETED';
  });
}

/**
 * Picks the least-loaded active resource matching the test category & type.
 */
function selectBestResource(resources, category, resourceType, resourceLoadsMap = {}) {
  const candidates = resources.filter(
    (r) =>
      r.status !== 'OFFLINE' &&
      r.type === resourceType &&
      (r.specialty_or_category === category || category === 'General')
  );

  // Fallback to any online resource of the same type if exact category not found
  const pool =
    candidates.length > 0
      ? candidates
      : resources.filter((r) => r.status !== 'OFFLINE' && r.type === resourceType);

  if (pool.length === 0) return null;

  let best = pool[0];
  let bestLoad = (resourceLoadsMap[best.id] || 0) + (best.delay_minutes || 0);

  for (let i = 1; i < pool.length; i++) {
    const r = pool[i];
    const load = (resourceLoadsMap[r.id] || 0) + (r.delay_minutes || 0);
    if (load < bestLoad) {
      best = r;
      bestLoad = load;
    }
  }

  return best;
}

/**
 * Calculates ordered queue positions and transparent ETAs for a resource.
 */
function calculateResourceQueueETAs(stepsForResource, resource, now = new Date()) {
  const activeStep = stepsForResource.find(
    (s) => s.status === 'IN_PROGRESS' || s.status === 'CALLED'
  );

  let runningWaitMins = resource?.delay_minutes || 0;
  if (activeStep) {
    const startedAt = activeStep.started_at ? new Date(activeStep.started_at).getTime() : now.getTime();
    const elapsed = Math.max(0, Math.floor((now.getTime() - startedAt) / 60000));
    const totalEst = (activeStep.estimated_duration_mins || 15) + (activeStep.extra_delay_mins || 0);
    runningWaitMins += Math.max(2, totalEst - elapsed);
  }

  const queued = stepsForResource
    .filter((s) => s.status === 'QUEUED')
    .sort((a, b) => {
      if (b.priority_score !== a.priority_score) return b.priority_score - a.priority_score;
      return new Date(a.queued_at || 0).getTime() - new Date(b.queued_at || 0).getTime();
    });

  return queued.map((step, index) => {
    const etaMinutes = runningWaitMins;
    runningWaitMins += (step.estimated_duration_mins || 15) + (step.extra_delay_mins || 0);
    return {
      ...step,
      queue_position: index + 1,
      eta_minutes: etaMinutes
    };
  });
}

module.exports = {
  BASE_SCORES,
  AGING_POINTS_PER_MINUTE,
  MAX_AGING_BONUS,
  ESCALATION_WAIT_MINUTES,
  classifyArrivalStatus,
  computePriorityScore,
  canUnlockStep,
  selectBestResource,
  calculateResourceQueueETAs
};
