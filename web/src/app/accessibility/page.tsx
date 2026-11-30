import { Metadata } from 'next';
import Breadcrumbs from '@/components/Breadcrumbs';

// The approved statement (web/public/docs/accessibility.docx, 18-05-2025), published as a page.
export const metadata: Metadata = {
  title: 'הצהרת נגישות',
  description: 'הצהרת הנגישות של לבן גרופ: רמת הנגישות באתר, אופן השימוש בתפריט הנגישות ופרטי רכז הנגישות.',
  alternates: {
    canonical: '/accessibility',
  },
};

const TOOL_FEATURES = [
  'התאמה לקורא מסך: התאמת האתר עבור טכנולוגיות מסייעות כגון NVDA ו-JAWS',
  'עצירת הבהובים: עצירת אלמנטים נעים וחסימת אנימציות',
  'דילוג ישיר לתוכן: דילוג על התפריט הראשי ישירות אל התוכן',
  'התאמה לניווט מקלדת',
  'הגדלה והקטנה של טקסט',
  'ריווח בין אותיות, מילים ושורות',
  'ניגודיות וצבע: גבוהה, הפוכה, שחור לבן',
  'גופן קריא',
  'הדגשת קישורים',
  'מדריך קריאה',
  'שינוי אייקון סמן העכבר',
  'תיאור לתמונות',
];

const SITE_ADJUSTMENTS = [
  'התאמת האתר עבור טכנולוגיות מסייעות כגון NVDA ו-JAWS',
  'אמצעי הניווט באתר פשוטים וברורים',
  'תכני האתר כתובים באופן ברור, מסודר והיררכי',
  'האתר מותאם לצפייה בדפדפנים מודרניים',
  'התאמת האתר לתצוגה במגוון מסכים ורזולוציות',
  'לכל הדפים באתר מבנה כותרות קבוע (H1/H2/H3)',
  'לתמונות באתר יש הסבר טקסטואלי חלופי (alt)',
];

const REPORT_DETAILS = [
  'תיאור הבעיה',
  'הפעולה שניסיתם לבצע',
  'קישור לדף שבו גלשתם',
  'סוג הדפדפן וגרסתו',
  'מערכת ההפעלה',
  'סוג הטכנולוגיה המסייעת (אם השתמשתם בה)',
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-medium text-lavan-navy">{title}</h2>
      {children}
    </section>
  );
}

export default function AccessibilityStatement() {
  const breadcrumbItems = [{ label: 'דף הבית', href: '/' }, { label: 'הצהרת נגישות' }];

  return (
    <main className="min-h-screen bg-lavan-ivory pt-[88px] md:pt-[160px] pb-16" dir="rtl">
      <div className="mx-auto flex max-w-3xl flex-col gap-8 px-6 text-lavan-muted leading-relaxed">
        <Breadcrumbs items={breadcrumbItems} />

        <header className="flex flex-col gap-4">
          <h1 className="text-[34px] md:text-[42px] font-light leading-tight text-lavan-navy">הצהרת נגישות</h1>
          <span className="h-px w-[120px] bg-lavan-gold" aria-hidden="true" />
          <p>
            Lavan Group אחראית על הקמת והפעלת האתר https://www.lavangroup.co.il. אנו רואים חשיבות רבה במתן שירות
            שוויוני לכלל האזרחים ובשיפור השירות הניתן לאזרחים עם מוגבלות. אנו משקיעים משאבים בהנגשת האתר והנכסים
            הדיגיטליים שלנו, על מנת להפוך את שירותי החברה לזמינים יותר עבור אנשים עם מוגבלות.
          </p>
          <p>
            במדינת ישראל כ-20 אחוזים מהאוכלוסייה הם אנשים עם מוגבלות הזקוקים לנגישות דיגיטלית כדי לצרוך מידע
            ושירותים. הנגשת האתר נועדה להפוך אותו לזמין, ידידותי ונוח לשימוש עבור אוכלוסיות עם צרכים מיוחדים, הנובעים
            בין היתר ממוגבלויות מוטוריות, לקויות קוגניטיביות, קוצר ראייה, עיוורון או עיוורון צבעים, לקויות שמיעה,
            וכן עבור בני הגיל השלישי.
          </p>
        </header>

        <div className="grid grid-cols-1 gap-4 border border-lavan-line bg-white p-6 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <span className="text-sm text-lavan-goldD">רמת הנגישות באתר</span>
            <span className="text-2xl font-medium text-lavan-navy">AA</span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-sm text-lavan-goldD">ביצוע ההנגשה</span>
            <span className="text-lavan-navy">Vee הנגשת אתרים</span>
          </div>
        </div>

        <Section title="התקן וההנחיות">
          <p>
            חברת Vee התאימה את נגישות האתר לדפדפנים הנפוצים ולשימוש בטלפון הסלולרי ככל הניתן, והשתמשה בבדיקותיה
            בקוראי מסך מסוג JAWS ו-NVDA. האתר מקפיד על עמידה בדרישות תקנות שוויון זכויות לאנשים עם מוגבלות, תקן
            5568 התשע״ג 2013, ברמת AA, ומיישם את המלצות מסמך WCAG 2.2 של ארגון W3C (בעברית: הנחיות לנגישות תכנים
            באינטרנט). ההנגשה בוצעה בהתאם להנחיות רשות התקשוב להנגשת יישומים בדפדפני אינטרנט.
          </p>
        </Section>

        <Section title="כיצד עוברים למצב נגיש?">
          <p>
            באתר מוצב אייקון נגישות בצד המסך. לחיצה על האייקון פותחת את תפריט הנגישות. לאחר בחירת הפונקציה המתאימה
            יש להמתין לטעינת הדף ולשינוי הרצוי בתצוגה. כדי לבטל פעולה, לוחצים על הפונקציה בתפריט פעם שנייה. בכל
            מצב ניתן לאפס את הגדרות הנגישות.
          </p>
          <p>
            התוכנה פועלת בדפדפנים Chrome, Firefox, Safari ו-Opera, בכפוף לתנאי היצרן. מומלץ לגלוש במצב נגישות
            בדפדפן Chrome. האתר מספק מבנה סמנטי עבור טכנולוגיות מסייעות ותומך בהפעלה באמצעות המקלדת: מקשי החיצים,
            Enter ו-Esc ליציאה מתפריטים וחלונות. לחוויית גלישה מיטבית עם תוכנת הקראת מסך, אנו ממליצים על הגרסה
            העדכנית ביותר של NVDA.
          </p>
        </Section>

        <Section title="תיקונים והתאמות שבוצעו באתר">
          <ul className="list-disc pr-5 flex flex-col gap-1">
            {SITE_ADJUSTMENTS.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Section>

        <Section title="פונקציות תוכנת הנגישות">
          <ul className="list-disc pr-5 grid grid-cols-1 gap-1 sm:grid-cols-2 sm:gap-x-8">
            {TOOL_FEATURES.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Section>

        <Section title="החרגות">
          <p>
            למרות מאמצינו להנגיש את כלל הדפים והרכיבים באתר, ייתכן שיתגלו חלקים או יכולות שטרם הונגשו כראוי. אנו
            פועלים לשפר את נגישות האתר כל העת, כחלק ממחויבותנו לאפשר לכלל האוכלוסייה להשתמש בו, כולל אנשים עם
            מוגבלות.
          </p>
        </Section>

        <Section title="יצירת קשר בנושא נגישות">
          <p>
            נתקלתם בבעיית נגישות באתר? נשמח לקבל הערות ובקשות דרך רכז הנגישות שלנו. כדי שנוכל לטפל בבעיה בדרך הטובה
            ביותר, מומלץ לצרף כמה שיותר פרטים:
          </p>
          <ul className="list-disc pr-5 flex flex-col gap-1">
            {REPORT_DETAILS.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <div className="mt-2 flex flex-col gap-1 border-r-2 border-lavan-gold bg-white px-5 py-4 text-lavan-navy">
            <span className="text-sm text-lavan-goldD">רכז נגישות</span>
            <span className="font-medium">קובי אלקבץ</span>
            <a href="tel:0505342813" className="hover:text-lavan-goldD">050-5342813</a>
            <a href="mailto:Lavan1414@gmail.com" className="hover:text-lavan-goldD">Lavan1414@gmail.com</a>
          </div>
          <p>Lavan Group תעשה ככל יכולתה כדי להנגיש את האתר בצורה המיטבית ולענות לפניות במהירות ובמקצועיות.</p>
        </Section>

        <p className="text-sm">תאריך עדכון הצהרת הנגישות: 18-05-2025</p>
      </div>
    </main>
  );
}
