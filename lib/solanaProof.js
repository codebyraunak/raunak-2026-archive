import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
} from '@solana/web3.js';

export const MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
export const DEFAULT_DEVNET_RPC = process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com';

function createConnection(rpcUrl = DEFAULT_DEVNET_RPC) {
  return new Connection(rpcUrl, {
    commitment: 'confirmed',
    confirmTransactionInitialTimeout: 25000,
  });
}

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)),
  ]);
}

export async function getDevnetStatus() {
  const connection = createConnection();
  try {
    const [slot, epochInfo, latestBlockhash] = await withTimeout(
      Promise.all([
        connection.getSlot('confirmed'),
        connection.getEpochInfo('confirmed'),
        connection.getLatestBlockhash('confirmed'),
      ]),
      6500,
      'Solana Devnet RPC'
    );
    return {
      reachable: true,
      cluster: 'devnet',
      rpcEndpoint: DEFAULT_DEVNET_RPC,
      memoProgramId: MEMO_PROGRAM_ID.toBase58(),
      slot,
      epoch: epochInfo.epoch,
      blockHeight: epochInfo.blockHeight,
      latestBlockhash: latestBlockhash.blockhash,
      checkedAt: new Date().toISOString(),
    };
  } catch (err) {
    return {
      reachable: false,
      cluster: 'devnet',
      rpcEndpoint: DEFAULT_DEVNET_RPC,
      memoProgramId: MEMO_PROGRAM_ID.toBase58(),
      error: err.message || 'Unable to reach Solana Devnet RPC',
      checkedAt: new Date().toISOString(),
    };
  }
}

/**
 * Anchors a canonical archive SHA-256 memo on Solana Devnet using SPL Memo Program.
 * Uses SOLANA_DEVNET_KEYPAIR env JSON array if provided, otherwise generates an ephemeral
 * Devnet keypair and requests a free 0.05 SOL Devnet airdrop.
 */
export async function sealMemoOnDevnet(memoPayload) {
  const connection = createConnection();
  let payer;
  let usedConfiguredKeypair = false;

  if (process.env.SOLANA_DEVNET_KEYPAIR) {
    try {
      const secret = Uint8Array.from(JSON.parse(process.env.SOLANA_DEVNET_KEYPAIR));
      payer = Keypair.fromSecretKey(secret);
      usedConfiguredKeypair = true;
    } catch {
      payer = Keypair.generate();
    }
  } else {
    payer = Keypair.generate();
  }

  let balance = 0;
  try {
    balance = await withTimeout(connection.getBalance(payer.publicKey, 'confirmed'), 6000, 'getBalance');
  } catch (err) {
    return {
      ok: false,
      status: 'rpc_unreachable',
      error: err.message,
      memoPayload,
      memoProgramId: MEMO_PROGRAM_ID.toBase58(),
    };
  }

  if (balance < 10_000) {
    try {
      const airdropSig = await withTimeout(
        connection.requestAirdrop(payer.publicKey, Math.round(0.05 * LAMPORTS_PER_SOL)),
        12000,
        'Devnet airdrop'
      );
      const bh = await connection.getLatestBlockhash('confirmed');
      await withTimeout(
        connection.confirmTransaction({ signature: airdropSig, ...bh }, 'confirmed'),
        15000,
        'Airdrop confirmation'
      );
    } catch (err) {
      return {
        ok: false,
        status: 'faucet_rate_limited',
        error:
          'Solana Devnet public faucet is currently rate-limiting automated airdrops from shared IPs. You can still seal using a connected Devnet wallet or verify any existing Devnet transaction signature below.',
        details: err.message,
        ephemeralPubkey: payer.publicKey.toBase58(),
        memoPayload,
        memoProgramId: MEMO_PROGRAM_ID.toBase58(),
      };
    }
  }

  try {
    const memoIx = new TransactionInstruction({
      keys: [{ pubkey: payer.publicKey, isSigner: true, isWritable: false }],
      programId: MEMO_PROGRAM_ID,
      data: Buffer.from(memoPayload, 'utf8'),
    });

    const tx = new Transaction().add(memoIx);
    const signature = await withTimeout(
      sendAndConfirmTransaction(connection, tx, [payer], { commitment: 'confirmed' }),
      25000,
      'Memo transaction'
    );

    const confirmedTx = await withTimeout(
      connection.getTransaction(signature, {
        commitment: 'confirmed',
        maxSupportedTransactionVersion: 0,
      }),
      8000,
      'getTransaction'
    );

    return {
      ok: true,
      status: 'sealed',
      cluster: 'devnet',
      signature,
      slot: confirmedTx?.slot ?? null,
      blockTime: confirmedTx?.blockTime ? new Date(confirmedTx.blockTime * 1000).toISOString() : new Date().toISOString(),
      signer: payer.publicKey.toBase58(),
      usedConfiguredKeypair,
      memoPayload,
      memoProgramId: MEMO_PROGRAM_ID.toBase58(),
      explorerUrl: `https://explorer.solana.com/tx/${signature}?cluster=devnet`,
    };
  } catch (err) {
    return {
      ok: false,
      status: 'tx_failed',
      error: err.message || 'Transaction submission failed',
      memoPayload,
      memoProgramId: MEMO_PROGRAM_ID.toBase58(),
    };
  }
}

/**
 * Independently verifies a Solana Devnet transaction signature against expected SHA-256.
 */
export async function verifySealOnDevnet(signature, expectedSha256) {
  const sig = String(signature || '').trim();
  if (!sig || sig.length < 32 || sig.length > 128 || !/^[1-9A-HJ-NP-Za-km-z]+$/.test(sig)) {
    return {
      verified: false,
      verdict: 'ABSTAIN_UNANSWERABLE',
      error: 'Invalid Solana base58 transaction signature format.',
      signature: sig,
      expectedSha256,
    };
  }

  const connection = createConnection();
  try {
    const tx = await withTimeout(
      connection.getTransaction(sig, {
        commitment: 'confirmed',
        maxSupportedTransactionVersion: 0,
      }),
      8000,
      'Solana getTransaction'
    );

    if (!tx) {
      return {
        verified: false,
        verdict: 'ABSTAIN_UNANSWERABLE',
        error: 'Transaction not found on Solana Devnet.',
        signature: sig,
        expectedSha256,
        explorerUrl: `https://explorer.solana.com/tx/${sig}?cluster=devnet`,
      };
    }

    const logs = tx.meta?.logMessages || [];
    let onChainMemo = null;

    // Extract from SPL Memo program log: Program log: Memo (len N): "..."
    for (const line of logs) {
      const m = line.match(/Program log: Memo \(len \d+\): "(.+)"$/);
      if (m) {
        onChainMemo = m[1];
        break;
      }
    }

    // Fallback: inspect raw instruction bytes for Memo program
    if (!onChainMemo) {
      const accountKeys = tx.transaction.message.staticAccountKeys || [];
      const compiledIxs = tx.transaction.message.compiledInstructions || [];
      for (const ix of compiledIxs) {
        const progKey = accountKeys[ix.programIdIndex];
        if (progKey && progKey.toBase58() === MEMO_PROGRAM_ID.toBase58()) {
          onChainMemo = Buffer.from(ix.data).toString('utf8');
          break;
        }
      }
    }

    const shaMatch = onChainMemo ? onChainMemo.match(/sha256:([a-f0-9]{64})/i) : null;
    const extractedSha256 = shaMatch ? shaMatch[1].toLowerCase() : null;
    const matches = Boolean(extractedSha256 && extractedSha256 === expectedSha256.toLowerCase());

    return {
      verified: matches,
      verdict: matches ? 'AUTO_ACCEPT' : onChainMemo ? 'ESCALATE_REVIEW' : 'ABSTAIN_UNANSWERABLE',
      signature: sig,
      slot: tx.slot,
      blockTime: tx.blockTime ? new Date(tx.blockTime * 1000).toISOString() : null,
      onChainMemo,
      extractedSha256,
      expectedSha256,
      explorerUrl: `https://explorer.solana.com/tx/${sig}?cluster=devnet`,
      message: matches
        ? 'Bit-for-bit match: on-chain Solana Devnet memo SHA-256 matches the live 2026 Archive manifest.'
        : onChainMemo
          ? 'On-chain memo found, but its SHA-256 digest differs from the current archive manifest.'
          : 'Transaction exists on Solana Devnet, but no SPL Memo payload was found.',
    };
  } catch (err) {
    return {
      verified: false,
      verdict: 'ABSTAIN_UNANSWERABLE',
      error: err.message || 'Solana Devnet verification failed.',
      signature: sig,
      expectedSha256,
      explorerUrl: `https://explorer.solana.com/tx/${sig}?cluster=devnet`,
    };
  }
}
