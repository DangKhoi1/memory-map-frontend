export interface VoiceRecorderSession {
  stop: () => Promise<string | null>;
}

const AUDIO_MIME_CANDIDATES = [
  "audio/mp4",
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/ogg;codecs=opus",
];

export function isVoiceRecordingSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== "undefined"
  );
}

export async function startVoiceRecording(maxDurationMs = 30_000): Promise<VoiceRecorderSession> {
  if (!isVoiceRecordingSupported()) {
    throw new Error("Trình duyệt chưa hỗ trợ ghi âm trực tiếp.");
  }

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mimeType = AUDIO_MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m));
  const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
  const chunks: BlobPart[] = [];

  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  let autoStopTimer: number | null = null;
  let stopped = false;

  const finishPromise = new Promise<string | null>((resolve) => {
    recorder.onstop = () => {
      if (autoStopTimer !== null) window.clearTimeout(autoStopTimer);
      stream.getTracks().forEach((t) => t.stop());
      if (chunks.length === 0) {
        resolve(null);
        return;
      }
      const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    };
  });

  recorder.start(200);
  autoStopTimer = window.setTimeout(() => {
    if (!stopped && recorder.state !== "inactive") {
      stopped = true;
      recorder.stop();
    }
  }, maxDurationMs);

  return {
    stop: async () => {
      if (!stopped && recorder.state !== "inactive") {
        stopped = true;
        recorder.stop();
      }
      return finishPromise;
    },
  };
}
