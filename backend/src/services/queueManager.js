const { getPool } = require('../config/db');
const {
  classifyArrivalStatus,
  computePriorityScore,
  canUnlockStep,
  selectBestResource,
  calculateResourceQueueETAs
} = require('./queueEngine');

/**
 * Computes current load (in minutes) for every resource from active/queued steps.
 */
async function getResourceLoadsMap(pool) {
  const [rows] = await pool.query(`
    SELECT assigned_resource_id, SUM(estimated_duration_mins + extra_delay_mins) AS load_mins
    FROM visit_steps
    WHERE status IN ('QUEUED', 'CALLED', 'IN_PROGRESS') AND assigned_resource_id IS NOT NULL
    GROUP BY assigned_resource_id
  `);
  const map = {};
  for (const r of rows) {
    map[r.assigned_resource_id] = Number(r.load_mins || 0);
  }
  return map;
}

/**
 * Refreshes priority scores for all QUEUED steps based on real-time wait aging.
 */
async function refreshAllPriorityScores(pool) {
  const [queuedRows] = await pool.query(`
    SELECT vs.id, vs.visit_id, vs.step_order, vs.queued_at, vs.status,
           v.urgency_level, v.arrival_status, v.checked_in_at
    FROM visit_steps vs
    JOIN visits v ON v.id = vs.visit_id
    WHERE vs.status = 'QUEUED' AND v.overall_status = 'ACTIVE'
  `);

  const now = Date.now();
  for (const row of queuedRows) {
    const refTime = new Date(row.queued_at || row.checked_in_at).getTime();
    const waitMinutes = Math.max(0, Math.floor((now - refTime) / 60000));
    const isContinuation = row.step_order > 1;
    const { score, reason } = computePriorityScore({
      urgencyLevel: row.urgency_level,
      arrivalStatus: row.arrival_status,
      waitMinutes,
      isContinuation
    });
    await pool.query(
      'UPDATE visit_steps SET priority_score = ?, priority_reason = ? WHERE id = ?',
      [score, reason, row.id]
    );
  }
}

/**
 * Reroutes all QUEUED steps assigned to an OFFLINE resource to available backups.
 */
async function rerouteFromOfflineResource(pool, resourceId, actorName = 'System') {
  const [resources] = await pool.query('SELECT * FROM resources');
  const loadsMap = await getResourceLoadsMap(pool);

  const [affectedSteps] = await pool.query(
    `SELECT vs.*, tt.category, tt.resource_type, tt.name AS test_name, v.token_code
     FROM visit_steps vs
     JOIN test_types tt ON tt.id = vs.test_type_id
     JOIN visits v ON v.id = vs.visit_id
     WHERE vs.assigned_resource_id = ? AND vs.status = 'QUEUED'`,
    [resourceId]
  );

  let reroutedCount = 0;
  let strandedCount = 0;

  for (const step of affectedSteps) {
    const best = selectBestResource(resources, step.category, step.resource_type, loadsMap);
    if (best && best.id !== resourceId) {
      await pool.query('UPDATE visit_steps SET assigned_resource_id = ? WHERE id = ?', [
        best.id,
        step.id
      ]);
      loadsMap[best.id] = (loadsMap[best.id] || 0) + step.estimated_duration_mins;
      reroutedCount++;
    } else {
      strandedCount++;
    }
  }

  const [resRows] = await pool.query('SELECT name, code FROM resources WHERE id = ?', [resourceId]);
  const resName = resRows[0]?.name || `Resource #${resourceId}`;

  await pool.query(
    `INSERT INTO incident_logs (event_type, severity, title, details, actor_name)
     VALUES (?, ?, ?, ?, ?)`,
    [
      'EQUIPMENT_REROUTE',
      strandedCount > 0 ? 'CRITICAL' : 'WARNING',
      `${resName} marked OFFLINE — ${reroutedCount} patient(s) auto-rerouted`,
      strandedCount > 0
        ? `${reroutedCount} rerouted to backup stations; ${strandedCount} waiting for capacity.`
        : `All ${reroutedCount} queued patients seamlessly reassigned to backup stations.`,
      actorName
    ]
  );

  return { reroutedCount, strandedCount };
}

/**
 * Unlocks any BLOCKED steps for a visit whose prerequisites are now COMPLETED,
 * and assigns them to the least-loaded active resource.
 */
async function unlockDependentSteps(pool, visitId) {
  const [steps] = await pool.query(
    `SELECT vs.*, tt.category, tt.resource_type, tt.name AS test_name,
            v.urgency_level, v.arrival_status
     FROM visit_steps vs
     JOIN test_types tt ON tt.id = vs.test_type_id
     JOIN visits v ON v.id = vs.visit_id
     WHERE vs.visit_id = ?
     ORDER BY vs.step_order ASC`,
    [visitId]
  );

  const [resources] = await pool.query('SELECT * FROM resources');
  const loadsMap = await getResourceLoadsMap(pool);
  const unlocked = [];

  for (const step of steps) {
    if (step.status !== 'BLOCKED') continue;
    if (!canUnlockStep(step, steps)) continue;

    const best = selectBestResource(resources, step.category, step.resource_type, loadsMap);
    const { score, reason } = computePriorityScore({
      urgencyLevel: step.urgency_level,
      arrivalStatus: step.arrival_status,
      waitMinutes: 0,
      isContinuation: true
    });

    await pool.query(
      `UPDATE visit_steps
       SET status = 'QUEUED', assigned_resource_id = ?, priority_score = ?, priority_reason = ?, queued_at = NOW()
       WHERE id = ?`,
      [best ? best.id : null, score, reason, step.id]
    );
    if (best) {
      loadsMap[best.id] = (loadsMap[best.id] || 0) + step.estimated_duration_mins;
    }
    unlocked.push({ stepId: step.id, testName: step.test_name, resource: best?.name || 'Unassigned' });
  }

  // Check if all steps in this visit are completed
  const allDone = steps.every((s) => s.status === 'COMPLETED' || s.status === 'CANCELLED');
  if (allDone) {
    await pool.query("UPDATE visits SET overall_status = 'COMPLETED' WHERE id = ?", [visitId]);
  }

  return unlocked;
}

/**
 * Builds the complete live queue board with per-resource ETAs and positions.
 */
async function getLiveQueueSnapshot(pool) {
  await refreshAllPriorityScores(pool);

  const [resources] = await pool.query('SELECT * FROM resources ORDER BY type ASC, id ASC');
  const [steps] = await pool.query(`
    SELECT vs.*, tt.name AS test_name, tt.code AS test_code, tt.category, tt.resource_type,
           v.token_code, v.visit_type, v.urgency_level, v.urgency_authorized_by,
           v.scheduled_time, v.checked_in_at, v.arrival_status, v.overall_status,
           p.full_name AS patient_name, p.mrn, p.age, p.gender, p.phone,
           r.name AS resource_name, r.code AS resource_code, r.room_number
    FROM visit_steps vs
    JOIN test_types tt ON tt.id = vs.test_type_id
    JOIN visits v ON v.id = vs.visit_id
    JOIN patients p ON p.id = v.patient_id
    LEFT JOIN resources r ON r.id = vs.assigned_resource_id
    WHERE v.overall_status = 'ACTIVE' AND vs.status IN ('BLOCKED', 'QUEUED', 'CALLED', 'IN_PROGRESS', 'HOLD')
    ORDER BY vs.priority_score DESC, vs.queued_at ASC
  `);

  const now = new Date();
  const etaByStepId = new Map();

  for (const res of resources) {
    const resSteps = steps.filter((s) => s.assigned_resource_id === res.id);
    const calculated = calculateResourceQueueETAs(resSteps, res, now);
    for (const c of calculated) {
      etaByStepId.set(c.id, {
        queue_position: c.queue_position,
        eta_minutes: c.eta_minutes
      });
    }
  }

  const enrichedSteps = steps.map((s) => {
    const etaInfo = etaByStepId.get(s.id) || { queue_position: null, eta_minutes: null };
    const refTime = new Date(s.queued_at || s.checked_in_at).getTime();
    const wait_minutes = Math.max(0, Math.floor((now.getTime() - refTime) / 60000));
    return {
      ...s,
      queue_position: etaInfo.queue_position,
      eta_minutes: etaInfo.eta_minutes,
      wait_minutes,
      is_escalated: wait_minutes >= 60 && s.urgency_level !== 'URGENT'
    };
  });

  return { resources, steps: enrichedSteps, generatedAt: now.toISOString() };
}

module.exports = {
  getResourceLoadsMap,
  refreshAllPriorityScores,
  rerouteFromOfflineResource,
  unlockDependentSteps,
  getLiveQueueSnapshot,
  classifyArrivalStatus
};
