import type { PlaceCategory } from "./db";

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly [index: number]: { readonly transcript: string };
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isVoiceDictationSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export interface VoiceDictationSession {
  stop: () => void;
  abort: () => void;
}

/**
 * Nhận diện giọng nói tiếng Việt ngay trên trình duyệt (Web Speech API).
 * Trả về transcript trực tiếp theo từng cụm nói.
 */
export function startVoiceDictation(callbacks: {
  onTranscript: (text: string, isFinal: boolean) => void;
  onError?: (message: string) => void;
  onEnd?: () => void;
}): VoiceDictationSession {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    throw new Error("Trình duyệt chưa hỗ trợ nhập liệu bằng giọng nói tiếng Việt.");
  }

  const recognition = new Ctor();
  recognition.lang = "vi-VN";
  recognition.continuous = false;
  recognition.interimResults = true;

  recognition.onresult = (event) => {
    let text = "";
    let hasFinal = false;
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const res = event.results[i];
      if (res?.[0]?.transcript) {
        text += res[0].transcript;
      }
      if (res?.isFinal) {
        hasFinal = true;
      }
    }
    if (text.trim()) {
      callbacks.onTranscript(text.trim(), hasFinal);
    }
  };

  recognition.onerror = (ev) => {
    if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
      callbacks.onError?.("Bạn chưa cấp quyền micro cho trình duyệt.");
    } else if (ev.error === "no-speech") {
      callbacks.onError?.("Chưa nghe thấy giọng nói. Hãy thử nói gần hơn.");
    } else if (ev.error !== "aborted") {
      callbacks.onError?.("Không nhận diện được giọng nói lúc này.");
    }
  };

  recognition.onend = () => {
    callbacks.onEnd?.();
  };

  recognition.start();

  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        // ignore if already stopped
      }
    },
    abort: () => {
      try {
        recognition.abort();
      } catch {
        // ignore
      }
    },
  };
}

function normalizeVietnamese(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

/**
 * Gợi ý phân loại ký ức từ câu nói tiếng Việt (thuần Local-First, không cần API).
 */
export function inferCategoryFromTranscript(text: string): PlaceCategory | null {
  const q = normalizeVietnamese(text);
  if (!q.trim()) return null;

  if (/(ky niem|sinh nhat|tot nghiep|cuoi|hen ho|yeu|ban than|gap lai|hanh phuc)/.test(q)) {
    return "memory";
  }
  if (/(nha |ve nha|gia dinh|bo me|ong ba|o nha|bep |phong )/.test(` ${q} `)) {
    return "home";
  }
  if (/(an |uong |pho|bun|com|ca phe|cafe|quan |tra sua|banh |lau|nuong|bua )/.test(` ${q} `)) {
    return "food";
  }
  if (/(du lich|bien|nui|deo|ho |chua|check in|di choi|chuyen di|bay|tau|khach san)/.test(q)) {
    return "travel";
  }
  return null;
}
