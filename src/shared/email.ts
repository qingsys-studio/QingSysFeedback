/** Shared email validation for contact field (empty allowed). */
export function isValidContactEmail(email: string): boolean {
  const trimmed = email.trim();
  if (!trimmed) return true;
  if (trimmed.length > 120) return false;
  // Pragmatic single-line email check (aligned with HTML5 email input expectations).
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}