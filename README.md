# Human Resource Management System (HRMS)

A full-stack Enterprise Human Resource Management System built with Next.js, Node.js/Express, MongoDB, and Python AI Services.

## 🚀 Architecture Overview

This monorepo contains:

- **`hrms-front/`**: Next.js (App Router), React, TailwindCSS, Redux Toolkit, and React Query client application.
- **`hrms-back/`**: Node.js, Express, MongoDB/Mongoose backend API with Socket.IO, JWT auth, and RBAC.
- **`hrms-ai/`**: Python FastAPI/Flask AI service for intelligent resume analysis and candidate screening.

---

## 🛠️ Quick Start

### 1. Backend Setup (`hrms-back`)
```bash
cd hrms-back
npm install
npm run dev
```

### 2. Frontend Setup (`hrms-front`)
```bash
cd hrms-front
npm install
npm run dev
```
Access the application at `http://localhost:3000`.

---

## 🔑 Key Features

- **Multi-Role RBAC**: Superadmin, Admin, HR, Manager, and Employee permissions.
- **Attendance Management**: Geofenced clock-in/out, monthly attendance logs, and automated stats.
- **Leave Workflow**: Leave application, approval chains, and balance tracking.
- **Payroll & Compensation**: Salary slips, allowance/deduction structures, and batch processing.
- **Interactive Dashboard**: Real-time metrics, analytics charts, and sticky note widgets.
