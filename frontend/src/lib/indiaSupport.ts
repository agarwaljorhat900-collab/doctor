export type AppLanguage = 'en' | 'hi' | 'kn' | 'ta';

export const LANGUAGE_LABELS: Record<AppLanguage, string> = {
  en: 'English',
  hi: 'हिन्दी',
  kn: 'ಕನ್ನಡ',
  ta: 'தமிழ்',
};

export const UI_TRANSLATIONS: Record<
  AppLanguage,
  {
    searchPlaceholder: string;
    apiConnected: string;
    offlineMode: string;
    syncNow: string;
    signOut: string;
    overview: string;
    patients: string;
    appointments: string;
    billing: string;
    indiaAbdm: string;
  }
> = {
  en: {
    searchPlaceholder: 'Search patients, Rx, or jump...',
    apiConnected: 'API Connected',
    offlineMode: 'Offline Mode (Queued)',
    syncNow: 'Sync Now',
    signOut: 'Sign out',
    overview: 'Overview',
    patients: 'Patients',
    appointments: 'Appointments',
    billing: 'Billing & GST',
    indiaAbdm: 'India / ABDM',
  },
  hi: {
    searchPlaceholder: 'मरीज़, पर्चा या मॉड्यूल खोजें...',
    apiConnected: 'एपीआई जुड़ा है',
    offlineMode: 'ऑफ़लाइन मोड (कतार में)',
    syncNow: 'अभी सिंक करें',
    signOut: 'लॉग आउट',
    overview: 'सारांश',
    patients: 'मरीज़',
    appointments: 'अपॉइंटमेंट',
    billing: 'बिलिंग व GST',
    indiaAbdm: 'भारत / ABDM',
  },
  kn: {
    searchPlaceholder: 'ರೋಗಿಗಳು, ಔಷಧಿ ಅಥವಾ ವಿಭಾಗ ಹುಡುಕಿ...',
    apiConnected: 'API ಸಂಪರ್ಕದಲ್ಲಿದೆ',
    offlineMode: 'ಆಫ್‌ಲೈನ್ ಮೋಡ್',
    syncNow: 'ಈಗ ಸಿಂಕ್ ಮಾಡಿ',
    signOut: 'ಸೈನ್ ಔಟ್',
    overview: 'ಅವಲೋಕನ',
    patients: 'ರೋಗಿಗಳು',
    appointments: 'ನೇಮಕಾತಿಗಳು',
    billing: 'ಬಿಲ್ಲಿಂಗ್ ಮತ್ತು GST',
    indiaAbdm: 'ಭಾರತ / ABDM',
  },
  ta: {
    searchPlaceholder: 'நோயாளிகள், மருந்துகள் தேடவும்...',
    apiConnected: 'API இணைக்கப்பட்டது',
    offlineMode: 'ஆஃப்லைன் பயன்முறை',
    syncNow: 'இப்போது ஒத்திசை',
    signOut: 'வெளியேறு',
    overview: 'மேலோட்டம்',
    patients: 'நோயாளிகள்',
    appointments: 'நேரங்கள்',
    billing: 'பில்லிங் & GST',
    indiaAbdm: 'இந்தியா / ABDM',
  },
};

export interface OfflineQueuedAction {
  id: string;
  type: string;
  payloadSummary: string;
  createdAt: string;
}

const OFFLINE_QUEUE_KEY = 'curaos_offline_sync_queue';

export function getOfflineQueue(): OfflineQueuedAction[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? (JSON.parse(raw) as OfflineQueuedAction[]) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineAction(type: string, payloadSummary: string): OfflineQueuedAction[] {
  const current = getOfflineQueue();
  const next: OfflineQueuedAction[] = [
    {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type,
      payloadSummary,
      createdAt: new Date().toISOString(),
    },
    ...current,
  ];
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(next));
  return next;
}

export function clearOfflineQueue(): void {
  localStorage.removeItem(OFFLINE_QUEUE_KEY);
}
