import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  answerArchiveQuestion,
  computeArchiveProof,
  verifyCitationsAndRoute,
} from '../lib/archiveEngine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const archive = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'data', 'archive-2026.json'), 'utf8')
);

test('canonical SHA-256 digest is deterministic and ignores mutable solanaAnchor', () => {
  const p1 = computeArchiveProof(archive);
  const mutated = structuredClone(archive);
  mutated.solanaAnchor = {
    cluster: 'devnet',
    memoProgramId: 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',
    signature: '5FakeSig1111111111111111111111111111111111111111',
    slot: 999999,
    anchoredAt: '2026-12-31T23:59:59Z',
  };
  const p2 = computeArchiveProof(mutated);
  assert.equal(p1.sha256.length, 64);
  assert.equal(p1.sha256, p2.sha256);
  assert.ok(p1.memoPayload.includes(`sha256:${p1.sha256}`));
});

test('calendar sums exactly match verified 2026 total contributions (179)', () => {
  const sumDays = archive.calendar.reduce((acc, d) => acc + d.count, 0);
  const sumMonths = archive.monthly.reduce((acc, m) => acc + m.count, 0);
  assert.equal(archive.calendar.length, 365);
  assert.equal(sumDays, archive.metrics.totalContributions);
  assert.equal(sumMonths, archive.metrics.totalContributions);
  assert.equal(sumDays, 179);
});

test('SatyaPatra citation gate strips hallucinated citation IDs and downgrades verdict', () => {
  const gated = verifyCitationsAndRoute({
    proposedVerdict: 'AUTO_ACCEPT',
    proposedCitations: ['EV-ART-10', 'EV-HALLUCINATED-99'],
    retrievedIds: ['EV-ART-10', 'EV-EVOLUTION'],
    maxScore: 5.5,
  });
  assert.equal(gated.verdict, 'ESCALATE_REVIEW');
  assert.deepEqual(gated.validCitations, ['EV-ART-10']);
  assert.deepEqual(gated.rejectedCitations, ['EV-HALLUCINATED-99']);
});

test('grounded Q&A accepts verified 2026 questions with real citations', async () => {
  const res = await answerArchiveQuestion('What happened on October 12 2026?', archive, {
    apiKey: '',
  });
  assert.equal(res.verdict, 'AUTO_ACCEPT');
  assert.ok(res.citations.length >= 1);
  assert.match(res.answer, /36/);
});

test('grounded Q&A explicitly abstains on unanswerable out-of-archive claims', async () => {
  const res = await answerArchiveQuestion('Did Raunak win a Nobel Prize or work at NASA in 2026?', archive, {
    apiKey: '',
  });
  assert.equal(res.verdict, 'ABSTAIN_UNANSWERABLE');
  assert.equal(res.citations.length, 0);
});
