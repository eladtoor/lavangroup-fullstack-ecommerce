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
  accountNum: number | null;
  itemNum: number;
  hasKey: boolean;
  keyHint: string;
  sandbox: boolean;
  envOverride: boolean;
  effectiveEnabled: boolean;
  updatedAt: string | null;
  updatedBy: string;
};

type RecentOrder = {
  orderId: string;
  status: string;
  createdAt: string | null;
  expectedTotal: number | null;
  paidAmount: number | null;
  customer: string;
  invoice: { status: string; docnum: string | number | null; error: string | null } | null;
};

const INVOICE_LABEL: Record<string, string> = { issued: 'הופקה', failed: 'נכשלה', issuing: 'בהפקה', skipped: 'דולגה', manual: 'הופקה ידנית' };

export default function InvoiceSettingsManager() {
  const [orders, setOrders] = useState<RecentOrder[] | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [companyCode, setCompanyCode] = useState('');
  const [appKey, setAppKey] = useState('');
  const [accountNum, setAccountNum] = useState('');
  const [itemNum, setItemNum] = useState('1');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await adminGet('/api/invoice-settings/accountit');
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'שגיאה');
      setSettings(data);
      setCompanyCode(data.companyCode || '');
      setAccountNum(data.accountNum ? String(data.accountNum) : '');
      setItemNum(String(data.itemNum || 1));
    } catch (e: any) {
      setMessage({ type: 'error', text: e.message || 'שגיאה בטעינה' });
    }
  }, []);

  const loadOrders = useCallback(async () => {
    try {
      const res = await adminGet('/api/invoice-settings/orders');
      if (res.ok) setOrders(await res.json());
    } catch {
      /* list is informational only */
    }
  }, []);

  useEffect(() => {
    // Sequential: the first admin call waits for auth; the list used to race it and come back empty.
    load().then(loadOrders);
  }, [load, loadOrders]);

  const orderAction = async (o: RecentOrder, kind: 'retry' | 'manual') => {
    let body: Record<string, unknown> = {};
    if (kind === 'retry') {
      if (!window.confirm(`להפיק חשבונית להזמנה של ${o.customer || o.orderId}? המערכת בודקת קודם באקאונטאיט שלא קיים כבר מסמך להזמנה.`)) return;
    } else {
      const docnum = window.prompt('מספר החשבונית שהופקה ידנית באקאונטאיט (לא חובה):', '');
      if (docnum === null) return;
      body = { docnum };
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await adminPost(`/api/invoice-settings/orders/${o.orderId}/${kind}`, body);
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.message || 'הפעולה נכשלה');
      setMessage({
        type: 'ok',
        text: kind === 'retry' ? `חשבונית ${data.docnum ?? ''} ${data.found ? 'נמצאה קיימת באקאונטאיט וקושרה' : 'הופקה'}` : 'סומן כהופק ידנית',
      });
    } catch (e: any) {
      setMessage({ type: 'error', text: e.message });
    } finally {
      setBusy(false);
      loadOrders();
    }
  };

  const save = async (patch: Record<string, unknown>, okText: string) => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await adminPut('/api/invoice-settings/accountit', patch);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'שגיאה בשמירה');
      setSettings(data);
      setCompanyCode(data.companyCode || '');
      setAccountNum(data.accountNum ? String(data.accountNum) : '');
      setItemNum(String(data.itemNum || 1));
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
      const problems: string[] = [];
      if (!data.itemName) problems.push(`פריט ${data.itemNum} לא נמצא בקטלוג`);
      if (!data.accountNum) problems.push('לא הוגדר כרטיס לקוח');
      else if (!data.accountName) problems.push(`כרטיס לקוח ${data.accountNum} לא נמצא${data.accountError ? ` (${data.accountError})` : ''}`);
      const text =
        `החיבור תקין${data.sandbox ? ' (סביבת בדיקות)' : ''}. ` +
        `פריט ${data.itemNum}: ${data.itemName || '—'} · כרטיס לקוח ${data.accountNum || '—'}: ${data.accountName || '—'}` +
        (problems.length ? ` · לתיקון: ${problems.join('; ')}` : '');
      setMessage({ type: problems.length ? 'error' : 'ok', text });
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

        <div className="grid grid-cols-2 gap-4">
          <label className="block">
            <span className="block text-sm font-semibold mb-1">מספר כרטיס לקוח לחשבוניות האתר</span>
            <input
              type="number"
              min={1}
              value={accountNum}
              onChange={(e) => setAccountNum(e.target.value)}
              className="w-full border rounded px-3 py-2"
              dir="ltr"
            />
            <span className="block text-xs text-gray-500 mt-1">כרטיס ייעודי, למשל &quot;לקוחות אתר&quot;. חובה — בלעדיו אקאונטאיט רושם לכרטיס 113.</span>
          </label>
          <label className="block">
            <span className="block text-sm font-semibold mb-1">מספר פריט בקטלוג</span>
            <input
              type="number"
              min={1}
              value={itemNum}
              onChange={(e) => setItemNum(e.target.value)}
              className="w-full border rounded px-3 py-2"
              dir="ltr"
            />
            <span className="block text-xs text-gray-500 mt-1">פריט כללי שתחתיו נרשמות שורות ההזמנה (השם בשורה הוא שם המוצר מהאתר).</span>
          </label>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            disabled={busy}
            onClick={() =>
              save(
                { companyCode, accountNum: accountNum || null, itemNum: itemNum || 1, ...(appKey.trim() ? { appKey } : {}) },
                'הפרטים נשמרו'
              )
            }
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
            disabled={busy || !settings.hasKey || !settings.companyCode || !settings.accountNum}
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

      <div className="border-t pt-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-bold">הזמנות אחרונות מהאתר</h3>
          <button onClick={loadOrders} className="text-sm underline">
            רענן
          </button>
        </div>
        {!orders || orders.length === 0 ? (
          <p className="text-sm text-gray-500">אין הזמנות להצגה.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border">
              <thead className="bg-gray-50">
                <tr>
                  <th className="p-2 text-right">תאריך</th>
                  <th className="p-2 text-right">לקוח</th>
                  <th className="p-2 text-right">שולם</th>
                  <th className="p-2 text-right">הזמנה</th>
                  <th className="p-2 text-right">חשבונית</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.orderId} className="border-t align-top">
                    <td className="p-2 whitespace-nowrap">{o.createdAt ? new Date(o.createdAt).toLocaleString('he-IL') : '—'}</td>
                    <td className="p-2">{o.customer || '—'}</td>
                    <td className="p-2">{o.paidAmount != null ? `₪${o.paidAmount}` : '—'}</td>
                    <td className="p-2">{o.status === 'completed' ? 'שולמה' : o.status === 'pending' ? 'ממתינה לתשלום' : o.status}</td>
                    <td className="p-2">
                      {o.invoice ? (
                        <>
                          <span className={o.invoice.status === 'issued' ? 'text-green-700' : o.invoice.status === 'failed' ? 'text-red-700' : ''}>
                            {INVOICE_LABEL[o.invoice.status] || o.invoice.status}
                            {o.invoice.docnum ? ` #${o.invoice.docnum}` : ''}
                          </span>
                          {o.invoice.error && <div className="text-xs text-gray-500 break-all">{o.invoice.error}</div>}
                          {(o.invoice.status === 'failed' || o.invoice.status === 'skipped') && o.status === 'completed' && (
                            <div className="flex gap-2 mt-1">
                              <button disabled={busy} onClick={() => orderAction(o, 'retry')} className="text-xs px-2 py-1 rounded bg-lavan-navy text-white disabled:opacity-50">
                                הפק שוב
                              </button>
                              <button disabled={busy} onClick={() => orderAction(o, 'manual')} className="text-xs px-2 py-1 rounded border disabled:opacity-50">
                                הופקה ידנית
                              </button>
                            </div>
                          )}
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
