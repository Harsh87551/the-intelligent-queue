const bcrypt = require('bcryptjs');
const { initDatabase, getPool } = require('../config/db');
const { computePriorityScore } = require('../services/queueEngine');

async function seedDatabase() {
  const pool = await initDatabase();

  // Disable FK checks temporarily for clean reset
  await pool.query('SET FOREIGN_KEY_CHECKS = 0');
  await pool.query('TRUNCATE TABLE incident_logs');
  await pool.query('TRUNCATE TABLE visit_steps');
  await pool.query('TRUNCATE TABLE visits');
  await pool.query('TRUNCATE TABLE patients');
  await pool.query('TRUNCATE TABLE test_types');
  await pool.query('TRUNCATE TABLE resources');
  await pool.query('TRUNCATE TABLE users');
  await pool.query('SET FOREIGN_KEY_CHECKS = 1');

  // 1. Seed 12 Doctors & 8 Diagnostic Stations (20 resources total)
  const resources = [
    // 8 Diagnostic Stations
    ['ST-BLD-1', 'Phlebotomy Bay 1', 'STATION', 'Pathology', 'Lab-101', 'ONLINE', 0],
    ['ST-BLD-2', 'Phlebotomy Bay 2', 'STATION', 'Pathology', 'Lab-102', 'ONLINE', 0],
    ['ST-USG-1', 'Ultrasound Suite A', 'STATION', 'Ultrasound', 'Img-201', 'ONLINE', 0],
    ['ST-USG-2', 'Ultrasound Suite B', 'STATION', 'Ultrasound', 'Img-202', 'ONLINE', 0],
    ['ST-XRY-1', 'Digital X-Ray Room', 'STATION', 'Radiology', 'Img-203', 'ONLINE', 0],
    ['ST-MRI-1', 'MRI Scanner 3T', 'STATION', 'Radiology', 'Img-204', 'ONLINE', 0],
    ['ST-ECG-1', 'ECG & Echo Bay', 'STATION', 'Cardiology', 'Card-105', 'ONLINE', 0],
    ['ST-CT-1', 'CT Scan Suite', 'STATION', 'Radiology', 'Img-205', 'ONLINE', 0],
    // 12 Doctors
    ['DR-01', 'Dr. Arjun Sharma', 'DOCTOR', 'General', 'Rm-301', 'ONLINE', 0],
    ['DR-02', 'Dr. Meera Nair', 'DOCTOR', 'General', 'Rm-302', 'ONLINE', 0],
    ['DR-03', 'Dr. Rajesh Kulkarni', 'DOCTOR', 'Cardiology', 'Rm-303', 'ONLINE', 0],
    ['DR-04', 'Dr. Priya Iyer', 'DOCTOR', 'Radiology', 'Rm-304', 'ONLINE', 0],
    ['DR-05', 'Dr. Vikram Sethi', 'DOCTOR', 'General', 'Rm-305', 'ONLINE', 0],
    ['DR-06', 'Dr. Sunita Deshmukh', 'DOCTOR', 'Cardiology', 'Rm-306', 'ONLINE', 0],
    ['DR-07', 'Dr. Amitabh Roy', 'DOCTOR', 'Pathology', 'Rm-307', 'ONLINE', 0],
    ['DR-08', 'Dr. Neha Kapoor', 'DOCTOR', 'General', 'Rm-308', 'ONLINE', 0],
    ['DR-09', 'Dr. Sanjay Menon', 'DOCTOR', 'Ultrasound', 'Rm-309', 'ONLINE', 0],
    ['DR-10', 'Dr. Pooja Joshi', 'DOCTOR', 'General', 'Rm-310', 'ONLINE', 0],
    ['DR-11', 'Dr. Harish Verma', 'DOCTOR', 'Cardiology', 'Rm-311', 'ONLINE', 0],
    ['DR-12', 'Dr. Ananya Bose', 'DOCTOR', 'General', 'Rm-312', 'ONLINE', 0]
  ];

  for (const r of resources) {
    await pool.query(
      'INSERT INTO resources (code, name, type, specialty_or_category, room_number, status, delay_minutes) VALUES (?, ?, ?, ?, ?, ?, ?)',
      r
    );
  }

  // 2. Seed Users (password: password123)
  const passwordHash = await bcrypt.hash('password123', 10);
  const users = [
    ['Dr. Kavita Rao (Centre Manager)', 'manager@iqcentre.com', passwordHash, 'ADMIN', null],
    ['Anjali Verma (Receptionist)', 'reception@iqcentre.com', passwordHash, 'RECEPTIONIST', null],
    ['Dr. Arjun Sharma', 'doctor@iqcentre.com', passwordHash, 'DOCTOR', 9],
    ['Nurse Ritu Singh (Clinical Triage)', 'triage@iqcentre.com', passwordHash, 'CLINICAL_STAFF', null]
  ];

  for (const u of users) {
    await pool.query(
      'INSERT INTO users (name, email, password_hash, role, linked_resource_id) VALUES (?, ?, ?, ?, ?)',
      u
    );
  }

  // 3. Seed 10 Test Types
  const testTypes = [
    ['CBC', 'Complete Blood Count (CBC)', 'Pathology', 'STATION', 10, false],
    ['LIPID', 'Lipid & Metabolic Panel', 'Pathology', 'STATION', 12, false],
    ['USG-ABD', 'Abdominal Ultrasound', 'Ultrasound', 'STATION', 20, false],
    ['USG-PEL', 'Pelvic Ultrasound', 'Ultrasound', 'STATION', 20, false],
    ['XRAY', 'Chest X-Ray (PA View)', 'Radiology', 'STATION', 10, false],
    ['MRI-BR', 'MRI Brain Scan', 'Radiology', 'STATION', 35, false],
    ['CT-CH', 'CT Chest Scan', 'Radiology', 'STATION', 25, false],
    ['ECG', '12-Lead ECG & Echo', 'Cardiology', 'STATION', 15, false],
    ['CONS-GEN', 'General Physician Consultation', 'General', 'DOCTOR', 15, true],
    ['CONS-CAR', 'Cardiology Specialist Consultation', 'Cardiology', 'DOCTOR', 20, true]
  ];

  for (const tt of testTypes) {
    await pool.query(
      'INSERT INTO test_types (code, name, category, resource_type, default_duration_mins, requires_prerequisite_results) VALUES (?, ?, ?, ?, ?, ?)',
      tt
    );
  }

  // 4. Seed Realistic Sample Patients & Scenarios
  const now = new Date();
  const minsAgo = (m) => new Date(now.getTime() - m * 60000);
  const minsFromNow = (m) => new Date(now.getTime() + m * 60000);

  const sampleCases = [
    {
      mrn: 'MRN-10001',
      name: 'Ramesh Patel',
      age: 58,
      gender: 'M',
      phone: '9820112233',
      token: 'TK-101',
      visitType: 'WALK_IN',
      urgency: 'NORMAL',
      arrivalStatus: 'WALK_IN',
      waitMins: 85, // Anti-starvation escalation demo!
      testId: 3, // USG-ABD
      resourceId: 3, // ST-USG-1
      status: 'QUEUED'
    },
    {
      mrn: 'MRN-10002',
      name: 'Sunita Deshpande',
      age: 44,
      gender: 'F',
      phone: '9820112244',
      token: 'TK-102',
      visitType: 'WALK_IN',
      urgency: 'URGENT',
      authorizedBy: 'Nurse Ritu Singh',
      arrivalStatus: 'WALK_IN',
      waitMins: 8,
      testId: 8, // ECG
      resourceId: 7, // ST-ECG-1
      status: 'QUEUED'
    },
    {
      mrn: 'MRN-10003',
      name: 'Aditya Malhotra',
      age: 34,
      gender: 'M',
      phone: '9820112255',
      token: 'TK-103',
      visitType: 'APPOINTMENT',
      urgency: 'NORMAL',
      scheduledTime: minsAgo(5),
      arrivalStatus: 'ON_TIME',
      waitMins: 12,
      testId: 1, // CBC
      resourceId: 1, // ST-BLD-1
      status: 'IN_PROGRESS'
    },
    {
      mrn: 'MRN-10005',
      name: 'Deepak Chawla',
      age: 62,
      gender: 'M',
      phone: '9820112266',
      token: 'TK-105',
      visitType: 'APPOINTMENT',
      urgency: 'NORMAL',
      scheduledTime: minsFromNow(115), // 2 hrs early!
      arrivalStatus: 'EARLY',
      waitMins: 10,
      testId: 5, // XRAY
      resourceId: 5, // ST-XRY-1
      status: 'QUEUED'
    },
    {
      mrn: 'MRN-10006',
      name: 'Nandini Rao',
      age: 29,
      gender: 'F',
      phone: '9820112277',
      token: 'TK-106',
      visitType: 'APPOINTMENT',
      urgency: 'NORMAL',
      scheduledTime: minsAgo(45), // 45m late!
      arrivalStatus: 'LATE',
      waitMins: 5,
      testId: 3, // USG-ABD
      resourceId: 3, // ST-USG-1
      status: 'QUEUED'
    },
    {
      mrn: 'MRN-10007',
      name: 'Suresh Menon',
      age: 51,
      gender: 'M',
      phone: '9820112288',
      token: 'TK-107',
      visitType: 'APPOINTMENT',
      urgency: 'NORMAL',
      scheduledTime: minsAgo(15),
      arrivalStatus: 'ON_TIME',
      waitMins: 22,
      testId: 9, // CONS-GEN
      resourceId: 9, // DR-01
      status: 'HOLD' // Missing patient on hold
    },
    {
      mrn: 'MRN-10008',
      name: 'Fatima Khan',
      age: 39,
      gender: 'F',
      phone: '9820112299',
      token: 'TK-108',
      visitType: 'APPOINTMENT',
      urgency: 'NORMAL',
      scheduledTime: minsAgo(2),
      arrivalStatus: 'ON_TIME',
      waitMins: 6,
      testId: 9, // CONS-GEN
      resourceId: 9, // DR-01
      status: 'QUEUED'
    },
    {
      mrn: 'MRN-10009',
      name: 'Arvind Krishnan',
      age: 47,
      gender: 'M',
      phone: '9820112300',
      token: 'TK-109',
      visitType: 'WALK_IN',
      urgency: 'NORMAL',
      arrivalStatus: 'WALK_IN',
      waitMins: 18,
      testId: 6, // MRI-BR
      resourceId: 6, // ST-MRI-1
      status: 'IN_PROGRESS'
    }
  ];

  for (const c of sampleCases) {
    const [pRes] = await pool.query(
      'INSERT INTO patients (mrn, full_name, age, gender, phone) VALUES (?, ?, ?, ?, ?)',
      [c.mrn, c.name, c.age, c.gender, c.phone]
    );
    const checkedIn = minsAgo(c.waitMins);
    const [vRes] = await pool.query(
      `INSERT INTO visits (token_code, patient_id, visit_type, urgency_level, urgency_authorized_by, scheduled_time, checked_in_at, arrival_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        c.token,
        pRes.insertId,
        c.visitType,
        c.urgency,
        c.authorizedBy || null,
        c.scheduledTime || null,
        checkedIn,
        c.arrivalStatus
      ]
    );

    const { score, reason } = computePriorityScore({
      urgencyLevel: c.urgency,
      arrivalStatus: c.arrivalStatus,
      waitMinutes: c.waitMins
    });

    await pool.query(
      `INSERT INTO visit_steps (visit_id, test_type_id, step_order, assigned_resource_id, status, estimated_duration_mins, priority_score, priority_reason, queued_at, started_at, hold_until)
       VALUES (?, ?, 1, ?, ?, 15, ?, ?, ?, ?, ?)`,
      [
        vRes.insertId,
        c.testId,
        c.resourceId,
        c.status,
        score,
        reason,
        checkedIn,
        c.status === 'IN_PROGRESS' ? minsAgo(4) : null,
        c.status === 'HOLD' ? minsFromNow(12) : null
      ]
    );
  }

  // 5. Seed Multi-Test Patient (TK-104): Blood Test COMPLETED -> Ultrasound QUEUED -> Consultation BLOCKED
  const [mpRes] = await pool.query(
    'INSERT INTO patients (mrn, full_name, age, gender, phone) VALUES (?, ?, ?, ?, ?)',
    ['MRN-10004', 'Kavya Sharma', 31, 'F', '9820112204']
  );
  const [mvRes] = await pool.query(
    `INSERT INTO visits (token_code, patient_id, visit_type, urgency_level, checked_in_at, arrival_status, notes)
     VALUES ('TK-104', ?, 'APPOINTMENT', 'NORMAL', ?, 'ON_TIME', 'Multi-test: Blood + Ultrasound -> Consultation')`,
    [mpRes.insertId, minsAgo(25)]
  );
  const [s1] = await pool.query(
    `INSERT INTO visit_steps (visit_id, test_type_id, step_order, assigned_resource_id, status, estimated_duration_mins, priority_score, priority_reason, queued_at, started_at, completed_at)
     VALUES (?, 1, 1, 1, 'COMPLETED', 10, 300, 'On-time Appointment (+300)', ?, ?, ?)`,
    [mvRes.insertId, minsAgo(25), minsAgo(20), minsAgo(10)]
  );
  const [s2] = await pool.query(
    `INSERT INTO visit_steps (visit_id, test_type_id, step_order, assigned_resource_id, status, estimated_duration_mins, priority_score, priority_reason, queued_at)
     VALUES (?, 3, 2, 4, 'QUEUED', 20, 240, 'Multi-test Continuation (+210) · Wait Aging +30 (10m)', ?)`,
    [mvRes.insertId, minsAgo(10)]
  );
  await pool.query(
    `INSERT INTO visit_steps (visit_id, test_type_id, step_order, depends_on_step_ids, assigned_resource_id, status, estimated_duration_mins, priority_score, priority_reason)
     VALUES (?, 9, 3, ?, NULL, 'BLOCKED', 15, 210, 'Waiting for Blood Test & Ultrasound results')`,
    [mvRes.insertId, JSON.stringify([s1.insertId, s2.insertId])]
  );

  // 6. Seed Initial Incident Logs
  await pool.query(
    `INSERT INTO incident_logs (event_type, severity, title, details, actor_name) VALUES
     ('SYSTEM_BOOT', 'INFO', 'Centre Operations Initialized', '12 Doctors & 8 Diagnostic Stations online for 12-hour shift.', 'System'),
     ('FAIRNESS_ESCALATION', 'WARNING', 'Fairness Escalation Triggered for TK-101 (Ramesh Patel)', 'Walk-in waited 85m; aging bonus raised priority score to 355.', 'Queue Engine'),
     ('URGENT_CHECKIN', 'CRITICAL', 'Urgent Cardiology Case Checked In (TK-102)', 'Authorized by Nurse Ritu Singh. Routed to ECG & Echo Bay.', 'Nurse Ritu Singh')`
  );

  console.log('✅ Intelligent Queue database seeded successfully.');
}

if (require.main === module) {
  seedDatabase()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed error:', err);
      process.exit(1);
    });
}

module.exports = { seedDatabase };
