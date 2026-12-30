// Mirrors the role helpers in the database. The database is the real enforcement layer;
// these only decide which buttons to show.
export const ROLES = [
  "super_admin", "editor_in_chief", "managing_editor", "news_editor", "language_editor",
  "district_bureau_chief", "reporter", "stringer", "fact_checker", "seo_editor",
  "moderator", "contributor", "reader",
] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  super_admin: "Super Admin", editor_in_chief: "Editor-in-Chief", managing_editor: "Managing Editor",
  news_editor: "News Editor", language_editor: "Language Editor", district_bureau_chief: "District Bureau Chief",
  reporter: "Reporter", stringer: "Stringer", fact_checker: "Fact Checker", seo_editor: "SEO Editor",
  moderator: "Moderator", contributor: "Contributor", reader: "Reader (no newsroom access)",
};

const EDITORS: Role[] = ["super_admin", "editor_in_chief", "managing_editor", "news_editor", "language_editor", "district_bureau_chief"];
const PUBLISHERS: Role[] = ["super_admin", "editor_in_chief", "managing_editor", "news_editor", "language_editor"];
const ADMINS: Role[] = ["super_admin", "editor_in_chief"];

export const isNewsroom = (r?: string | null) => !!r && r !== "reader";
export const isEditor = (r?: string | null) => EDITORS.includes(r as Role);
export const canPublish = (r?: string | null) => PUBLISHERS.includes(r as Role);
export const isAdmin = (r?: string | null) => ADMINS.includes(r as Role);

export const STATUSES = [
  "draft", "submitted", "in_review", "changes_requested", "approved",
  "scheduled", "published", "unpublished", "archived",
] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABELS: Record<Status, string> = {
  draft: "Draft", submitted: "Submitted", in_review: "In review", changes_requested: "Changes requested",
  approved: "Approved", scheduled: "Scheduled", published: "Published", unpublished: "Unpublished", archived: "Archived",
};

export const ARTICLE_TYPES = [
  ["news", "News"], ["breaking", "Breaking news"], ["ground_report", "Ground report"], ["interview", "Interview"],
  ["fact_check", "Fact check"], ["opinion", "Opinion"], ["explainer", "Explainer"], ["long_form", "Long-form"],
  ["live", "Live updates"], ["sponsored", "Sponsored content"],
] as const;

export type Action = { to: Status; label: string; tone: "primary" | "neutral" | "danger"; needsNote?: boolean; needsTime?: boolean };

/** Workflow buttons available to a role for an article in a given status. */
export function availableActions(role: string | null | undefined, status: Status, isAuthor: boolean): Action[] {
  const a: Action[] = [];
  if (canPublish(role)) {
    if (["draft", "submitted", "in_review", "approved", "unpublished", "changes_requested"].includes(status)) {
      a.push({ to: "published", label: "Publish now", tone: "primary" });
      a.push({ to: "scheduled", label: "Schedule", tone: "neutral", needsTime: true });
    }
    if (status === "scheduled") a.push({ to: "approved", label: "Cancel schedule", tone: "neutral" });
    if (status === "published") a.push({ to: "unpublished", label: "Unpublish", tone: "danger", needsNote: true });
  }
  if (isEditor(role)) {
    if (status === "submitted") a.push({ to: "in_review", label: "Start review", tone: "neutral" });
    if (["submitted", "in_review"].includes(status)) {
      a.push({ to: "approved", label: "Approve", tone: "neutral" });
      a.push({ to: "changes_requested", label: "Request changes", tone: "danger", needsNote: true });
    }
    if (!["archived", "published", "scheduled"].includes(status)) a.push({ to: "archived", label: "Archive", tone: "danger" });
  }
  if (isAuthor && !canPublish(role)) {
    if (status === "draft" || status === "changes_requested") a.push({ to: "submitted", label: "Submit for review", tone: "primary" });
    if (status === "submitted") a.push({ to: "draft", label: "Withdraw", tone: "neutral" });
  }
  return a;
}
