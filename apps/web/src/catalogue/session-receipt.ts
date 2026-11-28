export async function sessionMatches(scope: string | null) {
  const response = await fetch("/catalogue/favoris/lecture", {
    method: "POST", headers: { "Content-Type": "application/json" },
    cache: "no-store", signal: AbortSignal.timeout(8_000), body: JSON.stringify({ scope, ids: [] }),
  });
  if (response.status === 401 || response.status === 403 || response.redirected) return false;
  if (!response.ok) throw new Error("session_check_failed");
  const receipt: unknown = await response.json();
  if (!Array.isArray(receipt) || receipt.length !== 0) throw new Error("invalid_session_receipt");
  return true;
}
