'use client';

import { useCallback, useEffect, useState } from 'react';
import { adminGet, adminPost, adminPut } from '@/utils/adminApi';

/**
 * Admin "חשבוניות" tab: AccountIT connection for automatic tax invoice/receipts on
 * paid web orders. The app key is write-only — the server never sends it back.
 */

type Settings = {
  enabled: boolean;
  companyCode: string;
  hasKey: boolean;
  keyHint: string;
  sandbox: boolean;
  envOverride: boolean;
  effectiveEnabled: boolean;
  updatedAt: string | null;
  updatedBy: string;
};

export default function InvoiceSettingsManager() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [companyCode, setCompanyCode] = useState('');
  const [appKey, setAppKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await adminGet('/api/invoice-settings/accountit');
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'שגיאה');
      setSettings(data);
      setCompanyCode(data.companyCode || '');
    } catch (e: any) {
      setMessage({ type: 'error', text: e.message || 'שגיאה בטעינה' });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async (patch: Record<string, unknown>, okText: string) => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await adminPut('/api/invoice-settings/accountit', patch);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'שגיאה בשמירה');
      setSettings(data);
      setCompanyCode(data.companyCode || '');
      setAppKey('');
      setMessage({ type: 'ok', text: okText });
    } catch (e: any) {
      setMessage({ type: 'error', text: e.message });
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await adminPost('/api/invoice-settings/accountit/test', {});
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.message || 'החיבור נכשל');
      setMessage({ type: 'ok', text: `החיבור לאקאונטאיט תקין${data.sandbox ? ' (סביבת בדיקות)' : ''}. פריטים בקטלוג: ${data.items}` });
    } catch (e: any) {
      setMessage({ type: 'error', text: e.message });
    } finally {
      setBusy(false);
    }
  };

  if (!settings) {
    return <div className="p-6 bg-white rounded shadow">{message ? message.text : 'טוען...'}</div>;
  }

  return (
    <div className="p-6 bg-white rounded shadow space-y-6 max-w-2xl" dir="rtl">
      <div>
        <h2 className="text-2xl font-bold mb-1">חשבוניות אוטומטיות — אקאונטאיט</h2>
        <p className="text-gray-600 text-sm">
          כשמופעל, כל הזמנה ששולמה באשראי באתר מקבלת חשבונית מס/קבלה באקאונטאיט, שנשלחת ללקוח במייל.
          לפני ההפעלה יש לכבות את הפקת החשבוניות של רווחית ב-iCredit, אחרת תצא חשבונית כפולה.
        </p>
      </div>

      <div className={`rounded p-3 text-sm font-medium ${settings.effectiveEnabled ? 'bg-green-50 text-green-800' : 'bg-gray-100 text-gray-700'}`}>
        מצב: {settings.effectiveEnabled ? 'פעיל — חשבוניות מופקות אוטומטית' : 'כבוי — לא מופקות חשבוניות מהאתר'}
        {settings.sandbox && ' · סביבת בדיקות'}
        {settings.envOverride && ' · שים לב: הגדרות שרת (Render) גוברות על המסך הזה'}
      </div>

      <div className="space-y-4">
        <label className="block">
          <span className="block text-sm font-semibold mb-1">קוד חברה (company_code)</span>
          <input
            type="text"
            value={companyCode}
            onChange={(e) => setCompanyCode(e.target.value)}
            className="w-full border rounded px-3 py-2"
            autoComplete="off"
            dir="ltr"
          />
        </label>

        <label className="block">
          <span className="block text-sm font-semibold mb-1">מפתח מפתחים (app_key)</span>
          <input
            type="password"
            value={appKey}
            onChange={(e) => setAppKey(e.target.value)}
            placeholder={settings.hasKey ? `מוגדר (${settings.keyHint}) — להחלפה הדבק מפתח חדש` : 'הדבק כאן את המפתח מאקאונטאיט ← איזור אישי'}
            className="w-full border rounded px-3 py-2"
            autoComplete="new-password"
            dir="ltr"
          />
          <span className="block text-xs text-gray-500 mt-1">המפתח נשמר בשרת בלבד ולא מוצג שוב.</span>
        </label>

        <div className="flex flex-wrap gap-3">
          <button
            disabled={busy}
            onClick={() => save({ companyCode, ...(appKey.trim() ? { appKey } : {}) }, 'הפרטים נשמרו')}
            className="px-4 py-2 rounded bg-lavan-navy text-white disabled:opacity-50"
          >
            שמור פרטים
          </button>
          <button
            disabled={busy || !settings.hasKey}
            onClick={test}
            className="px-4 py-2 rounded border border-lavan-navy text-lavan-navy disabled:opacity-50"
          >
            בדוק חיבור
          </button>
        </div>
      </div>

      <div className="border-t pt-4 flex flex-wrap items-center gap-3">
        {settings.enabled ? (
          <button
            disabled={busy}
            onClick={() => save({ enabled: false }, 'החשבוניות האוטומטיות כובו')}
            className="px-4 py-2 rounded bg-red-600 text-white disabled:opacity-50"
          >
            כבה חשבוניות אוטומטיות
          </button>
        ) : (
          <button
            disabled={busy || !settings.hasKey || !settings.companyCode}
            onClick={() => {
              if (window.confirm('להפעיל הפקת חשבוניות אוטומטית? ודא שהפקת החשבוניות של רווחית ב-iCredit כבויה.')) {
                save({ enabled: true }, 'החשבוניות האוטומטיות הופעלו');
              }
            }}
            className="px-4 py-2 rounded bg-green-600 text-white disabled:opacity-50"
          >
            הפעל חשבוניות אוטומטיות
          </button>
        )}
        {settings.updatedAt && (
          <span className="text-xs text-gray-500">
            עודכן {new Date(settings.updatedAt).toLocaleString('he-IL')} {settings.updatedBy && `ע"י ${settings.updatedBy}`}
          </span>
        )}
      </div>

      {message && (
        <div className={`rounded p-3 text-sm ${message.type === 'ok' ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-700'}`}>
          {message.text}
        </div>
      )}
    </div>
  );
}
