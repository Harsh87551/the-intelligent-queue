const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

function generateProjectPDF(outputStreamOrPath) {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 50, bottom: 50, left: 50, right: 50 },
    info: {
      Title: 'The Intelligent Queue - Full-Stack Project Documentation',
      Author: 'Founding Engineer — Healthcare Operations Platform',
      Subject: 'Architecture, Modules, Business Logic, API & Reflection'
    }
  });

  if (typeof outputStreamOrPath === 'string') {
    doc.pipe(fs.createWriteStream(outputStreamOrPath));
  } else {
    doc.pipe(outputStreamOrPath);
  }

  const colors = {
    primary: '#0F172A',
    accent: '#0EA5E9',
    emerald: '#059669',
    slate: '#334155',
    muted: '#64748B',
    border: '#CBD5E1',
    bgLight: '#F8FAFC'
  };

  const addSectionHeader = (num, title) => {
    if (doc.y > 680) doc.addPage();
    doc.moveDown(0.8);
    doc
      .font('Helvetica-Bold')
      .fontSize(9)
      .fillColor(colors.accent)
      .text(num.toUpperCase());
    doc
      .font('Helvetica-Bold')
      .fontSize(15)
      .fillColor(colors.primary)
      .text(title);
    doc
      .moveTo(50, doc.y + 3)
      .lineTo(545, doc.y + 3)
      .strokeColor(colors.border)
      .lineWidth(1)
      .stroke();
    doc.moveDown(0.6);
  };

  const addSubHeader = (title) => {
    if (doc.y > 710) doc.addPage();
    doc.moveDown(0.4);
    doc.font('Helvetica-Bold').fontSize(11).fillColor(colors.primary).text(title);
    doc.moveDown(0.2);
  };

  const addBody = (text) => {
    doc.font('Helvetica').fontSize(9.5).fillColor(colors.slate).text(text, { lineGap: 3 });
  };

  const addBullet = (lead, text) => {
    if (doc.y > 730) doc.addPage();
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor(colors.primary)
      .text(`• ${lead}: `, { continued: true })
      .font('Helvetica')
      .fillColor(colors.slate)
      .text(text, { lineGap: 2 });
  };

  // --- COVER / TITLE BANNER ---
  doc.rect(0, 0, 595.28, 155).fill(colors.primary);
  doc
    .font('Helvetica-Bold')
    .fontSize(10)
    .fillColor('#38BDF8')
    .text('FULL-STACK ENGINEERING DOCUMENTATION & SOLUTION DESIGN', 50, 42);
  doc
    .font('Helvetica-Bold')
    .fontSize(24)
    .fillColor('#FFFFFF')
    .text('The Intelligent Queue', 50, 62);
  doc
    .font('Helvetica')
    .fontSize(11)
    .fillColor('#CBD5E1')
    .text(
      'Dynamic Patient Flow, Multi-Test Dependency Routing & Real-Time Operations Platform for Diagnostic Centres',
      50,
      94,
      { width: 490 }
    );
  doc
    .font('Helvetica')
    .fontSize(8.5)
    .fillColor('#94A3B8')
    .text('Stack: React + Tailwind CSS (Dark UI, Plus Jakarta Sans) · Node.js + Express · MySQL · JWT + bcryptjs', 50, 130);

  doc.y = 175;

  // --- 01 PROBLEM UNDERSTANDING ---
  addSectionHeader('01 — Problem Understanding', 'Bringing Order to 500 Daily Patients & Unpredictable Arrivals');
  addBody(
    'A busy diagnostic centre handles ~500 patients/day across 12 doctors, 8 diagnostic stations, and 10 test types over a 12-hour window, with ~30% walk-ins. Relying on spreadsheets and paper tokens causes four core failures: opaque patient wait times, manual rescheduling chaos for receptionists, simultaneous idle/overloaded doctors, and lost multi-test patients who do not know where to go next.'
  );

  // --- 02 TECH STACK & SECURITY ---
  addSectionHeader('02 — Technology Stack & Security', 'Production-Oriented Full-Stack Architecture');
  addBullet('Frontend', 'React 18 (Vite), Tailwind CSS with Dark Mode (#090D16 canvas), Plus Jakarta Sans typography, Lucide React icons, and responsive glassmorphic dashboards.');
  addBullet('Backend', 'Node.js + Express.js REST API with modular service layer (queueEngine.js, queueManager.js, pdfGenerator.js).');
  addBullet('Database', 'MySQL (mysql2/promise connection pool) configured via .env (DB_HOST=localhost, DB_PORT=3306, DB_USER=root, DB_NAME=intelligent_queue_db).');
  addBullet('Authentication & Security', 'Stateless JWT (jsonwebtoken, 24h expiry) + bcryptjs password hashing (10 salt rounds) + Role-Based Access Control (ADMIN, RECEPTIONIST, DOCTOR, CLINICAL_STAFF).');
  addBullet('Testing & Reporting', 'Node built-in test runner (node --test) for deterministic verification of priority scoring, fairness, dependencies, and rerouting; PDFKit for downloadable project documentation.');

  // --- 03 CORE BUSINESS LOGIC ---
  addSectionHeader('03 — Core Business Logic', 'Deterministic Priority, Fairness & Multi-Test Routing Engine');
  addSubHeader('A. Dynamic Priority Score & Anti-Starvation Aging');
  addBody(
    'Every queued step receives a transparent priority score: Score = Base Tier + Wait Aging Bonus. Base Tiers: Clinical Urgent (+1000, restricted to authorized clinical staff), On-Time Appointment (+300, within -30m to +15m), Returning from No-Show Hold (+260), Multi-Test Continuation (+210), Walk-In (+100), Late Arrival (+80, >15m late), Early Arrival (+50, >30m early). Every minute waited adds +3 points (capped at +450), guaranteeing a 90-minute walk-in (370 pts) naturally overtakes a newly arrived on-time appointment (300 pts) without ever displacing an emergency (1000+ pts).'
  );

  addSubHeader('B. Multi-Test Dependency DAG');
  addBody(
    'Consultations requiring prior test results (e.g., Blood Test + Ultrasound -> Physician Consultation) store depends_on_step_ids as a JSON array. Dependent consultations start in BLOCKED state and are automatically unlocked, assigned to the least-loaded doctor, and queued the instant all prerequisite tests are marked COMPLETED.'
  );

  addSubHeader('C. Load-Balanced Routing & Live Disruption Handling');
  addBullet('Equipment Failure', 'Marking any station OFFLINE automatically reroutes all QUEUED patients to online backup stations of the same category with the lowest load, and logs an incident.');
  addBullet('Doctor Delay', 'Marking a doctor DELAYED (e.g., +45m) immediately propagates the delay into every queued patient’s ETA.');
  addBullet('No-Show Hold', 'If a called patient does not respond, staff place them on 15-min HOLD, freeing the room immediately for the next patient. On return, they re-enter with +260 priority.');

  // --- 04 DATABASE SCHEMA ---
  addSectionHeader('04 — Database Design', 'Relational MySQL Schema (7 Normalized Tables)');
  addBullet('users', 'Staff accounts with bcryptjs password_hash, role ENUM, and optional linked_resource_id for doctors.');
  addBullet('resources', 'All 12 Doctors and 8 Diagnostic Stations with type, specialty_or_category, room_number, status (ONLINE/OFFLINE/DELAYED), and delay_minutes.');
  addBullet('test_types', '10 diagnostic tests and consultations with default_duration_mins and requires_prerequisite_results flag.');
  addBullet('patients', 'Patient demographics (MRN, full_name, age, gender, phone).');
  addBullet('visits', 'Visit header with unique token_code (e.g., TK-104), visit_type, urgency_level, urgency_authorized_by, scheduled_time, and arrival_status.');
  addBullet('visit_steps', 'Granular workflow steps per visit with depends_on_step_ids (JSON), assigned_resource_id, status (BLOCKED/QUEUED/CALLED/IN_PROGRESS/HOLD/COMPLETED), priority_score, and priority_reason.');
  addBullet('incident_logs', 'Audit trail of check-ins, urgent escalations, equipment reroutes, doctor delays, and fairness escalations.');

  // --- 05 MODULES & FUNCTIONALITIES ---
  addSectionHeader('05 — Modules & Functionalities Built', 'End-to-End Capabilities Across Personas');
  addBullet('1. Auth & RBAC Module', 'JWT login/registration, role-based permissions, and 1-click demo credential switcher for Manager, Receptionist, Doctor, and Clinical Triage.');
  addBullet('2. Command Centre (Live Queue)', 'Real-time prioritized queue board showing token, priority score breakdown, wait time, fairness escalation badges (>60m), check-in modal (walk-in, appointment, multi-test builder), and Scenario Simulator.');
  addBullet('3. Doctor & Station Console', 'Live grid of all 20 resources (8 stations + 12 doctors) with queue load bars, Call Next, Start, Complete (auto-unlocks next test), +15m Procedure Delay, No-Show Hold, and Offline/Delay toggles.');
  addBullet('4. Public Patient Live Tracker', 'Token lookup (/tracker) showing step-by-step progress, blocked vs queued tests, assigned room, live ETA in minutes, and transparent queue reason.');
  addBullet('5. Manager Analytics & Bottlenecks', 'Executive KPIs, resource utilization chart, automatic Bottleneck & Idle Resource Detector, Fairness Escalation monitor, and live Incident Audit Log.');
  addBullet('6. Scenario Simulator', 'One-click buttons to simulate Morning Surge (+8 walk-ins), Equipment Failure (auto-reroute), Doctor 45m Delay, and Demo Reset.');

  // --- 06 API REFERENCE ---
  addSectionHeader('06 — REST API Reference', 'Backend Endpoints (/api)');
  addBullet('POST /api/auth/login & /register', 'Authenticate staff and issue 24h JWT Bearer token.');
  addBullet('GET /api/queue/live', 'Returns live prioritized steps, resources, queue positions, and calculated ETAs.');
  addBullet('GET /api/queue/track/:tokenCode', 'Public endpoint for patient self-service token tracking.');
  addBullet('POST /api/queue/check-in', 'Checks in patient, classifies arrival (EARLY/ON_TIME/LATE/WALK_IN), builds dependency DAG, and load-balances initial steps.');
  addBullet('POST /api/queue/resources/:id/call-next', 'Calls highest-priority queued patient for the resource.');
  addBullet('POST /api/queue/steps/:id/start | /complete | /delay | /hold | /return-hold', 'Lifecycle transitions, unexpected delays, no-show holds, and automatic multi-test unlocking.');
  addBullet('POST /api/queue/visits/:id/urgent', 'Clinical-staff-only escalation to URGENT (+1000 priority).');
  addBullet('PATCH /api/resources/:id/status', 'Toggles ONLINE/OFFLINE/DELAYED with automatic station rerouting.');
  addBullet('GET /api/analytics', 'Manager metrics, bottleneck detection, idle resources, and incident logs.');
  addBullet('POST /api/simulator/surge | /equipment-failure | /doctor-delay | /reset', 'Live operational scenario triggers.');
  addBullet('GET /api/docs/project-report.pdf', 'Streams this complete project documentation PDF.');

  // --- 07 TRADE-OFFS & REFLECTION ---
  addSectionHeader('07 — Trade-Offs, Assumptions & Reflection', 'Engineering Decisions & Scaling Roadmap');
  addBullet('Key Assumptions', 'Clinical urgency is strictly human-authorized (never auto-diagnosed); 12-hour operating window; stations are interchangeable within the same category.');
  addBullet('Hardest Problem', 'Balancing deterministic fairness (preventing walk-in starvation) with multi-test dependency unlocking and real-time rerouting without race conditions.');
  addBullet('Intentionally Left Out', 'SMS/WhatsApp gateway integration, billing/insurance claims, and HL7/FHIR lab analyzer integration (focused on core queue & operational intelligence).');
  addBullet('Where It Could Fail', 'If all backup stations in a category go offline simultaneously, patients remain queued awaiting manual intervention; currently uses polling (5s) rather than WebSockets.');
  addBullet('With Another Week', 'Add WebSocket/SSE push updates, predictive ML wait-time estimation from historical procedure durations, and SMS notifications.');
  addBullet('Scaling to 5,000 Patients/Day (Multi-Location)', 'Partition databases by centre_id, introduce Redis-backed distributed locks and pub/sub for real-time queue state, run stateless worker nodes behind a load balancer, and add cross-branch capacity routing.');

  doc.end();
  return doc;
}

module.exports = { generateProjectPDF };
