export const ACTIVE_BID_STAGES = [
  "Qualification",
  "Drafting",
  "Pricing & Commercial",
  "Red Team Review",
  "Final Sign-Off",
] as const;

export const CLOSED_BID_STAGES = ["Submitted", "Won", "Lost"] as const;

export const ALL_BID_STAGES = [...ACTIVE_BID_STAGES, ...CLOSED_BID_STAGES] as const;
export type BidStage = (typeof ALL_BID_STAGES)[number];

export const GO_NO_GO_OPTIONS = ["Go", "Conditional", "Pending", "No-Go"] as const;
export const PRIORITY_OPTIONS = ["Critical", "High", "Medium", "Low"] as const;
export const SECTOR_OPTIONS = [
  "Infrastructure",
  "Healthcare",
  "Energy",
  "Public Sector",
  "Financial Services",
  "Defense & Aviation",
  "Telecom",
  "Logistics",
] as const;

export const SUBMISSION_METHODS = [
  "e-Procurement Portal",
  "Encrypted Email",
  "Ariba / Coupa Portal",
  "Physical + Digital Sealed",
] as const;

export const TASK_PHASES = [
  "Qualification",
  "Technical",
  "Commercial",
  "Legal & Compliance",
  "Review & QA",
  "Submission",
] as const;

export const TASK_STATUSES = [
  "Not Started",
  "In Progress",
  "In Review",
  "Blocked",
  "Completed",
] as const;

export const READINESS_CATEGORIES = [
  "Administrative",
  "Technical",
  "Commercial",
  "Legal & Compliance",
  "Sign-Off",
] as const;

export const RISK_TYPES = ["Risk", "Issue", "Follow-Up"] as const;
export const RISK_SEVERITIES = ["Critical", "High", "Medium", "Low"] as const;
export const RISK_STATUSES = ["Open", "Mitigating", "Escalated", "Closed"] as const;

export const STAGE_COLORS: Record<string, { bar: string; bg: string; text: string; border: string }> = {
  Qualification: {
    bar: "#64748B",
    bg: "bg-slate-100",
    text: "text-slate-700",
    border: "border-slate-200",
  },
  Drafting: {
    bar: "#2563EB",
    bg: "bg-blue-50",
    text: "text-blue-700",
    border: "border-blue-200",
  },
  "Pricing & Commercial": {
    bar: "#0891B2",
    bg: "bg-cyan-50",
    text: "text-cyan-700",
    border: "border-cyan-200",
  },
  "Red Team Review": {
    bar: "#4F46E5",
    bg: "bg-indigo-50",
    text: "text-indigo-700",
    border: "border-indigo-200",
  },
  "Final Sign-Off": {
    bar: "#D97706",
    bg: "bg-amber-50",
    text: "text-amber-700",
    border: "border-amber-200",
  },
  Submitted: {
    bar: "#059669",
    bg: "bg-emerald-50",
    text: "text-emerald-700",
    border: "border-emerald-200",
  },
  Won: {
    bar: "#047857",
    bg: "bg-emerald-100",
    text: "text-emerald-800",
    border: "border-emerald-300",
  },
  Lost: {
    bar: "#94A3B8",
    bg: "bg-slate-100",
    text: "text-slate-500",
    border: "border-slate-200",
  },
};

export interface StandardChecklistTemplate {
  category: (typeof READINESS_CATEGORIES)[number];
  itemTitle: string;
  description: string;
  isMandatory: boolean;
  defaultRoleKeyword: string;
}

export const STANDARD_READINESS_TEMPLATE: StandardChecklistTemplate[] = [
  {
    category: "Administrative",
    itemTitle: "RFP Addenda & Q&A Acknowledgements Signed",
    description: "Verify all issued addenda and clarification bulletins are acknowledged and incorporated.",
    isMandatory: true,
    defaultRoleKeyword: "Coordinator",
  },
  {
    category: "Administrative",
    itemTitle: "Portal Credentials & Upload Format Verified",
    description: "Confirm active e-procurement portal access, file size caps, naming conventions, and PDF/A formatting.",
    isMandatory: true,
    defaultRoleKeyword: "Coordinator",
  },
  {
    category: "Technical",
    itemTitle: "Executive Summary & Win Themes Finalized",
    description: "Tailored executive summary addressing client objectives, differentiators, and measurable outcomes.",
    isMandatory: true,
    defaultRoleKeyword: "Writer",
  },
  {
    category: "Technical",
    itemTitle: "Solution Architecture & Implementation Plan",
    description: "Complete technical response with diagrams, delivery milestones, and SLA commitments.",
    isMandatory: true,
    defaultRoleKeyword: "Architect",
  },
  {
    category: "Technical",
    itemTitle: "Mandatory Requirements Compliance Matrix",
    description: "Line-by-line traceability matrix cross-referencing every RFP requirement to proposal sections.",
    isMandatory: true,
    defaultRoleKeyword: "Writer",
  },
  {
    category: "Technical",
    itemTitle: "Case Studies & Key Personnel CVs Attached",
    description: "Minimum 3 relevant client references and tailored resumes for proposed delivery leads.",
    isMandatory: false,
    defaultRoleKeyword: "Coordinator",
  },
  {
    category: "Commercial",
    itemTitle: "Pricing Workbook & BOQ Cross-Checked",
    description: "Audit all formulas, currency conversions, optional line items, and tax assumptions.",
    isMandatory: true,
    defaultRoleKeyword: "Pricing",
  },
  {
    category: "Commercial",
    itemTitle: "Margin Approval & Commercial Assumptions",
    description: "Finance-approved gross margin model and documented commercial exclusions/assumptions.",
    isMandatory: true,
    defaultRoleKeyword: "Pricing",
  },
  {
    category: "Legal & Compliance",
    itemTitle: "Bid Bond / Security & Insurance Certificates",
    description: "Valid bank guarantee or surety bond plus current ISO, liability, and cyber insurance certificates.",
    isMandatory: true,
    defaultRoleKeyword: "Legal",
  },
  {
    category: "Legal & Compliance",
    itemTitle: "Contract Terms, Exceptions & Redlines Cleared",
    description: "Legal review completed for indemnity, IP ownership, data residency, and termination clauses.",
    isMandatory: true,
    defaultRoleKeyword: "Legal",
  },
  {
    category: "Sign-Off",
    itemTitle: "Red Team QA & Copy-Edit Sign-Off",
    description: "Independent quality review complete with zero placeholder text or broken cross-references.",
    isMandatory: true,
    defaultRoleKeyword: "Manager",
  },
  {
    category: "Sign-Off",
    itemTitle: "Executive Bid Sponsor Authorization to Submit",
    description: "Final signed cover letter and formal release approval prior to submission cutoff.",
    isMandatory: true,
    defaultRoleKeyword: "Manager",
  },
];

export const DEFAULT_ALERT_RULES = [
  {
    ruleKey: "bid_critical",
    name: "Critical Bid Submission Deadline",
    description: "Triggers a Critical alert when an active bid submission deadline is overdue or due within the threshold days.",
    entityType: "Bid",
    thresholdDays: 3,
    readinessMinPct: null,
    severity: "Critical",
    isEnabled: true,
    notifyChannel: "In-App + Escalation Banner",
  },
  {
    ruleKey: "bid_warning",
    name: "Upcoming Bid Submission Warning",
    description: "Triggers a Warning alert when an active bid submission deadline is approaching within the configured window.",
    entityType: "Bid",
    thresholdDays: 7,
    readinessMinPct: null,
    severity: "Warning",
    isEnabled: true,
    notifyChannel: "In-App + Daily Digest",
  },
  {
    ruleKey: "bid_notice",
    name: "Two-Week Bid Horizon Notice",
    description: "Triggers an informational heads-up alert for active bids entering the 2-week submission window.",
    entityType: "Bid",
    thresholdDays: 14,
    readinessMinPct: null,
    severity: "Info",
    isEnabled: true,
    notifyChannel: "Daily Digest",
  },
  {
    ruleKey: "readiness_gap",
    name: "Submission Readiness Gap Alert",
    description: "Triggers a Critical alert if a bid approaches submission with mandatory readiness below the minimum percentage.",
    entityType: "Readiness",
    thresholdDays: 5,
    readinessMinPct: 80,
    severity: "Critical",
    isEnabled: true,
    notifyChannel: "In-App + Escalation Banner",
  },
  {
    ruleKey: "clarification_due",
    name: "Clarification / Q&A Cutoff Alert",
    description: "Alerts the Bid Lead when the client RFP clarification questions deadline is approaching.",
    entityType: "Clarification",
    thresholdDays: 2,
    readinessMinPct: null,
    severity: "Warning",
    isEnabled: true,
    notifyChannel: "In-App + Daily Digest",
  },
  {
    ruleKey: "task_overdue_critical",
    name: "Overdue Team Task Escalation",
    description: "Automatically flags any incomplete individual task whose due date has passed (days remaining < 0).",
    entityType: "Task",
    thresholdDays: 0,
    readinessMinPct: null,
    severity: "Critical",
    isEnabled: true,
    notifyChannel: "In-App + Escalation Banner",
  },
  {
    ruleKey: "task_due_soon",
    name: "Individual Task Due Soon",
    description: "Notifies team members daily of incomplete tasks due within the next N days.",
    entityType: "Task",
    thresholdDays: 2,
    readinessMinPct: null,
    severity: "Warning",
    isEnabled: true,
    notifyChannel: "In-App + Daily Digest",
  },
  {
    ruleKey: "risk_followup_due",
    name: "Risk & Follow-Up Action Due",
    description: "Alerts owners when open or escalated risks, issues, or follow-ups are overdue or due within N days.",
    entityType: "Risk",
    thresholdDays: 1,
    readinessMinPct: null,
    severity: "Warning",
    isEnabled: true,
    notifyChannel: "In-App + Daily Digest",
  },
] as const;

export function isBidActive(stage: string, goNoGo?: string | null): boolean {
  if (goNoGo === "No-Go") return false;
  return (ACTIVE_BID_STAGES as readonly string[]).includes(stage);
}
