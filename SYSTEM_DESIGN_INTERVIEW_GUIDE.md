# System Design Interview Guide — The Intelligent Queue

A complete MNC-level system design preparation guide tailored to **The Intelligent Queue** (React + Node.js + Express + MySQL + JWT).

---

## 1. 2-Minute Elevator Pitch (How to Introduce This Project)

> *"I built **The Intelligent Queue**, a full-stack healthcare operations platform designed for a busy diagnostic centre serving ~500 patients/day across 12 doctors, 8 diagnostic stations, and 10 test types. Currently, centres rely on paper tokens and spreadsheets, which leads to unpredictable wait times, starving walk-in patients, overloaded vs. idle rooms, and confused multi-test patients.*
>
> *I designed a **deterministic priority & routing engine** backed by a normalized MySQL schema and a Node.js/Express REST API. It solves four core engineering problems: (1) **Anti-starvation fairness** using time-decay aging, (2) **Multi-test dependency DAGs** so consultations automatically unlock only after prerequisite lab/imaging tests finish, (3) **Load-balanced routing & automatic rerouting** when equipment goes offline, and (4) **Transparent real-time ETAs** for patients and bottleneck analytics for managers."*

---

## 2. Requirements Gathering (What Interviewers Expect First)

### Functional Requirements
1. **Patient Check-In & Classification**: Support Walk-ins and Scheduled Appointments (automatically classifying `EARLY`, `ON_TIME`, `LATE`).
2. **Dynamic Priority Queue**: Order patients fairly while honoring clinical `URGENT` cases (authorized strictly by `CLINICAL_STAFF` or `ADMIN`).
3. **Multi-Test Workflows**: Support visits with multiple tests where consultations depend on diagnostic results (`BLOCKED` → `QUEUED`).
4. **Disruption Handling**: Handle equipment failure (auto-reroute queued patients), doctor delays (propagate ETA), unexpected procedure delays, and no-show patients (`HOLD` state).
5. **Role-Based Access & Public Tracking**: JWT + bcryptjs auth for Staff (`ADMIN`, `RECEPTIONIST`, `DOCTOR`, `CLINICAL_STAFF`) + unauthenticated token lookup for patients (`TK-104`).

### Non-Functional Requirements
- **Strong Consistency**: Two doctors/stations must never call the same patient, and a blocked consultation must never unlock prematurely → **ACID transactions in MySQL**.
- **Low Latency**: Queue board & token tracker reads should respond in `<100ms`.
- **Auditability**: Every urgency escalation, equipment failure, and reroute must be logged in `incident_logs`.
- **Explainability**: Every priority score must carry a human-readable `priority_reason` (no "black-box" AI).

---

## 3. High-Level Architecture

```mermaid
flowchart LR
    P["Patients (Token Tracker)"] -->|HTTPS| LB["Load Balancer / Vite Proxy"]
    S["Staff (Manager, Reception, Doctor, Triage)"] -->|HTTPS + JWT| LB
    LB --> API["Node.js / Express REST API"]
    API --> AUTH["JWT & RBAC Middleware"]
    API --> QM["Queue Manager & Priority Engine"]
    QM --> DB[("MySQL (intelligent_queue_db)")]
```

### Why This Architecture?
- **Separation of Pure Logic & DB I/O**:
  - `queueEngine.js` contains **pure, stateless functions** (`computePriorityScore`, `canUnlockStep`, `selectBestResource`, `calculateResourceQueueETAs`) — easy to unit test in `<100ms` without spinning up a database.
  - `queueManager.js` handles **database orchestration** (fetching loads, updating scores, unlocking dependent steps, rerouting).

---

## 4. Database Design & Trade-Offs

### Core Tables (7 Normalized Tables)
1. `users`: Staff credentials (`bcryptjs` hash, `role`, `linked_resource_id`).
2. `resources`: Unified table for both `DOCTOR` (12) and `STATION` (8) with `status` (`ONLINE`, `OFFLINE`, `DELAYED`) and `delay_minutes`.
3. `test_types`: 10 tests/consultations with `default_duration_mins` and `requires_prerequisite_results`.
4. `patients`: Demographics (`mrn`, `full_name`, `age`, `phone`).
5. `visits`: Visit-level metadata (`token_code`, `visit_type`, `urgency_level`, `urgency_authorized_by`, `arrival_status`).
6. `visit_steps`: **The heart of the system** — each test/consultation in a visit is a separate row with `assigned_resource_id`, `status` (`BLOCKED`, `QUEUED`, `CALLED`, `IN_PROGRESS`, `HOLD`, `COMPLETED`), `depends_on_step_ids` (JSON), `priority_score`, and timestamps.
7. `incident_logs`: Immutable operational audit trail.

### Key DB Interview Questions & Answers
- **Q: Why MySQL (SQL) instead of MongoDB (NoSQL)?**
  - Queue state transitions (`CALLED` → `IN_PROGRESS` → `COMPLETED` → unlock dependent step) require **multi-row ACID transactions** and strict foreign-key integrity. Reporting queries (avg wait time, bottleneck load per resource) are naturally relational aggregations.
- **Q: Why store `depends_on_step_ids` as JSON instead of a `step_dependencies` join table?**
  - Trade-off: A visit typically has 1–4 steps. Storing a small JSON array avoids extra joins on every queue snapshot read while keeping the DAG explicit. At 50,000+ patients/day or complex hospital workflows, we can normalize it into a `step_dependencies (step_id, depends_on_step_id)` table.
- **Q: What indexes would you add for production?**
  - Composite index on `visit_steps (assigned_resource_id, status, priority_score DESC, queued_at ASC)` so `call-next` and ETA calculations are `O(log N)` index scans.
  - Index on `visits (token_code)` and `visits (overall_status)`.

---

## 5. Deep Dive: Core Algorithms

### 1. Dynamic Priority & Anti-Starvation Formula
$$\text{Priority Score} = \text{Base Tier Score} + \min(\text{Wait Minutes} \times 3,\; 450)$$

| Tier | Base Score | When Applied |
| :--- | :--- | :--- |
| `URGENT` | `1000` | Authorized by Clinical Staff / Admin |
| `ON_TIME` | `300` | Appointment within `-30m` to `+15m` |
| `RETURNING_HOLD` | `260` | Patient missed call, returned within 15m grace |
| `MULTI_TEST_CONTINUATION` | `210` | Patient already inside centre moving to next step |
| `WALK_IN` | `100` | Walk-in arrival |
| `LATE` | `80` | Appointment `>15m` late |
| `EARLY` | `50` | Appointment `>30m` early |

**Why cap aging at `+450`?**
- A walk-in waiting **90 minutes** gets `100 + 270 = 370`, which **naturally overtakes** a newly arrived on-time appointment (`300`) — solving starvation!
- Even at maximum aging (`100 + 450 = 550`), a routine walk-in **never overtakes** a clinical emergency (`1000`).

### 2. Multi-Test Dependency DAG
- When checking in with `[CBC Blood Test, Ultrasound, Physician Consultation]`:
  - Diagnostic tests (`requires_prerequisite_results = false`) are created as `QUEUED` and load-balanced immediately.
  - Consultation (`requires_prerequisite_results = true`) is created as `BLOCKED` with `depends_on_step_ids = [cbcStepId, usgStepId]`.
  - Whenever any step transitions to `COMPLETED`, `unlockDependentSteps(visitId)` checks if all prerequisite IDs are `COMPLETED`, then atomically unlocks the consultation, assigns the least-loaded doctor, and sets `status = 'QUEUED'`.

### 3. Load-Balanced Routing & Auto-Rerouting
- **Routing**: Among all `ONLINE` resources matching the test category, pick `min(current_queue_load_mins + delay_minutes)`.
- **Equipment Failure**: Marking a station `OFFLINE` triggers `rerouteFromOfflineResource()`, which iterates over its `QUEUED` steps and reassigns each to the least-loaded `ONLINE` backup station of the same category.

---

## 6. Concurrency, Race Conditions & Real-Time Updates

### Race Condition: Two Staff Click "Call Next" Simultaneously
- **Problem**: If Receptionist A and Doctor B both query `LIMIT 1` for the highest-priority `QUEUED` patient at the same millisecond, both could read the same `step_id` and call the same patient twice.
- **Production Solution**:
  1. Wrap `call-next` in a **MySQL Transaction** with **Pessimistic Row Locking**:
     ```sql
     START TRANSACTION;
     SELECT id FROM visit_steps
     WHERE assigned_resource_id = ? AND status = 'QUEUED'
     ORDER BY priority_score DESC, queued_at ASC
     LIMIT 1
     FOR UPDATE SKIP LOCKED;
     UPDATE visit_steps SET status = 'CALLED', called_at = NOW() WHERE id = ?;
     COMMIT;
     ```
  2. Alternatively, use an **optimistic lock** (`UPDATE ... WHERE id = ? AND status = 'QUEUED'` and check `affectedRows === 1`).

### Real-Time Updates: Polling vs. SSE vs. WebSockets
- **Current MVP**: 5-second short polling (`setInterval(fetchLive, 5000)`). Simple, stateless, zero sticky-session issues.
- **Next Evolution**: **Server-Sent Events (SSE)** or **WebSockets (Socket.io)** backed by **Redis Pub/Sub**. Whenever any mutation happens (`check-in`, `complete`, `equipment-failure`), the API publishes an event to Redis, and all connected Node instances push updates to clients in `<50ms`.

---

## 7. Scaling: 500 Patients/Day → 50,000 Patients/Day (Multi-City Chain)

If an MNC interviewer asks: *"How would you scale this to 100 diagnostic centres serving 50,000 patients/day?"*

1. **Multi-Tenancy (`centre_id`)**: Add `centre_id` to `resources`, `visits`, `visit_steps`, and `incident_logs`. Partition/shard MySQL tables by `centre_id` (since queues are geographically isolated per centre!).
2. **Stateless API Tier + Load Balancer**: Run multiple Node.js instances behind NGINX / AWS ALB. JWTs are already stateless!
3. **Read/Write Splitting**:
   - **Primary DB**: Handles `check-in`, `call-next`, `complete`, `reroute`.
   - **Read Replicas**: Serve `GET /api/analytics` and public `GET /api/queue/track/:tokenCode`.
4. **Redis Cache & Sorted Sets (`ZSET`)**:
   - Maintain per-resource queues in Redis `ZSET` (`ZADD queue:centre1:res3 <priority_score> <step_id>`) for sub-millisecond `ZREVRANGE` reads.
   - Cache public token tracker responses for 5–10 seconds to absorb patient refresh spikes.
5. **Background Workers (Kafka / BullMQ)**:
   - Offload aging score recalculation, SMS/WhatsApp notifications ("Your turn is in 10 mins at Room Img-201"), and heavy analytics aggregation to async workers.

---

## 8. Top MNC Interview Questions & Quick Answers

1. **Why not just use FIFO (First-In, First-Out)?**
   - FIFO breaks when you have scheduled appointments, urgent clinical cases, and multi-test patients. Pure priority without aging starves walk-ins. Our hybrid **Priority + Aging** model balances both.
2. **What happens if ALL ultrasound machines go offline?**
   - `selectBestResource` returns `null`. Patients remain in `QUEUED` state on the original station, `strandedCount > 0` logs a `CRITICAL` incident in `incident_logs`, and the Manager Analytics dashboard flags it immediately for manual intervention.
3. **How do you prevent someone from abusing the `URGENT` flag?**
   - Role-Based Access Control (`authorizeRoles('ADMIN', 'CLINICAL_STAFF')`) in Express middleware enforces that receptionists cannot self-authorize `URGENT`, and `urgency_authorized_by` records the exact clinician's name for audit.
4. **How do you test business logic without hitting MySQL?**
   - All scoring, arrival classification, dependency unlocking, load-balancing, and ETA math live in pure functions inside `queueEngine.js`, covered by deterministic unit tests (`node --test`).
5. **What if a patient misses their turn?**
   - Staff mark the called step as `HOLD` (15-min grace window), which immediately frees the room for the next patient so doctor utilization stays high. When the patient returns, `return-hold` re-inserts them with a `+260` base score so they don't wait from scratch.
