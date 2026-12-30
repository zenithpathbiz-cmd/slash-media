// Which buttons to show. The database permission matrix is the real enforcement layer;
// these helpers only read the signed-in user's effective permissions (from my_permissions()).
export type Perms = Set<string>;
export const can = (p: Perms, code: string) => p.has(code);
export const isEditor = (p: Perms) => p.has("articles.review") || p.has("articles.edit_any");
export const canPublish = (p: Perms) => p.has("articles.publish");
export const isAdmin = (p: Perms) => p.has("users.manage");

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

/** Workflow buttons available for an article in a given status, from the user's permissions. */
export function availableActions(p: Perms, status: Status, isAuthor: boolean): Action[] {
  const a: Action[] = [];
  if (canPublish(p)) {
    if (["draft", "submitted", "in_review", "approved", "unpublished", "changes_requested"].includes(status)) {
      a.push({ to: "published", label: "Publish now", tone: "primary" });
      a.push({ to: "scheduled", label: "Schedule", tone: "neutral", needsTime: true });
    }
    if (status === "scheduled") a.push({ to: "approved", label: "Cancel schedule", tone: "neutral" });
  }
  if (status === "published" && p.has("articles.unpublish")) a.push({ to: "unpublished", label: "Unpublish", tone: "danger", needsNote: true });
  if (p.has("articles.review")) {
    if (status === "submitted") a.push({ to: "in_review", label: "Start review", tone: "neutral" });
    if (["submitted", "in_review"].includes(status)) {
      if (p.has("articles.approve")) a.push({ to: "approved", label: "Approve", tone: "neutral" });
      a.push({ to: "changes_requested", label: "Request changes", tone: "danger", needsNote: true });
    }
    if (!["archived", "published", "scheduled"].includes(status)) a.push({ to: "archived", label: "Archive", tone: "danger" });
  }
  if (isAuthor && !canPublish(p)) {
    if (status === "draft" || status === "changes_requested") a.push({ to: "submitted", label: "Submit for review", tone: "primary" });
    if (status === "submitted") a.push({ to: "draft", label: "Withdraw", tone: "neutral" });
  }
  return a;
}
