import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  answerArchiveQuestion,
  computeArchiveProof,
  extractImmutableManifest,
  renderArchiveMarkdown,
} from './lib/archiveEngine.js';
import {
  getDevnetStatus,
  sealMemoOnDevnet,
  verifySealOnDevnet,
} from './lib/solanaProof.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ARCHIVE_PATH = path.join(__dirname, 'data', 'archive-2026.json');
const archive = JSON.parse(fs.readFileSync(ARCHIVE_PATH, 'utf8'));
const proof = computeArchiveProof(archive);

// In-memory cache of the most recent Devnet seal created during this server instance
let runtimeAnchor = archive.solanaAnchor?.signature
  ? { ...archive.solanaAnchor }
  : null;

// Optional environment-configured pre-anchored Devnet signature
if (!runtimeAnchor && process.env.SOLANA_ANCHOR_SIGNATURE) {
  runtimeAnchor = {
    cluster: 'devnet',
    memoProgramId: archive.solanaAnchor.memoProgramId,
    signature: process.env.SOLANA_ANCHOR_SIGNATURE,
    slot: process.env.SOLANA_ANCHOR_SLOT ? Number(process.env.SOLANA_ANCHOR_SLOT) : null,
    anchoredAt: archive.snapshotDate,
    explorerUrl: `https://explorer.solana.com/tx/${process.env.SOLANA_ANCHOR_SIGNATURE}?cluster=devnet`,
  };
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      archive: archive.author.handle,
      snapshotDate: archive.snapshotDate,
      sha256: proof.sha256,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.get('/api/archive', (_req, res) => {
    res.json({
      archive: {
        ...archive,
        solanaAnchor: runtimeAnchor || archive.solanaAnchor,
      },
      proof,
      immutableManifest: extractImmutableManifest(archive),
      capabilities: {
        geminiServerKeyConfigured: Boolean(process.env.GEMINI_API_KEY),
        solanaCluster: 'devnet',
      },
    });
  });

  app.post('/api/github/refresh', async (_req, res) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const userRes = await fetch(`https://api.github.com/users/${archive.author.handle}`, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'raunak-2026-archive/1.0',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!userRes.ok) {
        return res.json({
          live: false,
          source: 'snapshot-fallback',
          reason: `GitHub public API returned HTTP ${userRes.status}; serving committed 2026-12-31 snapshot.`,
          snapshotDate: archive.snapshotDate,
          publicRepos: archive.metrics.publicReposCount,
        });
      }

      const profile = await userRes.json();
      return res.json({
        live: true,
        source: 'github-public-api',
        checkedAt: new Date().toISOString(),
        login: profile.login,
        publicRepos: profile.public_repos,
        followers: profile.followers,
        following: profile.following,
        bio: profile.bio,
        snapshotPublicRepos: archive.metrics.publicReposCount,
      });
    } catch (err) {
      clearTimeout(timer);
      return res.json({
        live: false,
        source: 'snapshot-fallback',
        reason: `GitHub public API unreachable (${err.name === 'AbortError' ? 'timeout' : err.message}); serving committed 2026-12-31 snapshot.`,
        snapshotDate: archive.snapshotDate,
        publicRepos: archive.metrics.publicReposCount,
      });
    }
  });

  app.post('/api/ask', async (req, res) => {
    const question = typeof req.body?.question === 'string' ? req.body.question : '';
    const userHeaderKey = typeof req.headers['x-gemini-api-key'] === 'string'
      ? req.headers['x-gemini-api-key'].trim()
      : '';

    const result = await answerArchiveQuestion(question, archive, {
      apiKey: userHeaderKey || process.env.GEMINI_API_KEY || '',
    });
    res.json(result);
  });

  app.get('/api/solana/status', async (_req, res) => {
    const status = await getDevnetStatus();
    res.json({
      ...status,
      proof,
      anchor: runtimeAnchor || archive.solanaAnchor,
    });
  });

  app.post('/api/solana/seal', async (_req, res) => {
    const result = await sealMemoOnDevnet(proof.memoPayload);
    if (result.ok && result.signature) {
      runtimeAnchor = {
        cluster: 'devnet',
        memoProgramId: result.memoProgramId,
        signature: result.signature,
        slot: result.slot,
        signer: result.signer,
        anchoredAt: result.blockTime,
        explorerUrl: result.explorerUrl,
      };
    }
    res.json({
      ...result,
      proof,
      anchor: runtimeAnchor || archive.solanaAnchor,
    });
  });

  app.get('/api/solana/verify/:signature', async (req, res) => {
    const result = await verifySealOnDevnet(req.params.signature, proof.sha256);
    res.json(result);
  });

  app.get('/api/export/json', (_req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="raunak-2026-archive.json"');
    res.send(
      JSON.stringify(
        {
          proof,
          archive: {
            ...archive,
            solanaAnchor: runtimeAnchor || archive.solanaAnchor,
          },
        },
        null,
        2
      )
    );
  });

  app.get('/api/export/markdown', (_req, res) => {
    const md = renderArchiveMarkdown(
      { ...archive, solanaAnchor: runtimeAnchor || archive.solanaAnchor },
      proof
    );
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="raunak-2026-archive.md"');
    res.send(md);
  });

  app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

  app.use((_req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  });

  return app;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const port = Number(process.env.PORT) || 8080;
  const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
  const app = createApp();
  app.listen(port, host, () => {
    console.log(`Raunak 2026 Archive listening on http://localhost:${port}`);
  });
}
