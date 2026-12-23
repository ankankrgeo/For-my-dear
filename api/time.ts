/**
 * Vercel serverless clock for the sealed keepsake.
 *
 * Standard Web Fetch handler with zero dependencies. Clients anchor this
 * timestamp to a monotonic `performance.now()` clock so a device clock cannot
 * open the wax seal before IST midnight.
 */
export function GET(): Response {
  return new Response(JSON.stringify({ now: Date.now() }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
  });
}
