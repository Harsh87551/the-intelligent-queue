const express = require('express');
const { getPool } = require('../config/db');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

router.get('/', authenticateToken, async (req, res) => {
  try {
    const pool = getPool();

    const [[summary]] = await pool.query(`
      SELECT
        (SELECT COUNT(*) FROM visits WHERE overall_status = 'ACTIVE') AS active_visits,
        (SELECT COUNT(*) FROM visits WHERE overall_status = 'COMPLETED') AS completed_visits,
        (SELECT COUNT(*) FROM visit_steps WHERE status = 'QUEUED') AS total_queued_steps,
        (SELECT COUNT(*) FROM visit_steps WHERE status = 'BLOCKED') AS blocked_multi_test_steps,
        (SELECT COUNT(*) FROM visit_steps WHERE status = 'HOLD') AS hold_steps,
        (SELECT COUNT(*) FROM visits WHERE urgency_level = 'URGENT' AND overall_status = 'ACTIVE') AS urgent_active,
        (SELECT ROUND(AVG(TIMESTAMPDIFF(MINUTE, queued_at, COALESCE(started_at, NOW()))), 1)
         FROM visit_steps WHERE queued_at IS NOT NULL AND status IN ('QUEUED', 'IN_PROGRESS', 'COMPLETED')) AS avg_wait_mins
    `);

    const [resourceMetrics] = await pool.query(`
      SELECT r.id, r.code, r.name, r.type, r.specialty_or_category, r.room_number, r.status, r.delay_minutes,
        COUNT(CASE WHEN vs.status = 'QUEUED' THEN 1 END) AS queued_count,
        COUNT(CASE WHEN vs.status IN ('CALLED', 'IN_PROGRESS') THEN 1 END) AS active_count,
        COUNT(CASE WHEN vs.status = 'COMPLETED' THEN 1 END) AS completed_count,
        COALESCE(SUM(CASE WHEN vs.status IN ('QUEUED', 'CALLED', 'IN_PROGRESS') THEN vs.estimated_duration_mins + vs.extra_delay_mins ELSE 0 END), 0) AS load_mins
      FROM resources r
      LEFT JOIN visit_steps vs ON vs.assigned_resource_id = r.id
      GROUP BY r.id
      ORDER BY load_mins DESC
    `);

    // Detect bottlenecks & idle resources
    const bottlenecks = resourceMetrics.filter((r) => r.load_mins >= 45 || r.status === 'OFFLINE' || r.status === 'DELAYED');
    const idleResources = resourceMetrics.filter((r) => r.status === 'ONLINE' && r.queued_count === 0 && r.active_count === 0);

    const [escalatedRows] = await pool.query(`
      SELECT vs.id, v.token_code, p.full_name, tt.name AS test_name,
             TIMESTAMPDIFF(MINUTE, vs.queued_at, NOW()) AS wait_minutes
      FROM visit_steps vs
      JOIN visits v ON v.id = vs.visit_id
      JOIN patients p ON p.id = v.patient_id
      JOIN test_types tt ON tt.id = vs.test_type_id
      WHERE vs.status = 'QUEUED' AND v.urgency_level != 'URGENT'
        AND TIMESTAMPDIFF(MINUTE, vs.queued_at, NOW()) >= 60
      ORDER BY wait_minutes DESC
    `);

    const [incidents] = await pool.query(
      'SELECT * FROM incident_logs ORDER BY created_at DESC LIMIT 20'
    );

    res.json({
      summary,
      resourceMetrics,
      bottlenecks,
      idleResources,
      escalatedPatients: escalatedRows,
      incidents
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load analytics', details: err.message });
  }
});

module.exports = router;
