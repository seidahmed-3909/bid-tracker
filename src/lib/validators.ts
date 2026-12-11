import { z } from "zod";
import {
  ALL_BID_STAGES,
  GO_NO_GO_OPTIONS,
  PRIORITY_OPTIONS,
  READINESS_CATEGORIES,
  RISK_SEVERITIES,
  RISK_STATUSES,
  RISK_TYPES,
  TASK_PHASES,
  TASK_STATUSES,
} from "./constants";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const createBidSchema = z.object({
  code: z.string().trim().min(3).max(40).optional(),
  title: z.string().trim().min(3, "Title is required").max(180),
  client: z.string().trim().min(2, "Client name is required").max(160),
  sector: z.string().trim().min(2).max(80).default("Public Sector"),
  contractValue: z.coerce.number().min(0).max(10_000_000_000).default(0),
  currency: z.string().trim().min(3).max(5).default("USD"),
  goNoGo: z.enum(GO_NO_GO_OPTIONS).default("Go"),
  stage: z.enum(ALL_BID_STAGES).default("Qualification"),
  priority: z.enum(PRIORITY_OPTIONS).default("Medium"),
  winProbability: z.coerce.number().int().min(0).max(100).default(50),
  leadId: z.coerce.number().int().positive().nullable().optional(),
  startDate: z.string().regex(isoDateRegex, "Use YYYY-MM-DD format"),
  clarificationDate: z.string().regex(isoDateRegex).nullable().optional().or(z.literal("")),
  reviewDate: z.string().regex(isoDateRegex).nullable().optional().or(z.literal("")),
  submissionDate: z.string().regex(isoDateRegex, "Use YYYY-MM-DD format"),
  submissionMethod: z.string().trim().min(2).max(100).default("e-Procurement Portal"),
  portalUrl: z.string().trim().max(300).nullable().optional().or(z.literal("")),
  notes: z.string().trim().max(2000).nullable().optional(),
  autoGenerateChecklist: z.boolean().default(true),
  autoGenerateStarterTasks: z.boolean().default(true),
});

export const updateBidSchema = createBidSchema.partial().omit({
  autoGenerateChecklist: true,
  autoGenerateStarterTasks: true,
});

export const createTaskSchema = z.object({
  bidId: z.coerce.number().int().positive(),
  assigneeId: z.coerce.number().int().positive().nullable().optional(),
  title: z.string().trim().min(2, "Task title is required").max(180),
  phase: z.enum(TASK_PHASES).default("Technical"),
  description: z.string().trim().max(1500).nullable().optional(),
  status: z.enum(TASK_STATUSES).default("Not Started"),
  priority: z.enum(PRIORITY_OPTIONS).default("Medium"),
  progress: z.coerce.number().int().min(0).max(100).default(0),
  estimatedHours: z.coerce.number().min(0.5).max(500).default(8),
  loggedHours: z.coerce.number().min(0).max(500).default(0),
  startDate: z.string().regex(isoDateRegex, "Use YYYY-MM-DD format"),
  dueDate: z.string().regex(isoDateRegex, "Use YYYY-MM-DD format"),
  lastDailyUpdate: z.string().trim().max(600).nullable().optional(),
});

export const updateTaskSchema = createTaskSchema.partial().omit({ bidId: true });

export const createReadinessSchema = z.object({
  bidId: z.coerce.number().int().positive(),
  category: z.enum(READINESS_CATEGORIES).default("Administrative"),
  itemTitle: z.string().trim().min(2).max(200),
  description: z.string().trim().max(800).nullable().optional(),
  isMandatory: z.boolean().default(true),
  ownerId: z.coerce.number().int().positive().nullable().optional(),
  evidenceNote: z.string().trim().max(600).nullable().optional(),
});

export const updateReadinessSchema = z.object({
  category: z.enum(READINESS_CATEGORIES).optional(),
  itemTitle: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(800).nullable().optional(),
  isMandatory: z.boolean().optional(),
  status: z.enum(["Pending", "In Progress", "Verified", "Not Applicable"]).optional(),
  isCompleted: z.boolean().optional(),
  ownerId: z.coerce.number().int().positive().nullable().optional(),
  verifiedById: z.coerce.number().int().positive().nullable().optional(),
  evidenceNote: z.string().trim().max(600).nullable().optional(),
});

export const createRiskSchema = z.object({
  bidId: z.coerce.number().int().positive(),
  type: z.enum(RISK_TYPES).default("Risk"),
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(3).max(2000),
  severity: z.enum(RISK_SEVERITIES).default("Medium"),
  probability: z.enum(["High", "Medium", "Low"]).default("Medium"),
  status: z.enum(RISK_STATUSES).default("Open"),
  ownerId: z.coerce.number().int().positive().nullable().optional(),
  mitigationPlan: z.string().trim().max(2000).nullable().optional(),
  followUpDate: z.string().regex(isoDateRegex, "Use YYYY-MM-DD format"),
});

export const updateRiskSchema = createRiskSchema.partial();

export const updateAlertSchema = z.object({
  status: z.enum(["Active", "Acknowledged", "Snoozed", "Resolved"]),
  snoozedUntil: z.string().regex(isoDateRegex).nullable().optional(),
  acknowledgedById: z.coerce.number().int().positive().nullable().optional(),
});

export const updateAlertRuleSchema = z.object({
  thresholdDays: z.coerce.number().int().min(-30).max(90).optional(),
  readinessMinPct: z.coerce.number().int().min(10).max(100).nullable().optional(),
  severity: z.enum(["Critical", "Warning", "Info"]).optional(),
  isEnabled: z.boolean().optional(),
  notifyChannel: z.string().trim().min(2).max(100).optional(),
});

export const updateTeamMemberSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  role: z.string().trim().min(2).max(100).optional(),
  department: z.string().trim().min(2).max(100).optional(),
  weeklyCapacityHours: z.coerce.number().int().min(8).max(80).optional(),
  status: z.enum(["Active", "Busy", "On Leave"]).optional(),
  dailyStandupNote: z.string().trim().max(500).nullable().optional(),
  markCheckedIn: z.boolean().optional(),
});

export function parsePositiveId(raw: string): number | null {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}
