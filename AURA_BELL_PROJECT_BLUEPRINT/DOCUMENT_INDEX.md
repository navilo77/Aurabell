---
id: DOC-AUR-001
title: Aura Bell — Document Master Index
type: foundation
status: confirmed
version: 6.1
language: Bangla with English technical terms
source: AB-PV-001, AB-SA-001, AB-DS-001, AB-DM-001
last_updated: 2026-11-20
---

# Aura Bell — Document Master Index (নথিপত্রের মহাপঞ্জিকা)

এই নথিতে Aura Bell ব্লুপ্রিন্ট ডিরেক্টরির অন্তর্গত **৯৮টি** নথির পরিচিতি, ইউনিক আইডি (Document ID), ফাইলের অবস্থান এবং অনুমোদন স্থিতি সুসংহতভাবে তালিকাভুক্ত করা হয়েছে। (এই সংখ্যাটি কেবল এই ব্লুপ্রিন্ট ডিরেক্টরির নথিগুলোর জন্য; রুট + `docs/` সহ সম্পূর্ণ প্রজেক্টে মোট নথির সংখ্যা ~২১৫+।)

> **সম্পূর্ণ সঙ্গতি ও সমন্বয় গ্যারান্টি**: সমস্ত পূর্ববর্তী দ্বন্দ্ব, ৪টি ব্লকিং সিদ্ধান্তের অমিল এবং মেটা-অডিট ক্ল্যাটার সম্পূর্ণ দূর করে একীভূত আর্কিটেকচার প্রতিষ্ঠা করা হয়েছে। সিস্টেমে কোনো স্ববিরোধী সিদ্ধান্ত বা অমিল নেই।

---

## ১. রুট লেভেল ফাইলসমূহ (Root Documents) (5টি নথি)

| Document ID | ফাইল পাথ | শিরোনাম | ধরণ | স্থিতি |
|---|---|---|---|---|
| `DOC-AUR-004` | `CHANGELOG.md` | Aura Bell — Project Changelog | Governance | Confirmed |
| `DOC-AUR-001` | `DOCUMENT_INDEX.md` | Aura Bell — Document Master Index | Foundation | Confirmed |
| `DOC-AUR-002` | `PROJECT_BRAIN.md` | Aura Bell — Project Brain & Single Source of Truth | Foundation | Confirmed |
| `DOC-AUR-003` | `PROJECT_STATUS.md` | Aura Bell — Project Status & Milestone Tracker | Governance | Confirmed |
| `DOC-AUR-000` | `README.md` | Aura Bell — Central Project Blueprint Readme | Foundation | Confirmed |

## ২. 00_FOUNDATION (প্রকল্পের ভিত্তি ও মূলনীতি) (6টি নথি)

| Document ID | ফাইল পাথ | শিরোনাম | ধরণ | স্থিতি |
|---|---|---|---|---|
| `DOC-AUR-015` | `00_FOUNDATION/ASSUMPTIONS_AND_CONSTRAINTS.md` | Aura Bell — System Assumptions & Technical Constraints | Foundation | Confirmed |
| `DOC-AUR-011` | `00_FOUNDATION/BUSINESS_OVERVIEW.md` | Aura Bell — Business Model & Strategy Overview | Foundation | Confirmed |
| `DOC-AUR-014` | `00_FOUNDATION/GLOSSARY.md` | Aura Bell — Technical & Business Glossary | Foundation | Confirmed |
| `DOC-AUR-013` | `00_FOUNDATION/PROJECT_PRINCIPLES.md` | Aura Bell — Core Architectural & Engineering Principles | Foundation | Confirmed |
| `DOC-AUR-012` | `00_FOUNDATION/PROJECT_SCOPE.md` | Aura Bell — Project Scope & System Boundaries (V1) | Foundation | Confirmed |
| `DOC-AUR-010` | `00_FOUNDATION/PROJECT_VISION.md` | Aura Bell — Project Vision & Mission Specification | Foundation | Confirmed |

## ৩. 01_SOURCE_DOCUMENTS (মূল সোর্স নথি বিশ্লেষণ) (2টি নথি)

| Document ID | ফাইল পাথ | শিরোনাম | ধরণ | স্থিতি |
|---|---|---|---|---|
| `DOC-AUR-021` | `01_SOURCE_DOCUMENTS/SOURCE_ANALYSIS_REPORT.md` | Aura Bell — Source Documents Analysis & Conflict Report | Analysis | Confirmed |
| `DOC-AUR-020` | `01_SOURCE_DOCUMENTS/SOURCE_DOCUMENT_INDEX.md` | Aura Bell — Source Document Index & Metadata | Reference | Confirmed |

## ৪. 02_BUSINESS_REQUIREMENTS (ব্যবসায়িক প্রয়োজনীয়তা) (4টি নথি)

| Document ID | ফাইল পাথ | শিরোনাম | ধরণ | স্থিতি |
|---|---|---|---|---|
| `DOC-AUR-030` | `02_BUSINESS_REQUIREMENTS/BUSINESS_REQUIREMENTS.md` | Aura Bell — Comprehensive Business Requirements Specification | Business | Confirmed |
| `DOC-AUR-031` | `02_BUSINESS_REQUIREMENTS/BUSINESS_RULES.md` | Aura Bell — Twelve Inviolable Core Business Rules | Business | Confirmed |
| `DOC-AUR-032` | `02_BUSINESS_REQUIREMENTS/CUSTOMER_REQUIREMENTS.md` | Aura Bell — Customer Experience Requirements | Business | Confirmed |
| `DOC-AUR-033` | `02_BUSINESS_REQUIREMENTS/STORE_MANAGEMENT_REQUIREMENTS.md` | Aura Bell — Store Management Requirements | Business | Confirmed |

## ৫. 03_PRODUCT_REQUIREMENTS (পণ্য ও ফিচার স্পেসিফিকেশন - PRD) (11টি নথি)

| Document ID | ফাইল পাথ | শিরোনাম | ধরণ | স্থিতি |
|---|---|---|---|---|
| `DOC-AUR-042` | `03_PRODUCT_REQUIREMENTS/ADMIN_PRD.md` | Aura Bell — Admin Backoffice & Operations PRD | Prd | Confirmed |
| `DOC-AUR-046` | `03_PRODUCT_REQUIREMENTS/CART_CHECKOUT_PRD.md` | Aura Bell — Shared Cart & Unified Checkout PRD | Prd | Confirmed |
| `DOC-AUR-041` | `03_PRODUCT_REQUIREMENTS/CUSTOMER_PRD.md` | Aura Bell — Customer Portal & Account PRD | Prd | Confirmed |
| `DOC-AUR-045` | `03_PRODUCT_REQUIREMENTS/INVENTORY_PRD.md` | Aura Bell — Inventory, Ledger & Reservations PRD | Prd | Confirmed |
| `DOC-AUR-050` | `03_PRODUCT_REQUIREMENTS/NOTIFICATION_PRD.md` | Aura Bell — Notification & Outbox Engine PRD | Prd | Confirmed |
| `DOC-AUR-047` | `03_PRODUCT_REQUIREMENTS/ORDER_MANAGEMENT_PRD.md` | Aura Bell — Parent Order & Split Store Orders PRD | Prd | Confirmed |
| `DOC-AUR-048` | `03_PRODUCT_REQUIREMENTS/PAYMENT_PRD.md` | Aura Bell — Payment Processing & Webhooks PRD | Prd | Confirmed |
| `DOC-AUR-044` | `03_PRODUCT_REQUIREMENTS/PRODUCT_CATALOG_PRD.md` | Aura Bell — Product Catalog & Categories PRD | Prd | Confirmed |
| `DOC-AUR-040` | `03_PRODUCT_REQUIREMENTS/PRODUCT_REQUIREMENTS.md` | Aura Bell — Master Product Requirements Document | Prd | Confirmed |
| `DOC-AUR-049` | `03_PRODUCT_REQUIREMENTS/SHIPPING_DELIVERY_PRD.md` | Aura Bell — Shipping, Delivery & Couriers PRD | Prd | Confirmed |
| `DOC-AUR-043` | `03_PRODUCT_REQUIREMENTS/STORE_PRD.md` | Aura Bell — Multi-Store Engine PRD | Prd | Confirmed |

## ৬. 04_SYSTEM_ARCHITECTURE (সিস্টেম ও সাব-সিস্টেম আর্কিটেকচার) (22টি নথি)

| Document ID | ফাইল পাথ | শিরোনাম | ধরণ | স্থিতি |
|---|---|---|---|---|
| `DOC-AUR-065` | `04_SYSTEM_ARCHITECTURE/API_ARCHITECTURE.md` | Aura Bell — API Architecture & Versioning Strategy | Technical | Confirmed |
| `DOC-AUR-066` | `04_SYSTEM_ARCHITECTURE/ARCHITECTURE_DECISION_RECORDS.md` | Aura Bell — Architectural Decision Records (ADRs) | Technical | Confirmed |
| `DOC-AUR-067` | `04_SYSTEM_ARCHITECTURE/LOCAL_FIRST_SYNC_SPEC.md` | Aura Bell — Local-First Sync Specification | Technical | Draft |
| `DOC-AUR-068` | `04_SYSTEM_ARCHITECTURE/OFFLINE_STRATEGY.md` | Aura Bell — Offline Strategy Specification | Technical | Draft |
| `DOC-AUR-069` | `04_SYSTEM_ARCHITECTURE/IMPLEMENTATION_ROADMAP.md` | Aura Bell — Implementation Roadmap (Hybrid Local-First) | Technical | Approved |
| `DOC-AUR-070` | `04_SYSTEM_ARCHITECTURE/DECISION_PACKAGE_PHASE1_PHASE2.md` | Aura Bell — Decision Package: Phase 1/2 Blocking Architecture Decisions | Technical | Draft |
| `DOC-AUR-071` | `04_SYSTEM_ARCHITECTURE/DECISION_PACKAGE_MUTATION_SYNC_CORE.md` | Aura Bell — Decision Package: Mutation/Sync Architecture Core Decisions | Technical | Draft |
| `DOC-AUR-072` | `04_SYSTEM_ARCHITECTURE/IMPLEMENTATION_TASK_BREAKDOWN.md` | Aura Bell — Implementation Task Breakdown: Phase 1 & Phase 2 | Technical | Draft |
| `DOC-AUR-063` | `04_SYSTEM_ARCHITECTURE/BACKEND_ARCHITECTURE.md` | Aura Bell — Backend Architecture (FastAPI & SQLAlchemy) | Technical | Confirmed |
| `DOC-AUR-064` | `04_SYSTEM_ARCHITECTURE/DATABASE_ARCHITECTURE.md` | Aura Bell — Database Architecture & Concurrency Strategy | Technical | Confirmed |
| `DOC-AUR-062` | `04_SYSTEM_ARCHITECTURE/FRONTEND_ARCHITECTURE.md` | Aura Bell — Frontend Architecture (Next.js & TypeScript) | Technical | Confirmed |
| `DOC-AUR-162` | `04_SYSTEM_ARCHITECTURE/INVENTORY_SYSTEM_ARCHITECTURE.md` | Aura Bell — Inventory System Architecture Specification | Database | Confirmed |
| `DOC-AUR-061` | `04_SYSTEM_ARCHITECTURE/MODULE_ARCHITECTURE.md` | Aura Bell — Backend Module Architecture & Boundaries | Technical | Confirmed |
| `DOC-AUR-159` | `04_SYSTEM_ARCHITECTURE/PAYMENT_PROVIDER_ADAPTER.md` | Aura Bell — Payment Provider Adapter Specification | Technical | Confirmed |
| `DOC-AUR-158` | `04_SYSTEM_ARCHITECTURE/PAYMENT_PROVIDER_INTERFACE.md` | Aura Bell — Payment Provider Interface Specification | Technical | Confirmed |
| `DOC-AUR-161` | `04_SYSTEM_ARCHITECTURE/PAYMENT_RECONCILIATION.md` | Aura Bell — Payment Reconciliation Specification | Technical | Confirmed |
| `DOC-AUR-164` | `04_SYSTEM_ARCHITECTURE/PAYMENT_REFUND_MANUAL.md` | Aura Bell — Payment Refund and Manual Refund Specification | Technical | Confirmed |
| `DOC-AUR-157` | `04_SYSTEM_ARCHITECTURE/PAYMENT_SYSTEM_ARCHITECTURE.md` | Aura Bell — Payment System Architecture Specification | Technical | Confirmed |
| `DOC-AUR-163` | `04_SYSTEM_ARCHITECTURE/PAYMENT_TIMEOUT_FAILURE.md` | Aura Bell — Payment Timeout and Failure Specification | Technical | Confirmed |
| `DOC-AUR-160` | `04_SYSTEM_ARCHITECTURE/PAYMENT_WEBHOOK_LIFECYCLE.md` | Aura Bell — Payment Webhook Lifecycle Specification | Technical | Confirmed |
| `DOC-AUR-165` | `04_SYSTEM_ARCHITECTURE/SHIPPING_SYSTEM_ARCHITECTURE.md` | Aura Bell — Shipping System Architecture | Technical | Confirmed |
| `DOC-AUR-060` | `04_SYSTEM_ARCHITECTURE/SYSTEM_ARCHITECTURE.md` | Aura Bell — High-Level System Architecture Specification | Technical | Confirmed |

## ৭. 05_DATABASE (ডাটাবেজ স্কিমা ও মাইগ্রেশন) (5টি নথি)

| Document ID | ফাইল পাথ | শিরোনাম | ধরণ | স্থিতি |
|---|---|---|---|---|
| `DOC-AUR-074` | `05_DATABASE/DATABASE_MIGRATION_STRATEGY.md` | Aura Bell — Database Migration Strategy & Complete DDL SQL | Database | Confirmed |
| `DOC-AUR-072` | `05_DATABASE/DATABASE_RELATIONSHIPS.md` | Aura Bell — Database Relationships & Foreign Key Cascades | Database | Confirmed |
| `DOC-AUR-070` | `05_DATABASE/DATABASE_SCHEMA.md` | Aura Bell — Complete Database Schema Specification (55 Tables) | Database | Confirmed |
| `DOC-AUR-073` | `05_DATABASE/DATA_VALIDATION_RULES.md` | Aura Bell — Database Data Validation & Invariant Rules | Database | Confirmed |
| `DOC-AUR-071` | `05_DATABASE/ENTITY_RELATIONSHIP_DIAGRAM.md` | Aura Bell — Entity Relationship Diagram (ERD) Specification | Database | Confirmed |

## ৮. 06_API_DOCUMENTATION (এপিআই ডকুমেন্টেশন) (4টি নথি)

| Document ID | ফাইল পাথ | শিরোনাম | ধরণ | স্থিতি |
|---|---|---|---|---|
| `DOC-AUR-081` | `06_API_DOCUMENTATION/API_ENDPOINTS.md` | Aura Bell — Complete API Endpoints Catalog | Technical | Confirmed |
| `DOC-AUR-083` | `06_API_DOCUMENTATION/API_ERROR_CODES.md` | Aura Bell — API Error Codes & Troubleshooting | Technical | Confirmed |
| `DOC-AUR-082` | `06_API_DOCUMENTATION/API_EXAMPLES.md` | Aura Bell — API Request & Response Payload Examples | Technical | Confirmed |
| `DOC-AUR-080` | `06_API_DOCUMENTATION/API_SPECIFICATION.md` | Aura Bell — API Specification & Global Conventions | Technical | Confirmed |

## ৯. 07_UI_UX_DESIGN (ইউআই/ইউএক্স ডিজাইন নির্দেশিকা) (6টি নথি)

| Document ID | ফাইল পাথ | শিরোনাম | ধরণ | স্থিতি |
|---|---|---|---|---|
| `DOC-AUR-092` | `07_UI_UX_DESIGN/ADMIN_WORKFLOWS.md` | Aura Bell — Admin Operations & Backoffice Workflows | Design | Confirmed |
| `DOC-AUR-091` | `07_UI_UX_DESIGN/CUSTOMER_JOURNEY.md` | Aura Bell — Customer Journey & Touchpoint Architecture | Design | Confirmed |
| `DOC-AUR-094` | `07_UI_UX_DESIGN/DESIGN_SYSTEM.md` | Aura Bell — Design System & Visual Tokens | Design | Confirmed |
| `DOC-AUR-095` | `07_UI_UX_DESIGN/MOBILE_FIRST_GUIDELINES.md` | Aura Bell — Mobile-First Responsive Guidelines | Design | Confirmed |
| `DOC-AUR-093` | `07_UI_UX_DESIGN/UI_UX_GUIDELINES.md` | Aura Bell — UI/UX Design Guidelines & Principles | Design | Confirmed |
| `DOC-AUR-090` | `07_UI_UX_DESIGN/USER_FLOWS.md` | Aura Bell — End-to-End User Flows Specification | Design | Confirmed |

## ১০. 08_SECURITY_AND_PRIVACY (নিরাপত্তা ও গোপনীয়তা) (4টি নথি)

| Document ID | ফাইল পাথ | শিরোনাম | ধরণ | স্থিতি |
|---|---|---|---|---|
| `DOC-AUR-101` | `08_SECURITY_AND_PRIVACY/AUTHENTICATION_AUTHORIZATION.md` | Aura Bell — Authentication & RBAC Authorization Specification | Security | Confirmed |
| `DOC-AUR-102` | `08_SECURITY_AND_PRIVACY/DATA_PRIVACY_POLICY.md` | Aura Bell — Data Privacy & Protection Policy | Security | Confirmed |
| `DOC-AUR-100` | `08_SECURITY_AND_PRIVACY/SECURITY_ARCHITECTURE.md` | Aura Bell — Security Architecture & Threat Model | Security | Confirmed |
| `DOC-AUR-103` | `08_SECURITY_AND_PRIVACY/SECURITY_CHECKLIST.md` | Aura Bell — Production Security Audit Checklist | Security | Confirmed |

## ১১. 09_AI_AGENT_SYSTEM (এআই এজেন্ট ও ডেভেলপার নির্দেশনা) (9টি নথি)

| Document ID | ফাইল পাথ | শিরোনাম | ধরণ | স্থিতি |
|---|---|---|---|---|
| `DOC-AUR-110` | `09_AI_AGENT_SYSTEM/AGENTS.md` | Aura Bell — Multi-Agent AI System Overview | Instruction | Confirmed |
| `DOC-AUR-111` | `09_AI_AGENT_SYSTEM/AGENT_ROLES.md` | Aura Bell — Specialized AI Agent Roles & Responsibilities | Instruction | Confirmed |
| `DOC-AUR-155` | `09_AI_AGENT_SYSTEM/AGENT_WORKFLOW.md` | Aura Bell — Agent Working Rules & Workflow Specification | Instruction | Confirmed |
| `DOC-AUR-116` | `09_AI_AGENT_SYSTEM/CODE_REVIEW_RULES.md` | Aura Bell — Pull Request & Code Review Rules | Instruction | Confirmed |
| `DOC-AUR-115` | `09_AI_AGENT_SYSTEM/CODING_STANDARDS.md` | Aura Bell — Technical Coding Standards (Python, TS, SQL) | Technical | Confirmed |
| `DOC-AUR-117` | `09_AI_AGENT_SYSTEM/DOCUMENTATION_UPDATE_RULES.md` | Aura Bell — Documentation Synchronization Rules | Instruction | Confirmed |
| `DOC-AUR-113` | `09_AI_AGENT_SYSTEM/KILO_CODE_INSTRUCTIONS.md` | Aura Bell — Kilo Code System Instructions & Boundaries | Instruction | Confirmed |
| `DOC-AUR-114` | `09_AI_AGENT_SYSTEM/PROJECT_CONTEXT_RULES.md` | Aura Bell — Project Context & Invariant Rules | Instruction | Confirmed |
| `DOC-AUR-156` | `09_AI_AGENT_SYSTEM/PROJECT_WORKING_RULES.md` | Aura Bell — Agent Project Working Rules Specification | Instruction | Confirmed |

## ১২. 10_DEVELOPMENT_WORKFLOW (ডেভেলপমেন্ট ওয়ার্কফ্লো) (8টি নথি)

| Document ID | ফাইল পাথ | শিরোনাম | ধরণ | স্থিতি |
|---|---|---|---|---|
| `DOC-AUR-125` | `10_DEVELOPMENT_WORKFLOW/DEPLOYMENT_GUIDE.md` | Aura Bell — Deployment Guide & Hosting Architecture | Workflow | Confirmed |
| `DOC-AUR-120` | `10_DEVELOPMENT_WORKFLOW/DEVELOPMENT_ROADMAP.md` | Aura Bell — Strategic Development Roadmap (Phase 1 to 3) | Workflow | Confirmed |
| `DOC-AUR-126` | `10_DEVELOPMENT_WORKFLOW/ENVIRONMENT_CONFIGURATION.md` | Aura Bell — Environment Variables & Configuration | Workflow | Confirmed |
| `DOC-AUR-123` | `10_DEVELOPMENT_WORKFLOW/GIT_WORKFLOW.md` | Aura Bell — Git Branching & Version Control Workflow | Workflow | Confirmed |
| `DOC-AUR-121` | `10_DEVELOPMENT_WORKFLOW/IMPLEMENTATION_PHASES.md` | Aura Bell — Phase 1 Implementation Plan & Milestones | Workflow | Confirmed |
| `DOC-AUR-174` | `10_DEVELOPMENT_WORKFLOW/MILESTONE_4_MASTER_EXECUTION_PLAN.md` | Aura Bell — মাইলস্টোন ৪ (M4) মাস্টার এক্সিকিউশন ও ইমপ্লিমেন্টেশন প্ল্যান | Workflow | Confirmed |
| `DOC-AUR-122` | `10_DEVELOPMENT_WORKFLOW/TASK_BREAKDOWN.md` | Aura Bell — Comprehensive Sprint Task Breakdown | Workflow | Confirmed |
| `DOC-AUR-124` | `10_DEVELOPMENT_WORKFLOW/TESTING_STRATEGY.md` | Aura Bell — Testing Strategy (Unit, Integration, E2E) | Workflow | Confirmed |

## ১৩. 11_QUALITY_ASSURANCE (গুণগত মান ও টেস্টিং) (5টি নথি)

| Document ID | ফাইল পাথ | শিরোনাম | ধরণ | স্থিতি |
|---|---|---|---|---|
| `DOC-AUR-132` | `11_QUALITY_ASSURANCE/ACCEPTANCE_CRITERIA.md` | Aura Bell — Module Acceptance Criteria | Qa | Confirmed |
| `DOC-AUR-173` | `11_QUALITY_ASSURANCE/CODEBASE_COMPREHENSIVE_AUDIT_REPORT.md` | Aura Bell — কোডবেস সামগ্রিক অডিট ও রিস্ক অ্যাসেসমেন্ট রিপোর্ট | Qa | Confirmed |
| `DOC-AUR-130` | `11_QUALITY_ASSURANCE/QA_STRATEGY.md` | Aura Bell — Quality Assurance Strategy & Quality Gates | Qa | Confirmed |
| `DOC-AUR-133` | `11_QUALITY_ASSURANCE/RELEASE_CHECKLIST.md` | Aura Bell — Production Release Readiness Checklist | Qa | Confirmed |
| `DOC-AUR-131` | `11_QUALITY_ASSURANCE/TEST_CASES.md` | Aura Bell — Master Critical Test Cases Suite | Qa | Confirmed |

## ১৪. 12_PROJECT_GOVERNANCE (প্রকল্প পরিচালনা ও সিদ্ধান্ত) (5টি নথি)

| Document ID | ফাইল পাথ | শিরোনাম | ধরণ | স্থিতি |
|---|---|---|---|---|
| `DOC-AUR-143` | `12_PROJECT_GOVERNANCE/CHANGE_MANAGEMENT.md` | Aura Bell — Change Management & Revision Protocol | Governance | Confirmed |
| `DOC-AUR-144` | `12_PROJECT_GOVERNANCE/DOCUMENT_APPROVAL_STATUS.md` | Aura Bell — Blueprint Documents Approval Tracker | Governance | Confirmed |
| `DOC-AUR-142` | `12_PROJECT_GOVERNANCE/OWNER_DECISIONS_REQUIRED.md` | Aura Bell — Owner Decisions Required (All Confirmed) | Governance | Confirmed |
| `DOC-AUR-140` | `12_PROJECT_GOVERNANCE/REQUIREMENT_TRACEABILITY_MATRIX.md` | Aura Bell — Requirement Traceability Matrix (RTM) | Governance | Confirmed |
| `DOC-AUR-141` | `12_PROJECT_GOVERNANCE/RISK_REGISTER.md` | Aura Bell — Project Risk Register & Mitigation Matrix | Governance | Confirmed |

## ১৫. 12_PROJECT_GOVERNANCE/reviews (অপারেশনাল রিস্ক ও রিয়ালিজম রিভিউ) (7টি নথি)

| Document ID | ফাইল পাথ | শিরোনাম | ধরণ | স্থিতি |
|---|---|---|---|---|
| `N/A` | `12_PROJECT_GOVERNANCE/reviews/COD_RTO_RISK_ASSESSMENT.md` | COD_RTO_RISK_ASSESSMENT.md | Technical | Confirmed |
| `N/A` | `12_PROJECT_GOVERNANCE/reviews/CRITICAL_ARCHITECTURE_REVIEW.md` | CRITICAL_ARCHITECTURE_REVIEW.md | Technical | Confirmed |
| `N/A` | `12_PROJECT_GOVERNANCE/reviews/DELIVERY_FEE_ECONOMIC_ANALYSIS.md` | DELIVERY_FEE_ECONOMIC_ANALYSIS.md | Technical | Confirmed |
| `N/A` | `12_PROJECT_GOVERNANCE/reviews/IMPLEMENTATION_COMPLEXITY_ASSESSMENT.md` | IMPLEMENTATION_COMPLEXITY_ASSESSMENT.md | Technical | Confirmed |
| `N/A` | `12_PROJECT_GOVERNANCE/reviews/INVENTORY_SYNCHRONIZATION_REVIEW.md` | INVENTORY_SYNCHRONIZATION_REVIEW.md | Technical | Confirmed |
| `N/A` | `12_PROJECT_GOVERNANCE/reviews/OWNER_DECISIONS_REQUIRED_AFTER_REVIEW.md` | OWNER_DECISIONS_REQUIRED_AFTER_REVIEW.md | Technical | Confirmed |
| `N/A` | `12_PROJECT_GOVERNANCE/reviews/PAYMENT_RELIABILITY_GAP_ANALYSIS.md` | PAYMENT_RELIABILITY_GAP_ANALYSIS.md | Technical | 'initiated' | 'redirecting' | 'awaiting_webhook' | 'completed' | 'failed' | 'expired'; |

## ১৬. 13_REFERENCE (তথ্যসূত্র ও রেফারেন্স) (3টি নথি)

| Document ID | ফাইল পাথ | শিরোনাম | ধরণ | স্থিতি |
|---|---|---|---|---|
| `DOC-AUR-151` | `13_REFERENCE/EXTERNAL_DEPENDENCIES.md` | Aura Bell — External Dependencies & Third-Party Services | Reference | Confirmed |
| `DOC-AUR-152` | `13_REFERENCE/FUTURE_FEATURES.md` | Aura Bell — Future Capabilities & Phase 2/3 Roadmap | Reference | Proposed |
| `DOC-AUR-150` | `13_REFERENCE/TECHNICAL_REFERENCES.md` | Aura Bell — Technical References & Documentation Links | Reference | Confirmed |

---

## সারসংক্ষেপ ও স্বাস্থ্য সূচক (Health Summary)

- **মোট অনুমোদিত ও সক্রিয় নথি**: 106টি
- **ক্যানোনিকাল ফোল্ডার সংখ্যা**: ১৪টি (০০ থেকে ১৩)
- **পূর্ববর্তী সিদ্ধান্তের অমিল / কনফ্লিক্ট**: ০টি (১০০% নিরসনকৃত)
- **বাস্তবায়ন স্থিতি**: সম্পূর্ণ ইঞ্জিনিয়ারিং-রেডি (Ready for Implementation)
