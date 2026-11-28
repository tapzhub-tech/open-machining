/*
  /tenders reads its tm_* tables only through server routes using the service
  role, so anon/authenticated need no direct access. Row level security cannot
  hide columns (posted_by, moderation notes, AI internals), so the public read
  policies from 006 are removed: deny-by-default for every tm_* table.
  Run after 007. Safe to re-run.
*/
DROP POLICY IF EXISTS tm_tenders_public_read ON tm_tenders;
DROP POLICY IF EXISTS tm_corrigenda_public_read ON tm_corrigenda;
