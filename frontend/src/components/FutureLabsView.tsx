import React, { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  FlaskConical,
  Mic,
  MicOff,
  Pill,
  Send,
  Sparkles,
  Video,
} from 'lucide-react';
import { apiFetch } from '../lib/api';

interface FutureModule {
  key: string;
  title: string;
  status: string;
  layer: string;
}

interface FutureLabsViewProps {
  token: string;
}

export const FutureLabsView: React.FC<FutureLabsViewProps> = ({ token }) => {
  const [modules, setModules] = useState<FutureModule[]>([]);

  // Teleconsultation / Video Room
  const [telePatient, setTelePatient] = useState('');
  const [roomInfo, setRoomInfo] = useState<{ roomCode: string; joinUrl: string } | null>(null);

  // Voice-to-Text Notes
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState(
    'Patient presents with mild throat irritation for 2 days. No fever. Vitals stable.'
  );

  // AI Rx Suggestions
  const [diagnosisInput, setDiagnosisInput] = useState('Hypertension');
  const [aiRxList, setAiRxList] = useState<
    Array<{ drug: string; dosage: string; duration: string; rationale: string }>
  >([]);

  // AI Chatbot & Appointment Assistant
  const [chatInput, setChatInput] = useState('Book an appointment tomorrow');
  const [chatMessages, setChatMessages] = useState<Array<{ role: 'user' | 'ai'; text: string }>>([
    {
      role: 'ai',
      text: 'Hello! I am the CuraOS AI Appointment & Triage Assistant. Ask me about tomorrow’s open slots, fees, or clinic timings.',
    },
  ]);

  const [feedback, setFeedback] = useState<string | null>(null);

  // AI Disease Prediction (basic symptom triage)
  const [symptomsInput, setSymptomsInput] = useState('tooth sensitivity, swelling');
  const [diseasePrediction, setDiseasePrediction] = useState<string | null>(null);

  // OCR Prescription Scanner
  const [ocrFileName, setOcrFileName] = useState('');
  const [ocrExtracted, setOcrExtracted] = useState<string | null>(null);

  // AI Follow-up Reminder
  const [followUpPatient, setFollowUpPatient] = useState('Ananya Sharma');
  const [followUpPhone, setFollowUpPhone] = useState('+91 7002916522');
  const [followUpDays, setFollowUpDays] = useState(7);

  const loadStatus = useCallback(async () => {
    const res = await apiFetch<{ modules: FutureModule[] }>('/future-labs/status', { token });
    setModules(res.modules);
  }, [token]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleCreateRoom = async () => {
    const res = await apiFetch<{ roomCode: string; joinUrl: string }>(
      '/future-labs/teleconsult/room',
      {
        method: 'POST',
        token,
        body: JSON.stringify({ patientName: telePatient }),
      }
    );
    setRoomInfo(res);
  };

  const handleVoiceToggle = () => {
    const SpeechRecognition =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setVoiceNote((prev) => `${prev} [Voice dictation simulated: Advised warm saline gargles.]`);
      setFeedback('Browser Speech API unavailable in this environment; appended sample dictation.');
      return;
    }

    if (listening) {
      setListening(false);
      return;
    }

    const recognition = new (SpeechRecognition as new () => {
      lang: string;
      interimResults: boolean;
      onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
    })();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.onresult = (ev) => {
      const transcript = ev.results[0]?.[0]?.transcript || '';
      if (transcript) setVoiceNote((prev) => `${prev} ${transcript}`.trim());
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    setListening(true);
    recognition.start();
  };

  const handleGetAiRx = async () => {
    const res = await apiFetch<{ suggestions: typeof aiRxList }>('/future-labs/ai-rx', {
      method: 'POST',
      token,
      body: JSON.stringify({ diagnosis: diagnosisInput }),
    });
    setAiRxList(res.suggestions);
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const prompt = chatInput.trim();
    setChatMessages((prev) => [...prev, { role: 'user', text: prompt }]);
    setChatInput('');
    const res = await apiFetch<{ reply: string }>('/future-labs/ai-assistant', {
      method: 'POST',
      token,
      body: JSON.stringify({ prompt }),
    });
    setChatMessages((prev) => [...prev, { role: 'ai', text: res.reply }]);
  };

  const handlePartnerDispatch = async (type: 'lab' | 'pharmacy', target: string) => {
    const res = await apiFetch<{ message: string }>('/future-labs/partner-dispatch', {
      method: 'POST',
      token,
      body: JSON.stringify({ type, target }),
    });
    setFeedback(res.message);
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-medium mb-1">
          <Sparkles className="h-3.5 w-3.5" /> Phase 23 · Future-Ready Architecture
        </span>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Telehealth, AI Clinical Assistant, Lab/Pharmacy &amp; Mobile Readiness
        </h1>
      </div>

      {feedback && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* 12 Architecture Modules Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {modules.map((m) => (
          <div key={m.key} className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-1 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900">{m.title}</span>
              <span className="text-[10px] font-mono-code px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">
                Ready
              </span>
            </div>
            <div className="text-[11px] text-slate-600">{m.status}</div>
            <div className="text-[10px] font-mono-code text-slate-400">{m.layer}</div>
          </div>
        ))}
      </div>

      {/* Interactive Prototypes: Teleconsultation, Voice-to-Text, AI Rx, AI Chatbot */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Teleconsultation + Lab/Pharmacy */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4 shadow-2xs">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Video className="h-4 w-4 text-emerald-600" /> HD Teleconsultation &amp; Video Room
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={telePatient}
              onChange={(e) => setTelePatient(e.target.value)}
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={handleCreateRoom}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer"
            >
              Launch Room
            </button>
          </div>
          {roomInfo && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs flex items-center justify-between">
              <span>
                Room <strong>{roomInfo.roomCode}</strong> ready
              </span>
              <a
                href={roomInfo.joinUrl}
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-emerald-800 underline"
              >
                Join Video Call →
              </a>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handlePartnerDispatch('lab', 'Dr. Lal PathLabs / Thyrocare')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium hover:bg-slate-50 cursor-pointer"
            >
              <FlaskConical className="h-3.5 w-3.5 text-sky-600" /> Dispatch Lab Order
            </button>
            <button
              type="button"
              onClick={() => handlePartnerDispatch('pharmacy', 'Apollo / 1mg Partner Pharmacy')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium hover:bg-slate-50 cursor-pointer"
            >
              <Pill className="h-3.5 w-3.5 text-emerald-600" /> Dispatch e-Rx to Pharmacy
            </button>
          </div>
        </div>

        {/* Voice-to-Text Notes */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Mic className="h-4 w-4 text-rose-500" /> Voice-to-Text Clinical Notes
            </h2>
            <button
              type="button"
              onClick={handleVoiceToggle}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer ${
                listening ? 'bg-rose-600 text-white' : 'bg-slate-900 text-white'
              }`}
            >
              {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              <span>{listening ? 'Stop Dictation' : 'Dictate Note'}</span>
            </button>
          </div>
          <textarea
            rows={4}
            value={voiceNote}
            onChange={(e) => setVoiceNote(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs leading-relaxed"
          />
        </div>

        {/* AI Prescription Suggestions */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-600" /> AI Prescription Suggestions
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={diagnosisInput}
              onChange={(e) => setDiagnosisInput(e.target.value)}
              placeholder="Enter diagnosis (Fever, Hypertension, Diabetes, Gastritis)"
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={handleGetAiRx}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-medium cursor-pointer"
            >
              Suggest Rx
            </button>
          </div>
          {aiRxList.map((s) => (
            <div key={s.drug} className="rounded-xl bg-indigo-50/60 border border-indigo-200/70 p-3 text-xs space-y-0.5">
              <div className="font-semibold text-slate-900">
                {s.drug} · {s.dosage} ({s.duration})
              </div>
              <div className="text-slate-600">{s.rationale}</div>
            </div>
          ))}
        </div>

        {/* AI Chatbot & Appointment Assistant */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Bot className="h-4 w-4 text-emerald-600" /> AI Chatbot &amp; Appointment Assistant
          </h2>
          <div className="bg-slate-50 rounded-xl p-3 space-y-2 max-h-44 overflow-y-auto text-xs">
            {chatMessages.map((m, idx) => (
              <div
                key={idx}
                className={`p-2.5 rounded-xl max-w-[90%] ${
                  m.role === 'user'
                    ? 'ml-auto bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-800'
                }`}
              >
                {m.text}
              </div>
            ))}
          </div>
          <form onSubmit={handleSendChat} className="flex gap-2">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask AI about slots, fees, or triage..."
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-medium cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>

        {/* AI Disease Prediction (Basic) */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-blue-600" /> AI Disease Prediction (Basic)
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={symptomsInput}
              onChange={(e) => setSymptomsInput(e.target.value)}
              placeholder="Enter symptoms (e.g. fever, cough, toothache, chest pain)..."
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                const s = symptomsInput.toLowerCase();
                if (s.includes('tooth') || s.includes('gum') || s.includes('sensitivity')) {
                  setDiseasePrediction(
                    'Likely Dental Caries / Pulpitis or Gingivitis — Suggest IOPA X-Ray & clinical dental exam.'
                  );
                } else if (s.includes('fever') || s.includes('cough') || s.includes('throat')) {
                  setDiseasePrediction(
                    'Likely Viral Upper Respiratory Tract Infection — Monitor temp, CBC if >3 days.'
                  );
                } else if (s.includes('acid') || s.includes('stomach') || s.includes('nausea')) {
                  setDiseasePrediction(
                    'Likely Acute Gastritis / GERD — Suggest dietary advice & PPI course.'
                  );
                } else {
                  setDiseasePrediction(
                    'General Clinical Evaluation Recommended — Correlate with vitals & baseline lab panel.'
                  );
                }
              }}
              className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-medium cursor-pointer"
            >
              Predict
            </button>
          </div>
          {diseasePrediction && (
            <div className="rounded-xl bg-blue-50 border border-blue-200 p-3 text-xs text-blue-900">
              {diseasePrediction}
            </div>
          )}
        </div>

        {/* OCR Prescription Scanner & AI Follow-Up Reminder */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4 shadow-2xs">
          <div className="space-y-2">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-blue-600" /> OCR Prescription Scanner
            </h2>
            <input
              type="file"
              accept="image/*,.pdf"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setOcrFileName(file.name);
                setOcrExtracted(
                  `Scanned "${file.name}": Detected Tab Augmentin 625mg (1-0-1 x 5 days), Tab Ketorol DT (SOS), Cap Pan-D (1-0-0 BF).`
                );
              }}
              className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-blue-50 file:text-blue-700 file:font-medium"
            />
            {ocrExtracted && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-800">
                <div className="font-semibold text-blue-700 mb-0.5">OCR Parsed Output ({ocrFileName}):</div>
                {ocrExtracted}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2">
            <h3 className="text-xs font-semibold text-slate-900">AI Follow-Up Reminder</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <input
                type="text"
                value={followUpPatient}
                onChange={(e) => setFollowUpPatient(e.target.value)}
                placeholder="Patient Name"
                className="rounded-xl border border-slate-200 px-3 py-2"
              />
              <input
                type="tel"
                value={followUpPhone}
                onChange={(e) => setFollowUpPhone(e.target.value)}
                placeholder="Phone"
                className="rounded-xl border border-slate-200 px-3 py-2"
              />
              <input
                type="number"
                min={1}
                max={90}
                value={followUpDays}
                onChange={(e) => setFollowUpDays(Number(e.target.value))}
                className="rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                const clean = followUpPhone.replace(/\D/g, '');
                const num = clean.length === 10 ? `91${clean}` : clean;
                const msg = `Hello ${followUpPatient}, friendly AI follow-up reminder from Dr. Arjun Mehta: please schedule your review visit in ${followUpDays} days.`;
                window.open(
                  `https://wa.me/${num}?text=${encodeURIComponent(msg)}`,
                  '_blank',
                  'noopener,noreferrer'
                );
              }}
              className="w-full py-2 rounded-xl bg-blue-600 text-white text-xs font-medium cursor-pointer"
            >
              Send AI Follow-Up Reminder on WhatsApp
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
