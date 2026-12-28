import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  LifeBuoy,
  Phone,
  PhoneCall,
  Search,
  Umbrella,
} from 'lucide-react';
import { EMERGENCY_CONTACTS } from '../data/northeastData';
import { useI18n } from '../i18n';

interface EmergencyResourcesPageProps {
  selectedState: string;
}

function firstDialableNumber(phone: string): string | null {
  const match = phone.replace(/[\s()-]/g, '').match(/\+?\d{3,}/);
  return match ? match[0] : null;
}

export function EmergencyResourcesPage({ selectedState }: EmergencyResourcesPageProps) {
  const { dict, tLookup, plain } = useI18n();
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState(selectedState);

  const states = useMemo(
    () => Array.from(new Set(EMERGENCY_CONTACTS.map((c) => c.state))).sort(),
    []
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return EMERGENCY_CONTACTS.filter((c) => {
      if (stateFilter !== 'ALL' && c.state !== 'All India' && c.state !== stateFilter) return false;
      if (
        q &&
        !`${c.authority} ${c.state} ${c.phone} ${c.category} ${c.notes}`.toLowerCase().includes(q)
      )
        return false;
      return true;
    });
  }, [search, stateFilter]);

  const staySafeSections = [
    {
      title: plain.staySafe.beforeTitle,
      items: plain.staySafe.beforeItems,
      icon: Umbrella,
      tint: 'bg-[#EBF5EF] text-[#235B3C]',
    },
    {
      title: plain.staySafe.signsTitle,
      items: plain.staySafe.signsItems,
      icon: Eye,
      tint: 'bg-[#FDF8E4] text-[#7A5E08]',
    },
    {
      title: plain.staySafe.duringTitle,
      items: plain.staySafe.duringItems,
      icon: AlertTriangle,
      tint: 'bg-[#FAEAEA] text-[#8E2424]',
    },
    {
      title: plain.staySafe.helpTitle,
      items: plain.staySafe.helpItems,
      icon: LifeBuoy,
      tint: 'bg-[#ECE8DD] text-[#183D32]',
    },
  ];

  const quickNumbers = [
    { label: 'All Emergency (24×7)', number: '112', color: 'bg-[#C94040] hover:bg-[#A83232] text-white' },
    { label: 'NDMA Helpline', number: '1078', color: 'bg-[#183D32] hover:bg-[#214F41] text-white' },
    { label: 'Ambulance', number: '108', color: 'bg-[#477A5C] hover:bg-[#3A664C] text-white' },
    { label: 'State Control Room', number: '1070', color: 'bg-white hover:bg-[#ECE8DD] text-[#183D32] border border-[#D9DED8]' },
    { label: 'District Control Room', number: '1077', color: 'bg-white hover:bg-[#ECE8DD] text-[#183D32] border border-[#D9DED8]' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#183D32] tracking-tight">
            {plain.staySafe.title}
          </h1>
          <p className="text-sm text-[#4B5B52] mt-1 max-w-3xl">{plain.staySafe.subtitle}</p>
        </div>
        <a
          href="tel:112"
          className="px-5 py-3 text-sm font-semibold bg-[#C94040] hover:bg-[#A83232] text-white rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap"
        >
          <PhoneCall className="w-4 h-4" aria-hidden="true" />
          {plain.staySafe.callEmergency}
        </a>
      </div>

      {/* Tap-to-call quick strip */}
      <div className="flex flex-wrap gap-2.5">
        {quickNumbers.map((q) => (
          <a
            key={q.number}
            href={`tel:${q.number}`}
            className={`px-4 py-2.5 rounded-lg inline-flex items-center gap-2 text-xs sm:text-sm font-semibold transition-colors ${q.color}`}
          >
            <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="font-mono tabular-nums">{q.number}</span>
            <span className="font-normal opacity-90">· {q.label}</span>
          </a>
        ))}
      </div>

      {/* Prominent 4-card Stay Safe Guide */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {staySafeSections.map((sec) => {
          const Icon = sec.icon;
          return (
            <section
              key={sec.title}
              className="bg-white border border-[#D9DED8] rounded-xl p-5 sm:p-6 space-y-3.5"
            >
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${sec.tint}`}>
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <h2 className="text-base sm:text-lg font-bold text-[#183D32] leading-snug">
                  {sec.title}
                </h2>
              </div>
              <ul className="space-y-2.5 text-sm text-[#1D2B24] list-disc pl-5 leading-relaxed">
                {sec.items.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      {/* Multilingual safety notice */}
      <div className="bg-[#FAF8F2] border border-[#D9DED8] rounded-lg px-4 py-3 text-xs text-[#4B5B52]">
        <strong className="text-[#183D32]">{dict.emergency.langSafetyLabel}</strong>{' '}
        {dict.common.emergencyLanguageNote}
      </div>

      {/* Contacts Search & Directory with tap-to-call */}
      <div className="bg-white border border-[#D9DED8] rounded-xl overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-[#D9DED8] flex flex-wrap items-center gap-3">
          <h2 className="text-base font-semibold text-[#183D32] mr-auto">
            {dict.emergency.directoryTitle}
          </h2>
          <div className="relative min-w-[200px] flex-1 sm:flex-none">
            <Search className="w-4 h-4 text-[#6C7B72] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={dict.emergency.searchPlaceholder}
              className="w-full h-9 pl-8 pr-3 text-xs bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
            />
          </div>
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            aria-label={dict.common.state}
            className="h-9 px-2.5 text-xs bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
          >
            <option value="ALL">{dict.emergency.allStatesNational}</option>
            {states.map((s) => (
              <option key={s} value={s}>
                {tLookup('states', s)}
              </option>
            ))}
          </select>
        </div>

        <div className="divide-y divide-[#D9DED8]/70">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#6C7B72]">{dict.common.noResults}</div>
          ) : (
            filtered.map((contact) => {
              const dial = firstDialableNumber(contact.phone);
              return (
                <div
                  key={contact.id}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF8F2]"
                >
                  <div className="space-y-0.5">
                    <div className="text-xs text-[#87664D] font-medium">
                      {contact.category} · {tLookup('states', contact.state)} ·{' '}
                      {tLookup('verification', contact.verificationStatus)}
                    </div>
                    <div className="text-sm font-semibold text-[#183D32]">{contact.authority}</div>
                    <div className="text-xs text-[#4B5B52]">
                      {contact.coverage} — {contact.notes}
                    </div>
                  </div>
                  {dial ? (
                    <a
                      href={`tel:${dial}`}
                      className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#EBF5EF] hover:bg-[#D8ECDF] text-[#183D32] rounded-lg shrink-0 transition-colors"
                    >
                      <Phone className="w-4 h-4 text-[#477A5C]" aria-hidden="true" />
                      <span className="font-mono tabular-nums text-sm font-bold whitespace-nowrap">
                        {contact.phone}
                      </span>
                    </a>
                  ) : (
                    <div className="flex items-center gap-2 shrink-0">
                      <Phone className="w-4 h-4 text-[#477A5C]" aria-hidden="true" />
                      <span className="font-mono tabular-nums text-sm font-bold text-[#183D32] whitespace-nowrap">
                        {contact.phone}
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Additional Before / During / After Guidance */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {dict.emergency.phases.map((sec, idx) => (
          <section key={idx} className="bg-white border border-[#D9DED8] rounded-xl p-5 space-y-3">
            <div className="text-xs font-mono text-[#477A5C] font-medium">
              0{idx + 1}. {dict.emergency.safetyGuideLabel}
            </div>
            <h2 className="text-base font-semibold text-[#183D32]">{sec.title}</h2>
            <ul className="space-y-2.5 text-[13px] text-[#4B5B52] list-disc pl-5">
              {sec.items.map((item, i) => (
                <li key={i} className="leading-relaxed">
                  {item}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
