# Deterministic `SHRP` replay (`shimu.web.replay`)

Records, verifies, and scrubs SHA-256 hash-chained, CRC-checked binary execution traces (`SHRP`, magic `0x50524853`, version `1`) covering HTTP requests, DeltaDB mutations, KDB1/KSTG frames, stage inputs, and Kuda `--tape` markers. Used by `shimu replay <verify|scrub> <trace.shrp> [--seq N]` ([`cmd/shimu/replay_cmd.kd`](../../cmd/shimu/replay_cmd.kd)).

## Format and state machine

- **`ReplayState` (`@fsm`):** `Idle` → `Recording` → `Sealed` → `Replaying` → `Verified` (any integrity failure transitions fail-closed to `Diverged`).
- **`EventKind`:** `HttpRequest`, `DeltaDbMutation`, `GraphKdbFrame`, `StageKstgFrame`, `TapeMarker`, `StageInput`, `StageKdbFrame`.
- **Bounds:** `MAX_RECORDS = 32`, `MAX_PAYLOAD_LEN = 1024`, `SHRP_HEADER_SIZE = 48`, `SHRP_REC_FIXED_SIZE = 48`, `SHRP_MAX_ENCODED_LEN = 34352`.

## Key APIs

- **Recording:** `ReplayRecorder` (`Init`, `Reset`, `Start`, `Record`, `Seal`, `FinalHash`, `Encode`, `LoadBytes`, `LoadFile`), `EncodeRecord`, `EncodeTrace`, `ComputeChainHash`.
- **Verification & scrubbing:** `ReplaySession` (`Init`, `Reset`, `LoadBytes`, `LoadFile`, `VerifyChain`, `InitFromRecorder`, `CurrentIndex`, `CurrentRecord`, `StepForward`, `StepBackward`, `SeekSeq`, `VerifyDeterminism`), `DecodeTrace`, `VerifyTrace`.
- **Payload codecs:** `EncodeMutationPayload` / `DecodeMutationPayload`, `NewStageInput` / `EncodeStageInputPayload` / `DecodeStageInputPayload`.
- **Kuda `--tape` bridge:** `RecordWithTape(...)` and `ReplayWithTape(...)` (requires `/proc:exec`; validated with Kuda `v0.21.0` `--tape` including `nanosleep` syscall `35` + `EINTR` handling).

## Formal proofs and tests

`replay.protocol` checks `VerifyTrace` (`checkHeader` → `checkRecords` → `markVerified`). Four SMT `verify` blocks prove bounded record admission, fail-closed divergence on bad CRC/chain/seq, strict sequence monotonicity, and valid FSM transitions.

```sh
kuda verify --protocol web/replay/replay.protocol web/replay
kuda test web/replay
```
