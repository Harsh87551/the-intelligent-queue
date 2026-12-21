# PulseQueue.ai — The Intelligent Queue

Full-stack diagnostic centre operations & intelligent patient queue management platform built with **React + Tailwind CSS (Dark Mode, Plus Jakarta Sans)**, **Node.js + Express**, **MySQL**, **JWT**, and **bcryptjs**.

## Quick Start

### 1. Backend Setup
```bash
cd backend
npm install
npm run seed   # Creates intelligent_queue_db, 7 tables, 12 doctors, 8 stations, 10 tests & sample patients
npm run dev    # Starts API on http://localhost:5001
```

### 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev    # Starts React app on http://localhost:5173
```

### 3. Run Business Rule Tests
```bash
cd backend
npm test
```

### 4. Demo Credentials (Password: `password123`)
- **Centre Manager (`ADMIN`)**: `manager@iqcentre.com`
- **Receptionist (`RECEPTIONIST`)**: `reception@iqcentre.com`
- **Clinical Triage (`CLINICAL_STAFF`)**: `triage@iqcentre.com`
- **Doctor (`DOCTOR`)**: `doctor@iqcentre.com`
- **Patient Self-Tracker (No login)**: Click **Track Token** on login screen and try `TK-104`, `TK-101`, `TK-102`.

### 5. Downloadable Documentation PDF
- Local file: [Intelligent_Queue_Project_Documentation.pdf](./Intelligent_Queue_Project_Documentation.pdf)
- Live API endpoint: `GET /api/docs/project-report.pdf` (or click **Project PDF** in the app header).
