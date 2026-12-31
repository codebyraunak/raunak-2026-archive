import crypto from 'node:crypto';
import { GoogleGenAI, Type } from '@google/genai';

/**
 * Deterministic canonical JSON stringify (recursively sorted object keys).
 * Used to guarantee identical SHA-256 hashes on both server and browser.
 */
export function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map(canonicalStringify).join(',') + ']';
  }
  const keys = Object.keys(value).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalStringify(value[k])).join(',') + '}';
}

/**
 * Builds the immutable core payload hashed for tamper-evident Proof-of-2026 sealing.
 * Excludes mutable `solanaAnchor` metadata so recording an on-chain signature never alters the hash.
 */
export function extractImmutableManifest(archive) {
  return {
    schemaVersion: archive.schemaVersion,
    snapshotDate: archive.snapshotDate,
    author: archive.author,
    metrics: archive.metrics,
    monthly: archive.monthly,
    calendar: archive.calendar,
    languages: archive.languages,
    artifacts: archive.artifacts.map((a) => ({
      id: a.id,
      date: a.date,
      repo: a.repo,
      bytes: a.bytes,
      commits: a.commits,
      primaryLanguage: a.primaryLanguage,
      status: a.status,
      evidenceCommits: a.evidenceCommits,
    })),
  };
}

export function computeArchiveProof(archive) {
  const canonical = canonicalStringify(extractImmutableManifest(archive));
  const sha256 = crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
  const shortHash = sha256.slice(0, 16);
  const memoPayload = `RAUNAK-2026-ARCHIVE|v1|sha256:${sha256}|2026-12-31`;
  return {
    algorithm: 'SHA-256',
    sha256,
    shortHash,
    canonicalByteLength: Buffer.byteLength(canonical, 'utf8'),
    memoPayload,
    snapshotDate: archive.snapshotDate,
  };
}

const STOPWORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'in', 'a', 'an', 'and', 'or', 'for', 'to', 'of', 'with',
  'from', 'by', 'as', 'it', 'its', 'that', 'this', 'was', 'were', 'be', 'been', 'are', 'about',
  'what', 'how', 'when', 'where', 'why', 'who', 'did', 'does', 'do', 'has', 'have', 'had',
  'his', 'her', 'my', 'your', 'raunak', '2026', 'year', 'archive', 'tell', 'me', 'show', 'can',
  'you', 'any', 'into', 'than', 'more', 'most', 'some', 'all', 'he', 'they', 'there', 'also',
  'work', 'worked', 'working', 'make', 'made', 'build', 'built', 'use', 'used', 'using',
  'get', 'got', 'win', 'won', 'happened', 'happen', 'preserved', 'thing', 'things', 'really',
]);

const SYNONYMS = {
  mistake: ['bypass', 'tsc', 'ugly', 'honest', 'challenge-3', 'hackathon'],
  mistakes: ['bypass', 'tsc', 'ugly', 'honest', 'challenge-3'],
  error: ['silent', 'satyapatra', 'abstention', 'bypass'],
  errors: ['silent', 'satyapatra', 'abstention', 'bypass'],
  busiest: ['october', 'oct', '36', 'peak', '12', 'cdd-lab-programs'],
  peak: ['october', 'oct', '36', 'busiest', '72'],
  quiet: ['zero', 'february', 'march', 'july', 'exam', 'gaps', 'gap'],
  silent: ['satyapatra', 'zero', 'abstention', 'quiet', 'february', 'march', 'july'],
  gaps: ['february', 'march', 'july', 'exam', 'zero'],
  evolution: ['chatbot', 'satyapatra', 'growth', '280', 'if', 'else', 'bytes'],
  evolve: ['chatbot', 'satyapatra', 'growth', '280', 'python'],
  evolved: ['chatbot', 'satyapatra', 'growth', '280', 'python'],
  growth: ['280', 'bytes', 'chatbot', 'satyapatra', 'clinical'],
  healthcare: ['clinical', 'etl', 'duckdb', 'dumroo', 'privacy', 'de-identification'],
  medical: ['clinical', 'etl', 'duckdb', 'dumroo', 'privacy'],
  naruto: ['shadow', 'clone', 'jutsu', 'opencv'],
  anime: ['shadow', 'clone', 'jutsu', 'naruto'],
  ewaste: ['reloop', 'ecoroute', 'recycling', 'gemini'],
  recycling: ['reloop', 'ecoroute', 'gemini'],
  gemini: ['reloop', 'ecoroute', 'google', 'ai', 'bounded'],
  docker: ['campusfix', 'experiential-learning', 'postgres', 'postgresql', 'compose'],
  campus: ['campusfix', 'experiential-learning', 'nie', 'mysore', '61'],
  college: ['nie', 'mysore', 'campusfix', 'exam', 'student'],
  school: ['nie', 'mysore', 'student'],
  security: ['nirikshak', 'auditor', 'fastapi', 'privacy', 'firewall'],
  gst: ['satyapatra', 'patram', 'invoice', 'mod-36', 'bharatgen'],
  ocr: ['satyapatra', 'patram', 'visual', 'crop'],
  goals: ['2027', 'future', 'next', 'plan', 'rhythm', 'open-source'],
  future: ['2027', 'goals', 'capsule', 'letter'],
  stats: ['179', '152', '25', '39', 'contributions', 'commits', 'streak'],
  numbers: ['179', '152', '25', '39', 'contributions', 'commits'],
  languages: ['python', 'javascript', 'typescript', 'html', 'jupyter', 'css'],
  stack: ['python', 'fastapi', 'react', 'duckdb', 'postgres', 'docker'],
  pr: ['pull', 'nirikshak', 'merge', 'request'],
  git: ['cdd-lab-programs', 'branching', 'october', '36'],
};

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));
}

export function buildEvidenceIndex(archive) {
  const records = [];

  records.push({
    id: 'EV-METRICS',
    kind: 'metrics',
    title: 'Verified 2026 GitHub Totals',
    date: '2026-12-31',
    url: archive.author.githubUrl,
    text: `Raunak Kumar (@codebyraunak), 2nd-year CSE student at NIE Mysore and Google Student Ambassador 2026 (GSA2026), logged ${archive.metrics.totalContributions} public GitHub contributions in 2026: ${archive.metrics.totalCommits} commits, ${archive.metrics.repositoriesCreated} repositories created, ${archive.metrics.pullRequests} pull requests, across ${archive.metrics.activeDays} active coding days with a max streak of ${archive.metrics.maxStreakDays} days. Codebase depth grew ${archive.metrics.codebaseGrowthFactor}x from ${archive.metrics.startBytes} bytes on Jan 3 to ${archive.metrics.endBytes} bytes on Dec 28.`,
  });

  records.push({
    id: 'EV-PEAK',
    kind: 'calendar',
    title: 'Busiest Day & Peak Month (Oct 12, 2026)',
    date: archive.metrics.busiestDay.date,
    url: 'https://github.com/codebyraunak/cdd-lab-programs',
    text: `Raunak's busiest day of 2026 was ${archive.metrics.busiestDay.date} with ${archive.metrics.busiestDay.count} contributions in a single day, anchoring October as his peak month with 72 total contributions (driven by cdd-lab-programs Git/branching labs, Team_Collaboration_CDD, bit-n-build, github-actions, and ReLoop / EcoRoute).`,
  });

  records.push({
    id: 'EV-GAPS',
    kind: 'calendar',
    title: 'Three Honest Zero-Commit Months',
    date: '2026-07-31',
    url: archive.author.githubUrl,
    text: `Three months in 2026 had zero public GitHub commits: February (0), March (0), and July (0). Those gaps reflect NIE Mysore semester coursework, exams, and semester transitions—kept visibly in the archive rather than hidden.`,
  });

  records.push({
    id: 'EV-EVOLUTION',
    kind: 'comparison',
    title: 'Then vs. Now: Jan 3 Chatbot to Dec 28 SatyaPatra',
    date: '2026-12-28',
    url: 'https://github.com/codebyraunak/satyapatra',
    text: `On January 3, 2026, Raunak pushed python-chatbot/chat bot.py (1,139 bytes, 35 lines of Python dictionaries and if/else) whose fallback was "I am not able to tell right now because i'm still in learning phase". On December 28, 2026—359 days later—he shipped SatyaPatra (319,316 bytes, a 280x leap): an empirical conformal verification and abstention engine routing every claim to AUTO_ACCEPT, ESCALATE_REVIEW, or ABSTAIN_UNANSWERABLE.`,
  });

  records.push({
    id: 'EV-LANGS',
    kind: 'languages',
    title: '2026 Public Codebase Language Breakdown',
    date: '2026-12-31',
    url: archive.author.githubUrl,
    text: `Across Raunak's public 2026 repositories, language distribution by verified GitHub bytes is: ${archive.languages.map((l) => `${l.name} (${(l.bytes / 1024).toFixed(1)} KB)`).join(', ')}. Python dominates the backend and AI systems work alongside Jupyter Notebooks (DAV labs), HTML, JavaScript, CSS, TypeScript, and Jinja.`,
  });

  records.push({
    id: 'EV-2027',
    kind: 'goals',
    title: '2027 Commitments Grounded in 2026 Receipts',
    date: '2027-01-01',
    url: archive.author.githubUrl,
    text: archive.goals2027Preview.map((g) => `${g.title}: ${g.evidence} Goal: ${g.target}`).join(' '),
  });

  archive.artifacts.forEach((art, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    const commitsStr = art.evidenceCommits.map((c) => `[${c.date}] ${c.msg}`).join('; ');
    records.push({
      id: `EV-ART-${num}`,
      kind: 'artifact',
      artifactId: art.id,
      title: `${art.title} (${art.date})`,
      date: art.date,
      url: art.repoUrl,
      liveUrl: art.liveUrl,
      text: `${art.title} (${art.repo}, ${art.date}, ${art.eraLabel}, ${art.status}, ${art.bytes} bytes, ${art.commits} commits, stack: ${art.stack.join(', ')}). ${art.summary} Story: ${art.story} Lesson: ${art.lesson} Verified commits: ${commitsStr}.${art.liveUrl ? ` Live URL: ${art.liveUrl}` : ''}`,
    });
  });

  return records;
}

export function retrieveEvidence(question, index, limit = 4) {
  const rawTokens = Array.from(new Set(tokenize(question)));
  if (rawTokens.length === 0) {
    return { matches: [], maxScore: 0, coverage: 0, queryTokens: [] };
  }

  const expanded = new Set(rawTokens);
  for (const t of rawTokens) {
    if (SYNONYMS[t]) {
      for (const s of SYNONYMS[t]) expanded.add(s);
    }
  }

  const qLower = question.toLowerCase();

  const scored = index.map((rec) => {
    const hay = `${rec.id} ${rec.title} ${rec.text}`.toLowerCase();
    const hayTokens = new Set(tokenize(`${rec.title} ${rec.text}`));
    let score = 0;
    const matchedRaw = new Set();

    for (const t of rawTokens) {
      if (hayTokens.has(t)) {
        score += 3.0;
        matchedRaw.add(t);
      } else if (t.length >= 4 && hay.includes(t)) {
        score += 1.6;
        matchedRaw.add(t);
      } else if (SYNONYMS[t]) {
        for (const s of SYNONYMS[t]) {
          if (hayTokens.has(s) || (s.length >= 4 && hay.includes(s))) {
            score += 1.4;
            matchedRaw.add(t);
            break;
          }
        }
      }
    }

    if (rec.title.toLowerCase().split('(')[0].trim().length > 4 && qLower.includes(rec.title.toLowerCase().split('(')[0].trim())) {
      score += 6.0;
    }

    return { record: rec, score, matchedRaw };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored.filter((s) => s.score > 0).slice(0, limit);
  const maxScore = top.length > 0 ? top[0].score : 0;

  const unionMatched = new Set();
  for (const m of top) {
    for (const t of m.matchedRaw) unionMatched.add(t);
  }
  const coverage = rawTokens.length > 0 ? unionMatched.size / rawTokens.length : 0;

  return { matches: top, maxScore, coverage, queryTokens: rawTokens };
}

/**
 * SatyaPatra-inspired citation validator & 3-state routing verifier.
 * Rejects any citation ID not present in the actual retrieved evidence pool.
 */
export function verifyCitationsAndRoute({
  proposedVerdict,
  proposedCitations,
  retrievedIds,
  maxScore,
  hasUnknownClaimSignal = false,
}) {
  const allowed = new Set(retrievedIds);
  const validCitations = [];
  const rejectedCitations = [];

  for (const cid of Array.isArray(proposedCitations) ? proposedCitations : []) {
    if (allowed.has(cid)) {
      if (!validCitations.includes(cid)) validCitations.push(cid);
    } else {
      rejectedCitations.push(cid);
    }
  }

  let verdict = proposedVerdict || 'ESCALATE_REVIEW';
  let visualEvidenceStatus = 'DIRECT_VISIBLE';
  let gateNote = 'All cited evidence IDs verified against Raunak\'s 2026 public GitHub snapshot.';

  if (maxScore < 2.2 || validCitations.length === 0 || hasUnknownClaimSignal) {
    verdict = 'ABSTAIN_UNANSWERABLE';
    visualEvidenceStatus = 'UNREADABLE';
    gateNote = 'No direct 2026 public archive record supports this claim—abstaining per Zero-Silent-Errors policy.';
  } else if (rejectedCitations.length > 0) {
    verdict = 'ESCALATE_REVIEW';
    visualEvidenceStatus = 'PARTIAL_VISIBLE';
    gateNote = `Verification gate stripped ${rejectedCitations.length} ungrounded citation(s) (${rejectedCitations.join(', ')}) and downgraded to ESCALATE_REVIEW.`;
  } else if (verdict === 'AUTO_ACCEPT' && maxScore < 3.0) {
    verdict = 'ESCALATE_REVIEW';
    visualEvidenceStatus = 'PARTIAL_VISIBLE';
    gateNote = 'Indirect match—escalated for reader verification against linked source commits.';
  }

  if (!['AUTO_ACCEPT', 'ESCALATE_REVIEW', 'ABSTAIN_UNANSWERABLE'].includes(verdict)) {
    verdict = 'ESCALATE_REVIEW';
  }

  return {
    verdict,
    visualEvidenceStatus,
    validCitations,
    rejectedCitations,
    gateNote,
  };
}

function buildDeterministicAnswer(question, matches, maxScore) {
  if (maxScore < 2.2 || matches.length === 0) {
    return {
      answer:
        'This archive has no public 2026 record answering that question. Following the rule behind both my Jan 3 chatbot ("I am not able to tell right now") and my Dec 28 SatyaPatra engine (ABSTAIN_UNANSWERABLE), I abstain rather than invent facts outside Raunak\'s verified 2026 GitHub history.',
      proposedVerdict: 'ABSTAIN_UNANSWERABLE',
      proposedCitations: [],
      followUpSuggestions: [
        'How did Raunak evolve from python-chatbot to SatyaPatra?',
        'What happened on October 12, 2026?',
        'What honest hackathon mistake is preserved in Challenge-3?',
      ],
    };
  }

  const top = matches.slice(0, 3);
  const topIds = top.map((m) => m.record.id);
  const primary = top[0].record;
  const secondary = top[1]?.record;

  let summary = primary.text;
  if (secondary && top[1].score >= 2.5) {
    const secondLead = secondary.text.split('. ').slice(0, 2).join('. ');
    summary += `\n\nRelated 2026 receipt (${secondary.title}): ${secondLead}${secondLead.endsWith('.') ? '' : '.'}`;
  }

  const isStrong = maxScore >= 3.0;
  return {
    answer: summary,
    proposedVerdict: isStrong ? 'AUTO_ACCEPT' : 'ESCALATE_REVIEW',
    proposedCitations: topIds,
    followUpSuggestions: [
      'Which months had zero public commits and why?',
      'What did Raunak build in the December 72-hour sprint?',
      'How does ReLoop bound Gemini?',
    ],
  };
}

export async function answerArchiveQuestion(question, archive, options = {}) {
  const cleanQ = String(question || '').trim().slice(0, 400);
  if (!cleanQ) {
    return {
      question: '',
      verdict: 'ABSTAIN_UNANSWERABLE',
      visualEvidenceStatus: 'UNREADABLE',
      answer: 'Ask a specific question about Raunak\'s 2026 projects, commits, stats, or 2027 goals.',
      citations: [],
      rejectedCitations: [],
      mode: 'deterministic',
      model: null,
      gateNote: 'Empty query rejected.',
      followUpSuggestions: [
        'How did Raunak evolve from January to December 2026?',
        'What happened on October 12, 2026?',
        'Did Raunak work at NASA in 2026?',
      ],
    };
  }

  const index = buildEvidenceIndex(archive);
  const { matches, maxScore, coverage, queryTokens } = retrieveEvidence(cleanQ, index, 4);
  const retrievedIds = matches.map((m) => m.record.id);
  const recById = new Map(index.map((r) => [r.id, r]));
  const apiKey = (options.apiKey || process.env.GEMINI_API_KEY || '').trim();

  // Fast fail-closed abstention when archive evidence does not cover the asked entities
  const lowCoverage = queryTokens.length >= 2 && coverage < 0.45;
  if (maxScore < 2.2 || lowCoverage) {
    const gated = verifyCitationsAndRoute({
      proposedVerdict: 'ABSTAIN_UNANSWERABLE',
      proposedCitations: [],
      retrievedIds,
      maxScore: 0,
      hasUnknownClaimSignal: true,
    });
    const det = buildDeterministicAnswer(cleanQ, [], 0);
    return {
      question: cleanQ,
      verdict: gated.verdict,
      visualEvidenceStatus: gated.visualEvidenceStatus,
      answer: det.answer,
      citations: [],
      rejectedCitations: [],
      mode: apiKey ? 'gemini-gated-abstain' : 'deterministic-grounded',
      model: apiKey ? 'gemini-2.5-flash' : null,
      gateNote: gated.gateNote,
      followUpSuggestions: det.followUpSuggestions,
    };
  }

  // Live Google AI (Gemini 2.5 Flash) synthesis when GEMINI_API_KEY is available
  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const evidenceBlock = matches
        .map((m) => `[${m.record.id}] ${m.record.title} (${m.record.date})\n${m.record.text}`)
        .join('\n\n');

      const prompt = [
        'You are SatyaArchive, an evidence-grounded archivist for Raunak Kumar (@codebyraunak)\'s 2026 developer archive.',
        'STRICT RULES (Zero Silent Errors):',
        '1. Answer ONLY using facts explicitly stated in the EVIDENCE RECORDS below.',
        '2. NEVER guess, extrapolate private details, or invent numbers/companies/awards not present in the evidence.',
        '3. If the evidence does not actually answer the user\'s question (for example, asking about an award, job, or event not in the records), set verdict="ABSTAIN_UNANSWERABLE", cite [], and explicitly state that the 2026 archive contains no record of it.',
        '4. Only cite evidence IDs from the provided list.',
        '5. Keep the answer crisp (2–4 sentences), specific, first-person archival voice about Raunak, citing concrete repos, dates, and metrics.',
        '',
        'EVIDENCE RECORDS:',
        evidenceBlock,
        '',
        `QUESTION: ${cleanQ}`,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
          temperature: 0.15,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              verdict: {
                type: Type.STRING,
                enum: ['AUTO_ACCEPT', 'ESCALATE_REVIEW', 'ABSTAIN_UNANSWERABLE'],
              },
              answer: { type: Type.STRING },
              citations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              followUpSuggestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['verdict', 'answer', 'citations'],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}');
      const gated = verifyCitationsAndRoute({
        proposedVerdict: parsed.verdict,
        proposedCitations: parsed.citations,
        retrievedIds,
        maxScore,
        hasUnknownClaimSignal: parsed.verdict === 'ABSTAIN_UNANSWERABLE',
      });

      return {
        question: cleanQ,
        verdict: gated.verdict,
        visualEvidenceStatus: gated.visualEvidenceStatus,
        answer:
          gated.verdict === 'ABSTAIN_UNANSWERABLE' && (!parsed.answer || parsed.answer.length < 10)
            ? 'The verified 2026 archive contains no record supporting that claim, so I am abstaining rather than guessing.'
            : String(parsed.answer || ''),
        citations: gated.validCitations.map((id) => {
          const r = recById.get(id);
          return { id: r.id, title: r.title, date: r.date, url: r.url };
        }),
        rejectedCitations: gated.rejectedCitations,
        mode: 'gemini-2.5-flash',
        model: 'gemini-2.5-flash',
        gateNote: gated.gateNote,
        followUpSuggestions: Array.isArray(parsed.followUpSuggestions)
          ? parsed.followUpSuggestions.slice(0, 3)
          : [],
      };
    } catch (err) {
      // Fall through cleanly to deterministic evidence engine with transparent mode note
      const det = buildDeterministicAnswer(cleanQ, matches, maxScore);
      const gated = verifyCitationsAndRoute({
        proposedVerdict: det.proposedVerdict,
        proposedCitations: det.proposedCitations,
        retrievedIds,
        maxScore,
      });
      return {
        question: cleanQ,
        verdict: gated.verdict,
        visualEvidenceStatus: gated.visualEvidenceStatus,
        answer: det.answer,
        citations: gated.validCitations.map((id) => {
          const r = recById.get(id);
          return { id: r.id, title: r.title, date: r.date, url: r.url };
        }),
        rejectedCitations: [],
        mode: 'deterministic-fallback',
        model: null,
        gateNote: `Live Gemini call unavailable (${err.message?.slice(0, 80) || 'error'}); seamlessly verified via deterministic grounded engine.`,
        followUpSuggestions: det.followUpSuggestions,
      };
    }
  }

  // Deterministic grounded mode (no API key needed for judges!)
  const det = buildDeterministicAnswer(cleanQ, matches, maxScore);
  const gated = verifyCitationsAndRoute({
    proposedVerdict: det.proposedVerdict,
    proposedCitations: det.proposedCitations,
    retrievedIds,
    maxScore,
  });

  return {
    question: cleanQ,
    verdict: gated.verdict,
    visualEvidenceStatus: gated.visualEvidenceStatus,
    answer: det.answer,
    citations: gated.validCitations.map((id) => {
      const r = recById.get(id);
      return { id: r.id, title: r.title, date: r.date, url: r.url };
    }),
    rejectedCitations: [],
    mode: 'deterministic-grounded',
    model: null,
    gateNote: `${gated.gateNote} (Zero-key grounded mode active; supply GEMINI_API_KEY for live Gemini 2.5 Flash synthesis.)`,
    followUpSuggestions: det.followUpSuggestions,
  };
}

export function renderArchiveMarkdown(archive, proof) {
  const lines = [
    `# ${archive.thesis.headline} — ${archive.author.name} (@${archive.author.handle}) 2026 Archive`,
    '',
    `> ${archive.thesis.subtitle}`,
    '',
    `- **Snapshot captured:** ${archive.snapshotDate}`,
    `- **Canonical SHA-256 Digest:** \`${proof.sha256}\``,
    `- **Solana Memo Payload:** \`${proof.memoPayload}\``,
    archive.solanaAnchor?.signature
      ? `- **Solana Devnet Seal:** https://explorer.solana.com/tx/${archive.solanaAnchor.signature}?cluster=devnet`
      : '- **Solana Devnet Seal:** Unanchored (run Seal Snapshot on Devnet in the app)',
    '',
    '## Verified 2026 Metrics',
    '',
    `| Metric | Value |`,
    `| --- | --- |`,
    `| Total Contributions | ${archive.metrics.totalContributions} |`,
    `| Commits | ${archive.metrics.totalCommits} |`,
    `| Repositories Created | ${archive.metrics.repositoriesCreated} |`,
    `| Active Coding Days | ${archive.metrics.activeDays} |`,
    `| Busiest Day | ${archive.metrics.busiestDay.date} (${archive.metrics.busiestDay.count} contributions) |`,
    `| Codebase Growth (Jan 3 → Dec 28) | ${archive.metrics.codebaseGrowthFactor}x (${archive.metrics.startBytes} B → ${archive.metrics.endBytes} B) |`,
    `| Quiet Exam Months (0 commits) | ${archive.metrics.quietMonths.join(', ')} |`,
    '',
    '## Curated 2026 Artifacts',
    '',
  ];

  for (const a of archive.artifacts) {
    lines.push(`### ${a.date} · ${a.title} (${a.status})`);
    lines.push(`- **Repository:** ${a.repoUrl}${a.liveUrl ? ` · **Live:** ${a.liveUrl}` : ''}`);
    lines.push(`- **Stack:** ${a.stack.join(', ')} (${(a.bytes / 1024).toFixed(1)} KB, ${a.commits} commits)`);
    lines.push(`- **Summary:** ${a.summary}`);
    lines.push(`- **Lesson:** ${a.lesson}`);
    lines.push('');
  }

  lines.push('## Letter to December 31, 2027');
  lines.push('');
  lines.push(archive.timeCapsuleLetter.salutation);
  lines.push('');
  for (const p of archive.timeCapsuleLetter.body) {
    lines.push(p);
    lines.push('');
  }
  lines.push(archive.timeCapsuleLetter.signoff);
  return lines.join('\n');
}
