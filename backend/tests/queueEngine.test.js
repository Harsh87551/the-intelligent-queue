const test = require('node:test');
const assert = require('node:assert/strict');
const {
  classifyArrivalStatus,
  computePriorityScore,
  canUnlockStep,
  selectBestResource,
  calculateResourceQueueETAs
} = require('../src/services/queueEngine');

test('classifyArrivalStatus handles walk-in, early, on-time, and late arrivals', () => {
  const scheduled = new Date('2026-12-20T10:00:00Z');

  assert.equal(classifyArrivalStatus('WALK_IN', null, scheduled), 'WALK_IN');
  // 2 hours early
  assert.equal(
    classifyArrivalStatus('APPOINTMENT', scheduled, new Date('2026-12-20T08:00:00Z')),
    'EARLY'
  );
  // 10 mins early -> ON_TIME
  assert.equal(
    classifyArrivalStatus('APPOINTMENT', scheduled, new Date('2026-12-20T09:50:00Z')),
    'ON_TIME'
  );
  // 45 mins late -> LATE
  assert.equal(
    classifyArrivalStatus('APPOINTMENT', scheduled, new Date('2026-12-20T10:45:00Z')),
    'LATE'
  );
});

test('Anti-starvation fairness: 90-min walk-in outranks fresh on-time appointment', () => {
  const freshAppointment = computePriorityScore({
    urgencyLevel: 'NORMAL',
    arrivalStatus: 'ON_TIME',
    waitMinutes: 0
  });
  const starvedWalkIn = computePriorityScore({
    urgencyLevel: 'NORMAL',
    arrivalStatus: 'WALK_IN',
    waitMinutes: 90
  });

  assert.equal(freshAppointment.score, 300);
  assert.equal(starvedWalkIn.score, 370); // 100 + 270
  assert.equal(starvedWalkIn.isEscalated, true);
  assert.ok(starvedWalkIn.score > freshAppointment.score);
});

test('Clinical urgency always outranks non-urgent patients even with max aging', () => {
  const maxAgedWalkIn = computePriorityScore({
    urgencyLevel: 'NORMAL',
    arrivalStatus: 'WALK_IN',
    waitMinutes: 200
  });
  const urgentPatient = computePriorityScore({
    urgencyLevel: 'URGENT',
    arrivalStatus: 'WALK_IN',
    waitMinutes: 0
  });

  assert.ok(urgentPatient.score > maxAgedWalkIn.score);
});

test('Multi-test dependency DAG blocks consultation until all prerequisites complete', () => {
  const steps = [
    { id: 1, status: 'COMPLETED', depends_on_step_ids: null },
    { id: 2, status: 'IN_PROGRESS', depends_on_step_ids: null },
    { id: 3, status: 'BLOCKED', depends_on_step_ids: [1, 2] }
  ];

  assert.equal(canUnlockStep(steps[2], steps), false);

  steps[1].status = 'COMPLETED';
  assert.equal(canUnlockStep(steps[2], steps), true);
});

test('selectBestResource skips OFFLINE stations and picks lowest load', () => {
  const resources = [
    { id: 1, type: 'STATION', specialty_or_category: 'Ultrasound', status: 'OFFLINE', delay_minutes: 0 },
    { id: 2, type: 'STATION', specialty_or_category: 'Ultrasound', status: 'ONLINE', delay_minutes: 0 },
    { id: 3, type: 'STATION', specialty_or_category: 'Ultrasound', status: 'ONLINE', delay_minutes: 15 }
  ];
  const loads = { 1: 0, 2: 20, 3: 10 };

  // Resource 2 load = 20+0 = 20; Resource 3 load = 10+15 = 25; Resource 1 is OFFLINE
  const chosen = selectBestResource(resources, 'Ultrasound', 'STATION', loads);
  assert.equal(chosen.id, 2);
});

test('calculateResourceQueueETAs orders by priority and computes cumulative wait', () => {
  const now = new Date('2026-12-20T09:00:00Z');
  const resource = { id: 1, delay_minutes: 10 };
  const steps = [
    {
      id: 10,
      status: 'IN_PROGRESS',
      started_at: '2026-12-20T08:55:00Z',
      estimated_duration_mins: 15,
      extra_delay_mins: 0
    },
    {
      id: 11,
      status: 'QUEUED',
      priority_score: 100,
      queued_at: '2026-12-20T08:50:00Z',
      estimated_duration_mins: 15
    },
    {
      id: 12,
      status: 'QUEUED',
      priority_score: 300,
      queued_at: '2026-12-20T08:58:00Z',
      estimated_duration_mins: 20
    }
  ];

  const result = calculateResourceQueueETAs(steps, resource, now);
  // Step 12 (score 300) must be first, ETA = 10 (delay) + 10 (remaining of step 10) = 20
  assert.equal(result[0].id, 12);
  assert.equal(result[0].queue_position, 1);
  assert.equal(result[0].eta_minutes, 20);

  // Step 11 (score 100) must be second, ETA = 20 + 20 = 40
  assert.equal(result[1].id, 11);
  assert.equal(result[1].queue_position, 2);
  assert.equal(result[1].eta_minutes, 40);
});
