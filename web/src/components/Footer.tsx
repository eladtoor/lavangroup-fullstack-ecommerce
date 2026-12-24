'use client';

import Link from 'next/link';
import { FaPhone, FaEnvelope, FaWhatsapp } from 'react-icons/fa';
import { useAppSelector } from '@/lib/redux/hooks';
import LavanWordmark from './lavan/LavanWordmark';

type FooterLink = { href: string; label: string; title: string };

const STORE_LINKS: FooterLink[] = [
  { href: '/', label: 'דף הבית', title: 'חזור לדף הבית' },
  { href: '/delivery-days', label: 'ימי חלוקה', title: 'צפה בימי החלוקה שלנו לכל הארץ' },
  { href: '/cart', label: 'העגלה שלי', title: 'עבור לעגלת הקניות שלך' },
  { href: '/contact', label: 'ייעוץ טכני והצעת מחיר', title: 'ייעוץ טכני והצעת מחיר' },
  { href: '/articles', label: 'מאמרים ומדריכים', title: 'מאמרים ומדריכים מקצועיים לקבלנים ולבונים' },
];

const GROUP_LINKS: FooterLink[] = [
  { href: '/lavan-group', label: 'LAVAN Group – הקבוצה', title: 'LAVAN Group – ייזום, בנייה ונדל"ן בישראל, פולין וגרמניה' },
  { href: '/soil-testing', label: 'בדיקות קרקע', title: 'בדיקות קרקע בכל הארץ' },
  { href: '/real-estate-poland', label: 'נדל״ן בפולין', title: 'נדל״ן בפולין' },
  { href: '/real-estate-germany', label: 'נדל״ן בגרמניה', title: 'נדל״ן בגרמניה' },
];

const INFO_LINKS: FooterLink[] = [
  { href: '/terms', label: 'תנאי שימוש ומדיניות פרטיות', title: 'קרא את תנאי השימוש ומדיניות הפרטיות' },
  { href: '/accessibility', label: 'הצהרת נגישות', title: 'הצהרת הנגישות של לבן גרופ' },
];

function LinkColumn({ heading, links }: { heading: string; links: FooterLink[] }) {
  return (
    <nav aria-label={heading} className="flex flex-col gap-4">
      <h3 className="text-sm font-medium tracking-[0.08em] text-lavan-goldL">{heading}</h3>
      <ul className="flex flex-col gap-2.5">
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} title={link.title} className="text-[15px] text-lavan-mist transition-colors hover:text-white">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default function Footer() {
  const user = useAppSelector((state) => state.user?.user);
  const storeLinks = user
    ? [...STORE_LINKS, { href: '/user-profile', label: 'הפרופיל שלי', title: 'נהל את הפרופיל האישי שלך' }]
    : STORE_LINKS;

  return (
    <footer className="bg-lavan-navy2 text-white" dir="rtl">
      <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-10 px-6 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="flex flex-col items-start gap-5">
          <LavanWordmark />
          <p className="text-[15px] text-lavan-mist">צבעים וחומרי בניין במחירי קבלן, עם אספקה לאתר הבנייה בכל הארץ.</p>
          <div className="flex flex-col gap-2.5 text-[15px]">
            <a href="tel:0505342813" className="flex items-center gap-2.5 text-white hover:text-lavan-goldL">
              <FaPhone className="text-lavan-gold" aria-hidden="true" /> 050-5342813
            </a>
            <a
              href="mailto:Lavan1414@gmail.com"
              title="שלח לנו מייל - Lavan1414@gmail.com"
              className="flex items-center gap-2.5 text-white hover:text-lavan-goldL"
            >
              <FaEnvelope className="text-lavan-gold" aria-hidden="true" /> Lavan1414@gmail.com
            </a>
            <p className="text-lavan-mist">משרדים: אבא אבן 8, הרצליה פיתוח · אספקה במשלוח בלבד</p>
            <p className="text-lavan-mist">הזמנות באתר 24/7</p>
            <p className="text-lavan-mist whitespace-nowrap">סוכנים: א׳–ה׳, 08:00–18:00</p>
          </div>
          <a
            href="https://wa.me/972505342813"
            target="_blank"
            rel="noopener noreferrer"
            title="שלח לנו הודעת וואטסאפ - 050-5342813"
            className="inline-flex items-center gap-2 border border-lavan-gold px-4 py-2.5 text-sm text-lavan-goldL transition-colors hover:bg-lavan-gold hover:text-lavan-navy2"
          >
            <FaWhatsapp aria-hidden="true" /> דברו איתנו בוואטסאפ
          </a>
        </div>

        <LinkColumn heading="החנות" links={storeLinks} />
        <div className="flex flex-col gap-4">
          <LinkColumn heading="קבוצת לבן" links={GROUP_LINKS} />
          <a
            href="https://lavan.pl"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[15px] text-lavan-goldL transition-colors hover:text-white"
          >
            האתר שלנו בפולין: lavan.pl <span aria-hidden="true">↗</span>
            <span className="sr-only">(נפתח בחלון חדש)</span>
          </a>
        </div>
        <LinkColumn heading="מידע" links={INFO_LINKS} />
      </div>

      <div className="border-t border-lavan-navy3">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-3 px-6 py-6">
          <p className="text-xs leading-relaxed text-lavan-mist/80">
            לבן גרופ – ספק חומרי בניין לקבלנים, חברות בנייה ובונים פרטיים. צבעים, טיח, שפכטל, דבק קרמיקה, מוצרי איטום, לוחות גבס וחומרי גמר במחירי סיטונאי. מותגים מובילים: טמבור, קלסימו איקס, פוליסיד, סופרקריל. אספקה לאתר הבנייה בפריסה ארצית – תל אביב, ירושלים, חיפה, באר שבע, הרצליה, ראשון לציון, פתח תקווה, נתניה, אשדוד ועוד. ליווי טכני ויעוץ מקצועי ללא עלות.
          </p>
          <p className="text-sm text-lavan-mist">&copy; {new Date().getFullYear()} Lavan Group. כל הזכויות שמורות.</p>
        </div>
      </div>
    </footer>
  );
}
