import { useEffect, useRef, useState } from "react";
import { useT } from "./context";

type Recognition = {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};

export function VoiceQuestion({ onTranscript, disabled }: { onTranscript: (text: string) => void; disabled?: boolean }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const browser = window as Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  const RecognitionApi = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  const speech = useRef<Recognition | null>(null);
  const [listening, setListening] = useState(false);
  const [failure, setFailure] = useState(false);

  useEffect(() => () => {
    const active = speech.current;
    if (!active) return;
    active.onresult = active.onerror = active.onend = null;
    active.abort();
    speech.current = null;
  }, []);

  if (!RecognitionApi) return <span className="muted tiny">{ar ? "الإملاء الصوتي غير متاح في المتصفح ده." : "Voice dictation is unavailable in this browser."}</span>;

  function toggle() {
    if (speech.current) { speech.current.stop(); return; }
    if (!RecognitionApi) return;
    const recognition = new RecognitionApi();
    recognition.lang = ar ? "ar-EG" : "en-US";
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const text = Array.from(event.results).map((result) => result[0]?.transcript ?? "").join(" ").trim();
      if (text) onTranscript(text);
    };
    recognition.onend = () => {
      speech.current = null;
      setListening(false);
    };
    recognition.onerror = () => setFailure(true);
    setFailure(false);
    try {
      recognition.start();
      speech.current = recognition;
      setListening(true);
    } catch {
      setFailure(true);
    }
  }

  return (
    <div className="voice-question">
      <button type="button" className="btn" disabled={disabled && !listening} aria-pressed={listening} onClick={toggle}>
        {listening ? (ar ? "وقّف الإملاء" : "Stop dictation") : (ar ? "اتكلم بدل الكتابة" : "Dictate your question")}
      </button>
      <span className="muted tiny" role="status">
        {failure ? (ar ? "الإملاء ما اشتغلش. راجع إذن الميكروفون أو اكتب سؤالك." : "Dictation failed. Check microphone permission or type your question.")
          : listening ? (ar ? "سامعك…" : "Listening…")
          : (ar ? "المتصفح يحوّل الصوت لنص. راجع النص قبل الإرسال." : "Your browser transcribes speech. Review it before sending.")}
      </span>
    </div>
  );
}
