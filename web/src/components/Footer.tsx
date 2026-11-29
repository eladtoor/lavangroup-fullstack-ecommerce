'use client';

import Link from 'next/link';
import { FaPhone, FaEnvelope, FaWhatsapp } from 'react-icons/fa';
import { useAppSelector } from '@/lib/redux/hooks';

export default function Footer() {
  const user = useAppSelector((state) => state.user?.user);
  
  return (
    <footer className="bg-lavan-navy2 text-white py-6 text-center min-h-[300px] flex flex-col justify-between" dir="rtl">
      <div className="max-w-6xl mx-auto px-6 grid grid-cols-1 md:grid-cols-3 gap-6 flex-1">
        {/* עמודת יצירת קשר */}
        <div className="flex flex-col items-center">
          <h3 className="text-xl font-bold border-b-2 border-lavan-gold pb-1 mb-3">צור קשר</h3>
          <p className="text-lg flex items-center gap-2">
            <FaPhone /> 050-5342813
          </p>
          <p className="text-lg flex items-center gap-2">
            <FaEnvelope />
            <a 
              href="mailto:Lavan1414@gmail.com" 
              title="שלח לנו מייל - Lavan1414@gmail.com"
              className="hover:text-lavan-goldL transition"
            >
              Lavan1414@gmail.com
            </a>
          </p>
        </div>

        {/* עמודת קישורים */}
        <div className="flex flex-col items-center">
          <h3 className="text-xl font-bold border-b-2 border-lavan-gold pb-1 mb-3">קישורים מהירים</h3>
          <ul className="space-y-2">
            <li>
              <Link href="/" title="חזור לדף הבית" className="text-lg hover:text-lavan-goldL transition">
                דף הבית
              </Link>
            </li>
            <li>
              <Link href="/lavan-group" title="LAVAN Group – ייזום, בנייה ונדל&quot;ן בישראל, פולין וגרמניה" className="text-lg hover:text-lavan-goldL transition">
                LAVAN Group – הקבוצה
              </Link>
            </li>
            <li>
              <Link href="/contact" title="ייעוץ טכני והצעת מחיר" className="text-lg hover:text-lavan-goldL transition">
                ייעוץ טכני והצעת מחיר
              </Link>
            </li>
            <li>
              <Link href="/soil-testing" title="בדיקות קרקע בכל הארץ" className="text-lg hover:text-lavan-goldL transition">
                בדיקות קרקע
              </Link>
            </li>
            <li>
              <Link href="/real-estate-poland" title="נדל״ן בפולין" className="text-lg hover:text-lavan-goldL transition">
                נדל״ן בפולין
              </Link>
            </li>
            <li>
              <Link href="/real-estate-germany" title="נדל״ן בגרמניה" className="text-lg hover:text-lavan-goldL transition">
                נדל״ן בגרמניה
              </Link>
            </li>
            <li>
              <Link href="/articles" title="מאמרים ומדריכים מקצועיים לקבלנים ולבונים" className="text-lg hover:text-lavan-goldL transition">
                מאמרים ומדריכים
              </Link>
            </li>
            <li>
              <Link href="/delivery-days" title="צפה בימי החלוקה שלנו לכל הארץ" className="text-lg hover:text-lavan-goldL transition">
                ימי חלוקה
              </Link>
            </li>
            <li>
              <Link href="/cart" title="עבור לעגלת הקניות שלך" className="text-lg hover:text-lavan-goldL transition">
                העגלה שלי
              </Link>
            </li>
            {user && (
              <li>
                <Link href="/user-profile" title="נהל את הפרופיל האישי שלך" className="text-lg hover:text-lavan-goldL transition">
                  הפרופיל שלי
                </Link>
              </li>
            )}
            <li>
              <Link href="/terms" title="קרא את תנאי השימוש ומדיניות הפרטיות" className="text-lg hover:text-lavan-goldL transition">
                תנאי שימוש ומדיניות פרטיות
              </Link>
            </li>
          </ul>
        </div>

        {/* עמודת רשתות חברתיות */}
        <div className="flex flex-col items-center">
          <h3 className="text-xl font-bold border-b-2 border-lavan-gold pb-1 mb-3">דברו איתנו</h3>
          <div className="flex gap-4 text-3xl">
            <a
              href="https://wa.me/972505342813"
              target="_blank"
              rel="noopener noreferrer"
              title="שלח לנו הודעת וואטסאפ - 050-5342813"
              aria-label="פתח שיחת וואטסאפ עם לבן גרופ"
              className="hover:text-lavan-goldL hover:scale-110 transition"
              style={{ willChange: 'transform' }}
            >
              <FaWhatsapp />
            </a>
          </div>
        </div>
      </div>

      {/* SEO Text */}
      <div className="max-w-6xl mx-auto px-6 mt-6 border-t border-lavan-navy3 pt-4">
        <p className="text-xs text-lavan-mist leading-relaxed text-center">
          לבן גרופ – ספק חומרי בניין לקבלנים, חברות בנייה ובונים פרטיים. צבעים, טיח, שפכטל, דבק קרמיקה, מוצרי איטום, לוחות גבס וחומרי גמר במחירי סיטונאי. מותגים מובילים: טמבור, קלסימו איקס, פוליסיד, סופרקריל. אספקה לאתר הבנייה בפריסה ארצית – תל אביב, ירושלים, חיפה, באר שבע, הרצליה, ראשון לציון, פתח תקווה, נתניה, אשדוד ועוד. ליווי טכני ויעוץ מקצועי ללא עלות.
        </p>
      </div>

      {/* זכויות יוצרים */}
      <p className="text-sm text-lavan-mist mt-4 border-t border-lavan-navy3 pt-3">
        &copy; {new Date().getFullYear()} Lavan Group. כל הזכויות שמורות.
      </p>
    </footer>
  );
}
