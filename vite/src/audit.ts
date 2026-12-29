export async function auditPage() {
  const { runAudit } = await import("@accesslint/core");
  return runAudit(document);
}
