import { describe, expect, test } from "bun:test";
import type { Json } from "@/lib/database.types";
import {
  createSupabaseTestEnvironment,
  createTestUser,
  deleteTestUsers,
  type SupabaseTestEnvironment,
  type TestUser,
} from "./supabase-test-environment";

type UsageSnapshot = {
  inputTokens: number;
  inputTextTokens: number;
  inputAudioTokens: number;
  cachedInputTokens: number;
  cachedInputTextTokens: number;
  cachedInputAudioTokens: number;
  outputTokens: number;
  outputTextTokens: number;
  outputAudioTokens: number;
  totalTokens: number;
  transcriptionSeconds: number;
  transcript: Json[];
};

const emptySnapshot: UsageSnapshot = {
  inputTokens: 0,
  inputTextTokens: 0,
  inputAudioTokens: 0,
  cachedInputTokens: 0,
  cachedInputTextTokens: 0,
  cachedInputAudioTokens: 0,
  outputTokens: 0,
  outputTextTokens: 0,
  outputAudioTokens: 0,
  totalTokens: 0,
  transcriptionSeconds: 0,
  transcript: [],
};

function rpcSnapshot(snapshot: UsageSnapshot) {
  return {
    p_input_tokens: snapshot.inputTokens,
    p_input_text_tokens: snapshot.inputTextTokens,
    p_input_audio_tokens: snapshot.inputAudioTokens,
    p_cached_input_tokens: snapshot.cachedInputTokens,
    p_cached_input_text_tokens: snapshot.cachedInputTextTokens,
    p_cached_input_audio_tokens: snapshot.cachedInputAudioTokens,
    p_output_tokens: snapshot.outputTokens,
    p_output_text_tokens: snapshot.outputTextTokens,
    p_output_audio_tokens: snapshot.outputAudioTokens,
    p_total_tokens: snapshot.totalTokens,
    p_transcription_seconds: snapshot.transcriptionSeconds,
    p_transcript_json: snapshot.transcript,
  };
}

async function prepareUser(
  environment: SupabaseTestEnvironment,
  label: string,
  grantedSeconds: number,
) {
  const user = await createTestUser(environment, `voice-${label}`);
  const { error: quotaCreationError } = await user.client.rpc("get_remaining_seconds");
  expect(quotaCreationError).toBeNull();

  const { error: quotaUpdateError } = await environment.admin
    .from("voice_quotas")
    .update({
      granted_seconds: grantedSeconds,
      used_seconds: 0,
      reserved_seconds: 0,
    })
    .eq("user_id", user.id);
  expect(quotaUpdateError).toBeNull();
  return user;
}

async function startAndActivate(user: TestUser) {
  const { data: started, error: startError } = await user.client.rpc(
    "start_voice_session",
    { p_language: "de" },
  );
  expect(startError).toBeNull();
  expect(started).toHaveLength(1);

  const sessionId = started![0].session_id;
  const { error: activationError } = await user.client.rpc("activate_voice_session", {
    p_session_id: sessionId,
    p_provider_session_id: `integration-${crypto.randomUUID()}`,
    p_model: "integration-test",
    p_voice: "integration-test",
    p_transcription_model: "integration-test",
  });
  expect(activationError).toBeNull();
  return sessionId;
}

async function heartbeat(user: TestUser, sessionId: string, snapshot: UsageSnapshot) {
  const { data, error } = await user.client.rpc("heartbeat_voice_session", {
    p_session_id: sessionId,
    ...rpcSnapshot(snapshot),
  });
  expect(error).toBeNull();
  expect(data).toHaveLength(1);
  return data![0];
}

async function finalize(
  user: TestUser,
  sessionId: string,
  snapshot: UsageSnapshot,
  endReason = "integration_test",
) {
  const { data, error } = await user.client.rpc("finalize_voice_session", {
    p_session_id: sessionId,
    p_status: "completed",
    p_end_reason: endReason,
    ...rpcSnapshot(snapshot),
  });
  expect(error).toBeNull();
  expect(data).toHaveLength(1);
  return data![0];
}

async function backdateActiveSession(
  environment: SupabaseTestEnvironment,
  sessionId: string,
  elapsedAtCheckpoint: number,
) {
  const startedAt = new Date(Date.now() - 50_000);
  const checkpointAt = new Date(startedAt.getTime() + elapsedAtCheckpoint * 1_000);
  const { error } = await environment.admin
    .from("voice_sessions")
    .update({
      started_at: startedAt.toISOString(),
      last_heartbeat_at: checkpointAt.toISOString(),
    })
    .eq("id", sessionId);
  expect(error).toBeNull();
}

async function withVoiceUser(
  label: string,
  grantedSeconds: number,
  run: (environment: SupabaseTestEnvironment, user: TestUser) => Promise<void>,
) {
  const environment = createSupabaseTestEnvironment();
  const users: TestUser[] = [];
  try {
    const user = await prepareUser(environment, label, grantedSeconds);
    users.push(user);
    await run(environment, user);
  } finally {
    await deleteTestUsers(environment, users);
  }
}

describe("voice session persistence", () => {
  test("grants a new user the 180-second default exactly once", async () => {
    const environment = createSupabaseTestEnvironment();
    const users: TestUser[] = [];

    try {
      const user = await createTestUser(environment, "default-quota");
      users.push(user);

      const first = await user.client.rpc("get_remaining_seconds");
      const second = await user.client.rpc("get_remaining_seconds");
      expect(first.error).toBeNull();
      expect(second.error).toBeNull();
      expect(first.data).toBe(180);
      expect(second.data).toBe(180);

      const { data: quota, error } = await environment.admin
        .from("voice_quotas")
        .select("granted_seconds, used_seconds, reserved_seconds")
        .eq("user_id", user.id)
        .single();

      expect(error).toBeNull();
      expect(quota).toEqual({
        granted_seconds: 180,
        used_seconds: 0,
        reserved_seconds: 0,
      });
    } finally {
      await deleteTestUsers(environment, users);
    }
  });

  test("finishes the conversation when its small reservation expires", async () => {
    await withVoiceUser("quota-expiry", 1, async (environment, user) => {
      const sessionId = await startAndActivate(user);
      await new Promise((resolve) => setTimeout(resolve, 1_250));

      const result = await heartbeat(user, sessionId, emptySnapshot);
      expect(result.session_remaining_seconds).toBe(0);

      const [{ data: session }, { data: quota }] = await Promise.all([
        environment.admin
          .from("voice_sessions")
          .select("status, charged_seconds, end_reason")
          .eq("id", sessionId)
          .single(),
        environment.admin
          .from("voice_quotas")
          .select("used_seconds, reserved_seconds")
          .eq("user_id", user.id)
          .single(),
      ]);
      expect(session).toEqual({
        status: "completed",
        charged_seconds: 1,
        end_reason: "quota_exhausted",
      });
      expect(quota).toEqual({ used_seconds: 1, reserved_seconds: 0 });
    });
  });

  test("preserves the last heartbeat checkpoint after the tab disappears", async () => {
    await withVoiceUser("tab-close", 8, async (environment, user) => {
      const sessionId = await startAndActivate(user);
      const snapshot: UsageSnapshot = {
        inputTokens: 12,
        inputTextTokens: 2,
        inputAudioTokens: 10,
        cachedInputTokens: 3,
        cachedInputTextTokens: 1,
        cachedInputAudioTokens: 2,
        outputTokens: 9,
        outputTextTokens: 1,
        outputAudioTokens: 8,
        totalTokens: 21,
        transcriptionSeconds: 1.75,
        transcript: [
          {
            id: "checkpoint-user",
            role: "user",
            text: "Hallo",
            createdAt: "2026-12-02T10:00:00.000Z",
          },
        ],
      };
      await heartbeat(user, sessionId, snapshot);
      await backdateActiveSession(environment, sessionId, 3);

      const { error: recoveryError } = await user.client.rpc("get_remaining_seconds");
      expect(recoveryError).toBeNull();

      const { data: session, error } = await environment.admin
        .from("voice_sessions")
        .select(
          "status, end_reason, charged_seconds, total_tokens, transcription_seconds, transcript_json",
        )
        .eq("id", sessionId)
        .single();
      expect(error).toBeNull();
      expect(session).toMatchObject({
        status: "abandoned",
        end_reason: "heartbeat_timeout_recovered",
        charged_seconds: 3,
        total_tokens: 21,
        transcription_seconds: 1.75,
        transcript_json: snapshot.transcript,
      });
    });
  });

  test("recovers the session and quota after the connection stops heartbeating", async () => {
    await withVoiceUser("network-cut", 6, async (environment, user) => {
      const sessionId = await startAndActivate(user);
      await backdateActiveSession(environment, sessionId, 2);

      const { data: remaining, error } = await user.client.rpc("get_remaining_seconds");
      expect(error).toBeNull();
      expect(remaining).toBe(4);

      const [{ data: session }, { data: quota }] = await Promise.all([
        environment.admin
          .from("voice_sessions")
          .select("status, charged_seconds, end_reason")
          .eq("id", sessionId)
          .single(),
        environment.admin
          .from("voice_quotas")
          .select("used_seconds, reserved_seconds")
          .eq("user_id", user.id)
          .single(),
      ]);
      expect(session).toEqual({
        status: "abandoned",
        charged_seconds: 2,
        end_reason: "heartbeat_timeout_recovered",
      });
      expect(quota).toEqual({ used_seconds: 2, reserved_seconds: 0 });
    });
  });

  test("can start a new conversation immediately after finalizing one", async () => {
    await withVoiceUser("restart", 3, async (environment, user) => {
      const firstSessionId = await startAndActivate(user);
      await finalize(user, firstSessionId, emptySnapshot, "user_hangup");

      const { data: second, error } = await user.client.rpc("start_voice_session", {
        p_language: "de",
      });
      expect(error).toBeNull();
      expect(second).toHaveLength(1);
      expect(second![0].session_id).not.toBe(firstSessionId);

      const { data: firstSession } = await environment.admin
        .from("voice_sessions")
        .select("status")
        .eq("id", firstSessionId)
        .single();
      expect(firstSession?.status).toBe("completed");
    });
  });

  test("stores cumulative usage and the latest transcript snapshot", async () => {
    await withVoiceUser("usage", 5, async (environment, user) => {
      const sessionId = await startAndActivate(user);
      const snapshot: UsageSnapshot = {
        inputTokens: 30,
        inputTextTokens: 4,
        inputAudioTokens: 26,
        cachedInputTokens: 8,
        cachedInputTextTokens: 2,
        cachedInputAudioTokens: 6,
        outputTokens: 20,
        outputTextTokens: 3,
        outputAudioTokens: 17,
        totalTokens: 50,
        transcriptionSeconds: 2.5,
        transcript: [
          {
            id: "usage-user",
            role: "user",
            text: "Wie geht es dir?",
            createdAt: "2026-12-02T10:00:00.000Z",
          },
          {
            id: "usage-assistant",
            role: "assistant",
            text: "Mir geht es gut.",
            createdAt: "2026-12-02T10:00:01.000Z",
          },
        ],
      };
      await heartbeat(user, sessionId, snapshot);
      await finalize(user, sessionId, snapshot);

      const { data: session, error } = await environment.admin
        .from("voice_sessions")
        .select(
          "input_tokens, input_text_tokens, input_audio_tokens, cached_input_tokens, cached_input_text_tokens, cached_input_audio_tokens, output_tokens, output_text_tokens, output_audio_tokens, total_tokens, transcription_seconds, transcript_json",
        )
        .eq("id", sessionId)
        .single();
      expect(error).toBeNull();
      expect(session).toEqual({
        input_tokens: 30,
        input_text_tokens: 4,
        input_audio_tokens: 26,
        cached_input_tokens: 8,
        cached_input_text_tokens: 2,
        cached_input_audio_tokens: 6,
        output_tokens: 20,
        output_text_tokens: 3,
        output_audio_tokens: 17,
        total_tokens: 50,
        transcription_seconds: 2.5,
        transcript_json: snapshot.transcript,
      });
    });
  });

  test("does not charge the reservation twice when finalize is retried", async () => {
    await withVoiceUser("double-finalize", 6, async (environment, user) => {
      const sessionId = await startAndActivate(user);
      const { error: clockError } = await environment.admin
        .from("voice_sessions")
        .update({ started_at: new Date(Date.now() - 2_000).toISOString() })
        .eq("id", sessionId);
      expect(clockError).toBeNull();

      const first = await finalize(user, sessionId, emptySnapshot);
      const { data: quotaAfterFirst } = await environment.admin
        .from("voice_quotas")
        .select("used_seconds, reserved_seconds")
        .eq("user_id", user.id)
        .single();

      const lateSnapshot: UsageSnapshot = {
        ...emptySnapshot,
        outputTokens: 4,
        outputAudioTokens: 4,
        totalTokens: 4,
      };
      const second = await finalize(user, sessionId, lateSnapshot, "retry");
      const { data: quotaAfterSecond } = await environment.admin
        .from("voice_quotas")
        .select("used_seconds, reserved_seconds")
        .eq("user_id", user.id)
        .single();
      const { data: session } = await environment.admin
        .from("voice_sessions")
        .select("output_tokens, total_tokens")
        .eq("id", sessionId)
        .single();

      expect(second.charged_seconds).toBe(first.charged_seconds);
      expect(quotaAfterSecond).toEqual(quotaAfterFirst);
      expect(quotaAfterSecond?.reserved_seconds).toBe(0);
      expect(session).toEqual({ output_tokens: 4, total_tokens: 4 });
    });
  });

  test("does not let an older heartbeat overwrite a newer checkpoint", async () => {
    await withVoiceUser("checkpoint-order", 8, async (environment, user) => {
      const sessionId = await startAndActivate(user);
      const latestSnapshot: UsageSnapshot = {
        inputTokens: 20,
        inputTextTokens: 4,
        inputAudioTokens: 16,
        cachedInputTokens: 5,
        cachedInputTextTokens: 1,
        cachedInputAudioTokens: 4,
        outputTokens: 12,
        outputTextTokens: 2,
        outputAudioTokens: 10,
        totalTokens: 32,
        transcriptionSeconds: 2,
        transcript: [
          {
            id: "ordered-user",
            role: "user",
            text: "Hallo",
            createdAt: "2026-12-02T10:00:00.000Z",
          },
          {
            id: "ordered-assistant",
            role: "assistant",
            text: "Guten Tag",
            createdAt: "2026-12-02T10:00:01.000Z",
          },
        ],
      };
      const olderSnapshot: UsageSnapshot = {
        ...emptySnapshot,
        inputTokens: 5,
        inputAudioTokens: 5,
        outputTokens: 3,
        outputAudioTokens: 3,
        totalTokens: 8,
        transcriptionSeconds: 0.5,
        transcript: [latestSnapshot.transcript[0]],
      };

      await heartbeat(user, sessionId, latestSnapshot);
      await heartbeat(user, sessionId, olderSnapshot);

      const { data: session, error } = await environment.admin
        .from("voice_sessions")
        .select(
          "input_tokens, output_tokens, total_tokens, transcription_seconds, transcript_json",
        )
        .eq("id", sessionId)
        .single();
      expect(error).toBeNull();
      expect(session).toEqual({
        input_tokens: 20,
        output_tokens: 12,
        total_tokens: 32,
        transcription_seconds: 2,
        transcript_json: latestSnapshot.transcript,
      });
    });
  });

  test("keeps stale-session recovery idempotent when it is requested twice", async () => {
    await withVoiceUser("recovery-retry", 7, async (environment, user) => {
      const sessionId = await startAndActivate(user);
      await backdateActiveSession(environment, sessionId, 2);

      const first = await user.client.rpc("get_remaining_seconds");
      const second = await user.client.rpc("get_remaining_seconds");
      expect(first.error).toBeNull();
      expect(second.error).toBeNull();
      expect(first.data).toBe(5);
      expect(second.data).toBe(5);

      const { data: quota, error } = await environment.admin
        .from("voice_quotas")
        .select("used_seconds, reserved_seconds")
        .eq("user_id", user.id)
        .single();
      expect(error).toBeNull();
      expect(quota).toEqual({ used_seconds: 2, reserved_seconds: 0 });
    });
  });

  test("keeps an extra heartbeat after quota completion harmless", async () => {
    await withVoiceUser("late-heartbeat", 1, async (environment, user) => {
      const sessionId = await startAndActivate(user);
      await new Promise((resolve) => setTimeout(resolve, 1_250));

      const first = await heartbeat(user, sessionId, emptySnapshot);
      const second = await heartbeat(user, sessionId, emptySnapshot);
      expect(first.session_remaining_seconds).toBe(0);
      expect(second.session_remaining_seconds).toBe(0);

      const { data: quota, error } = await environment.admin
        .from("voice_quotas")
        .select("used_seconds, reserved_seconds")
        .eq("user_id", user.id)
        .single();
      expect(error).toBeNull();
      expect(quota).toEqual({ used_seconds: 1, reserved_seconds: 0 });
    });
  });

  test("prevents another user from heartbeating or finalizing the session", async () => {
    const environment = createSupabaseTestEnvironment();
    const users: TestUser[] = [];
    try {
      const owner = await prepareUser(environment, "session-owner", 5);
      users.push(owner);
      const attacker = await prepareUser(environment, "session-attacker", 5);
      users.push(attacker);
      const sessionId = await startAndActivate(owner);

      const heartbeatAttempt = await attacker.client.rpc("heartbeat_voice_session", {
        p_session_id: sessionId,
        ...rpcSnapshot({
          ...emptySnapshot,
          totalTokens: 999,
        }),
      });
      const finalizeAttempt = await attacker.client.rpc("finalize_voice_session", {
        p_session_id: sessionId,
        p_status: "completed",
        p_end_reason: "unauthorized",
        ...rpcSnapshot(emptySnapshot),
      });
      expect(heartbeatAttempt.error?.message).toContain("Voice session not found");
      expect(finalizeAttempt.error?.message).toContain("Voice session not found");

      const { data: session, error } = await environment.admin
        .from("voice_sessions")
        .select("status, total_tokens")
        .eq("id", sessionId)
        .single();
      expect(error).toBeNull();
      expect(session).toEqual({ status: "active", total_tokens: 0 });
    } finally {
      await deleteTestUsers(environment, users);
    }
  });

  test("stores one owner-only session review idempotently", async () => {
    const environment = createSupabaseTestEnvironment();
    const users: TestUser[] = [];
    try {
      const owner = await prepareUser(environment, "review-owner", 5);
      users.push(owner);
      const attacker = await prepareUser(environment, "review-attacker", 5);
      users.push(attacker);
      const sessionId = await startAndActivate(owner);
      const transcript = [
        {
          id: "review-user",
          role: "user",
          text: "Ich habe gestern ins Kino gegangen.",
          createdAt: "2026-12-03T10:00:00.000Z",
        },
      ];
      await finalize(owner, sessionId, { ...emptySnapshot, transcript });

      const source = await owner.client.rpc("get_voice_session_review_source", {
        p_session_id: sessionId,
      });
      expect(source.error).toBeNull();
      expect(source.data).toEqual([
        {
          language: "de",
          transcript_json: transcript,
          review_json: null,
        },
      ]);

      const firstReview = {
        summaryAr: "محادثة جيدة مع خطأ مهم واحد.",
        strengths: ["حاولت استخدام الماضي."],
        corrections: [],
        reviewPoints: ["راجع صيغة الماضي مع sein."],
        nextPracticeAr: "تحدث عن نشاط فعلته أمس.",
      };
      const saved = await owner.client.rpc("save_voice_session_review", {
        p_session_id: sessionId,
        p_review_json: firstReview,
        p_review_model: "integration-review-model",
      });
      expect(saved.error).toBeNull();
      expect(saved.data).toEqual(firstReview);

      const retried = await owner.client.rpc("save_voice_session_review", {
        p_session_id: sessionId,
        p_review_json: { summaryAr: "must not replace the first review" },
        p_review_model: "different-model",
      });
      expect(retried.error).toBeNull();
      expect(retried.data).toEqual(firstReview);

      const attackerSource = await attacker.client.rpc(
        "get_voice_session_review_source",
        { p_session_id: sessionId },
      );
      expect(attackerSource.error).toBeNull();
      expect(attackerSource.data).toEqual([]);

      const attackerSave = await attacker.client.rpc("save_voice_session_review", {
        p_session_id: sessionId,
        p_review_json: { summaryAr: "unauthorized" },
        p_review_model: "attacker-model",
      });
      expect(attackerSave.error?.message).toContain(
        "Completed voice session not found",
      );

      const { data: stored, error: storedError } = await environment.admin
        .from("voice_sessions")
        .select("review_json, review_model, reviewed_at")
        .eq("id", sessionId)
        .single();
      expect(storedError).toBeNull();
      expect(stored).toMatchObject({
        review_json: firstReview,
        review_model: "integration-review-model",
      });
      expect(stored?.reviewed_at).toBeString();
    } finally {
      await deleteTestUsers(environment, users);
    }
  });

  test("serializes concurrent finalize requests without double charging", async () => {
    await withVoiceUser("concurrent-finalize", 6, async (environment, user) => {
      const sessionId = await startAndActivate(user);
      await new Promise((resolve) => setTimeout(resolve, 1_250));
      const firstSnapshot: UsageSnapshot = {
        ...emptySnapshot,
        outputTokens: 2,
        outputAudioTokens: 2,
        totalTokens: 2,
        transcript: [
          {
            id: "concurrent-user",
            role: "user",
            text: "Hallo",
            createdAt: "2026-12-02T10:00:00.000Z",
          },
        ],
      };
      const secondSnapshot: UsageSnapshot = {
        ...emptySnapshot,
        outputTokens: 4,
        outputAudioTokens: 4,
        totalTokens: 4,
        transcript: [
          ...firstSnapshot.transcript,
          {
            id: "concurrent-assistant",
            role: "assistant",
            text: "Guten Tag",
            createdAt: "2026-12-02T10:00:01.000Z",
          },
        ],
      };

      const [first, second] = await Promise.all([
        finalize(user, sessionId, firstSnapshot, "concurrent_first"),
        finalize(user, sessionId, secondSnapshot, "concurrent_second"),
      ]);

      const [{ data: session }, { data: quota }] = await Promise.all([
        environment.admin
          .from("voice_sessions")
          .select("status, charged_seconds, total_tokens, transcript_json")
          .eq("id", sessionId)
          .single(),
        environment.admin
          .from("voice_quotas")
          .select("used_seconds, reserved_seconds")
          .eq("user_id", user.id)
          .single(),
      ]);
      expect(first.charged_seconds).toBe(second.charged_seconds);
      expect(session).toMatchObject({
        status: "completed",
        total_tokens: 4,
        transcript_json: secondSnapshot.transcript,
      });
      expect(quota).toEqual({
        used_seconds: session!.charged_seconds,
        reserved_seconds: 0,
      });
    });
  });

  test("rejects a negative usage checkpoint without mutating the session", async () => {
    await withVoiceUser("invalid-usage", 5, async (environment, user) => {
      const sessionId = await startAndActivate(user);
      const result = await user.client.rpc("heartbeat_voice_session", {
        p_session_id: sessionId,
        ...rpcSnapshot({ ...emptySnapshot, totalTokens: -1 }),
      });
      expect(result.error?.message).toContain(
        "Voice session usage values must be non-negative",
      );

      const { data: session, error } = await environment.admin
        .from("voice_sessions")
        .select("status, total_tokens")
        .eq("id", sessionId)
        .single();
      expect(error).toBeNull();
      expect(session).toEqual({ status: "active", total_tokens: 0 });
    });
  });

  test("releases an unactivated setup timeout without charging usage", async () => {
    await withVoiceUser("setup-timeout", 4, async (environment, user) => {
      const { data: started, error: startError } = await user.client.rpc(
        "start_voice_session",
        { p_language: "de" },
      );
      expect(startError).toBeNull();
      const sessionId = started![0].session_id;
      const { error: clockError } = await environment.admin
        .from("voice_sessions")
        .update({ created_at: new Date(Date.now() - 130_000).toISOString() })
        .eq("id", sessionId);
      expect(clockError).toBeNull();

      const { data: remaining, error: recoveryError } = await user.client.rpc(
        "get_remaining_seconds",
      );
      expect(recoveryError).toBeNull();
      expect(remaining).toBe(4);

      const [{ data: session }, { data: quota }] = await Promise.all([
        environment.admin
          .from("voice_sessions")
          .select("status, charged_seconds, end_reason")
          .eq("id", sessionId)
          .single(),
        environment.admin
          .from("voice_quotas")
          .select("used_seconds, reserved_seconds")
          .eq("user_id", user.id)
          .single(),
      ]);
      expect(session).toEqual({
        status: "abandoned",
        charged_seconds: 0,
        end_reason: "setup_timeout_recovered",
      });
      expect(quota).toEqual({ used_seconds: 0, reserved_seconds: 0 });
    });
  });

  test("does not reserve quota twice while another session is open", async () => {
    await withVoiceUser("duplicate-open", 5, async (environment, user) => {
      await startAndActivate(user);

      const duplicate = await user.client.rpc("start_voice_session", {
        p_language: "de",
      });
      expect(duplicate.error?.message).toContain("A voice session is already open");

      const { data: quota, error } = await environment.admin
        .from("voice_quotas")
        .select("used_seconds, reserved_seconds")
        .eq("user_id", user.id)
        .single();
      expect(error).toBeNull();
      expect(quota).toEqual({ used_seconds: 0, reserved_seconds: 5 });
    });
  });

  test("accepts one insert-only rating for the session owner", async () => {
    const environment = createSupabaseTestEnvironment();
    const users: TestUser[] = [];
    try {
      const owner = await prepareUser(environment, "feedback-owner", 5);
      users.push(owner);
      const attacker = await prepareUser(environment, "feedback-attacker", 5);
      users.push(attacker);
      const sessionId = await startAndActivate(owner);
      await finalize(owner, sessionId, emptySnapshot);

      const inserted = await owner.client.from("voice_session_feedback").insert({
        session_id: sessionId,
        rating: 5,
        feedback: "The conversation felt natural.",
      });
      expect(inserted.error).toBeNull();

      const duplicate = await owner.client.from("voice_session_feedback").insert({
        session_id: sessionId,
        rating: 4,
      });
      expect(duplicate.error?.code).toBe("23505");

      const unauthorized = await attacker.client
        .from("voice_session_feedback")
        .insert({ session_id: sessionId, rating: 1 });
      expect(unauthorized.error?.code).toBe("23503");

      const invalidRating = await attacker.client
        .from("voice_session_feedback")
        .insert({ session_id: await startAndActivate(attacker), rating: 6 });
      expect(invalidRating.error?.code).toBe("23514");

      const update = await owner.client
        .from("voice_session_feedback")
        .update({ rating: 1 })
        .eq("session_id", sessionId);
      expect(update.error?.code).toBe("42501");

      const { data: stored, error } = await environment.admin
        .from("voice_session_feedback")
        .select("user_id, rating, feedback")
        .eq("session_id", sessionId)
        .single();
      expect(error).toBeNull();
      expect(stored).toEqual({
        user_id: owner.id,
        rating: 5,
        feedback: "The conversation felt natural.",
      });
    } finally {
      await deleteTestUsers(environment, users);
    }
  });
});
