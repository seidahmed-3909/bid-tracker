import {
  pgTable,
  serial,
  text,
  integer,
  doublePrecision,
  boolean,
  date,
  timestamp,
} from "drizzle-orm/pg-core";

export const teamMembers = pgTable("team_members", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  role: text("role").notNull(),
  department: text("department").notNull().default("Bid Operations"),
  email: text("email").notNull().unique(),
  avatarUrl: text("avatar_url").notNull(),
  avatarInitials: text("avatar_initials").notNull(),
  colorHex: text("color_hex").notNull().default("#2563EB"),
  weeklyCapacityHours: integer("weekly_capacity_hours").notNull().default(40),
  status: text("status").notNull().default("Active"), // Active | Busy | On Leave
  lastDailyCheckinAt: timestamp("last_daily_checkin_at"),
  dailyStandupNote: text("daily_standup_note"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const bids = pgTable("bids", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  title: text("title").notNull(),
  client: text("client").notNull(),
  sector: text("sector").notNull().default("Public Sector"),
  contractValue: doublePrecision("contract_value").notNull().default(0),
  currency: text("currency").notNull().default("USD"),
  goNoGo: text("go_no_go").notNull().default("Pending"), // Go | No-Go | Conditional | Pending
  stage: text("stage").notNull().default("Qualification"), // Qualification | Drafting | Pricing & Commercial | Red Team Review | Final Sign-Off | Submitted | Won | Lost
  priority: text("priority").notNull().default("Medium"), // Critical | High | Medium | Low
  winProbability: integer("win_probability").notNull().default(50),
  leadId: integer("lead_id").references(() => teamMembers.id, { onDelete: "set null" }),
  startDate: date("start_date", { mode: "string" }).notNull(),
  clarificationDate: date("clarification_date", { mode: "string" }),
  reviewDate: date("review_date", { mode: "string" }),
  submissionDate: date("submission_date", { mode: "string" }).notNull(),
  submittedAt: timestamp("submitted_at"),
  submissionMethod: text("submission_method").notNull().default("e-Procurement Portal"),
  portalUrl: text("portal_url"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const bidTasks = pgTable("bid_tasks", {
  id: serial("id").primaryKey(),
  bidId: integer("bid_id")
    .notNull()
    .references(() => bids.id, { onDelete: "cascade" }),
  assigneeId: integer("assignee_id").references(() => teamMembers.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  phase: text("phase").notNull().default("Technical"), // Qualification | Technical | Commercial | Legal & Compliance | Review & QA | Submission
  description: text("description"),
  status: text("status").notNull().default("Not Started"), // Not Started | In Progress | In Review | Blocked | Completed
  priority: text("priority").notNull().default("Medium"), // Critical | High | Medium | Low
  progress: integer("progress").notNull().default(0), // 0..100
  estimatedHours: doublePrecision("estimated_hours").notNull().default(8),
  loggedHours: doublePrecision("logged_hours").notNull().default(0),
  startDate: date("start_date", { mode: "string" }).notNull(),
  dueDate: date("due_date", { mode: "string" }).notNull(),
  completedAt: timestamp("completed_at"),
  lastDailyUpdate: text("last_daily_update"),
  lastUpdatedAt: timestamp("last_updated_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const readinessItems = pgTable("readiness_items", {
  id: serial("id").primaryKey(),
  bidId: integer("bid_id")
    .notNull()
    .references(() => bids.id, { onDelete: "cascade" }),
  category: text("category").notNull(), // Administrative | Technical | Commercial | Legal & Compliance | Sign-Off
  itemTitle: text("item_title").notNull(),
  description: text("description"),
  isMandatory: boolean("is_mandatory").notNull().default(true),
  status: text("status").notNull().default("Pending"), // Pending | In Progress | Verified | Not Applicable
  isCompleted: boolean("is_completed").notNull().default(false),
  ownerId: integer("owner_id").references(() => teamMembers.id, { onDelete: "set null" }),
  verifiedById: integer("verified_by_id").references(() => teamMembers.id, { onDelete: "set null" }),
  verifiedAt: timestamp("verified_at"),
  evidenceNote: text("evidence_note"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const risksIssues = pgTable("risks_issues", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  bidId: integer("bid_id")
    .notNull()
    .references(() => bids.id, { onDelete: "cascade" }),
  type: text("type").notNull(), // Risk | Issue | Follow-Up
  title: text("title").notNull(),
  description: text("description").notNull(),
  severity: text("severity").notNull().default("Medium"), // Critical | High | Medium | Low
  probability: text("probability").notNull().default("Medium"), // High | Medium | Low
  status: text("status").notNull().default("Open"), // Open | Mitigating | Escalated | Closed
  ownerId: integer("owner_id").references(() => teamMembers.id, { onDelete: "set null" }),
  mitigationPlan: text("mitigation_plan"),
  followUpDate: date("follow_up_date", { mode: "string" }).notNull(),
  resolvedAt: timestamp("resolved_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const alertRules = pgTable("alert_rules", {
  id: serial("id").primaryKey(),
  ruleKey: text("rule_key").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  entityType: text("entity_type").notNull(), // Bid | Task | Readiness | Risk | Clarification
  thresholdDays: integer("threshold_days").notNull(),
  readinessMinPct: integer("readiness_min_pct"),
  severity: text("severity").notNull(), // Critical | Warning | Info
  isEnabled: boolean("is_enabled").notNull().default(true),
  notifyChannel: text("notify_channel").notNull().default("In-App + Daily Digest"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const deadlineAlerts = pgTable("deadline_alerts", {
  id: serial("id").primaryKey(),
  ruleKey: text("rule_key").notNull(),
  dedupeKey: text("dedupe_key").notNull().unique(),
  entityType: text("entity_type").notNull(), // Bid | Task | Readiness | Risk | Clarification
  entityId: integer("entity_id").notNull(),
  bidId: integer("bid_id").references(() => bids.id, { onDelete: "cascade" }),
  ownerId: integer("owner_id").references(() => teamMembers.id, { onDelete: "set null" }),
  severity: text("severity").notNull(), // Critical | Warning | Info
  title: text("title").notNull(),
  message: text("message").notNull(),
  dueDate: date("due_date", { mode: "string" }).notNull(),
  daysRemaining: integer("days_remaining").notNull(),
  status: text("status").notNull().default("Active"), // Active | Acknowledged | Snoozed | Resolved
  snoozedUntil: date("snoozed_until", { mode: "string" }),
  acknowledgedById: integer("acknowledged_by_id").references(() => teamMembers.id, { onDelete: "set null" }),
  acknowledgedAt: timestamp("acknowledged_at"),
  resolvedAt: timestamp("resolved_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const alertScanLogs = pgTable("alert_scan_logs", {
  id: serial("id").primaryKey(),
  triggerSource: text("trigger_source").notNull().default("Manual Scan"),
  bidsScanned: integer("bids_scanned").notNull().default(0),
  tasksScanned: integer("tasks_scanned").notNull().default(0),
  risksScanned: integer("risks_scanned").notNull().default(0),
  alertsCreated: integer("alerts_created").notNull().default(0),
  alertsUpdated: integer("alerts_updated").notNull().default(0),
  alertsResolved: integer("alerts_resolved").notNull().default(0),
  activeTotal: integer("active_total").notNull().default(0),
  criticalTotal: integer("critical_total").notNull().default(0),
  scannedAt: timestamp("scanned_at").defaultNow().notNull(),
});

export type TeamMember = typeof teamMembers.$inferSelect;
export type Bid = typeof bids.$inferSelect;
export type BidTask = typeof bidTasks.$inferSelect;
export type ReadinessItem = typeof readinessItems.$inferSelect;
export type RiskIssue = typeof risksIssues.$inferSelect;
export type AlertRule = typeof alertRules.$inferSelect;
export type DeadlineAlert = typeof deadlineAlerts.$inferSelect;
export type AlertScanLog = typeof alertScanLogs.$inferSelect;
