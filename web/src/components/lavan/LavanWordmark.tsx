// LAVAN wordmark as used on lavan.pl: the name over a small label set between two gold rules.
type LavanWordmarkProps = {
  label?: string;
  tone?: 'light' | 'dark';
  size?: 'md' | 'lg';
};

export default function LavanWordmark({ label = 'GROUP', tone = 'light', size = 'md' }: LavanWordmarkProps) {
  const nameColor = tone === 'light' ? 'text-white' : 'text-lavan-navy';
  const labelColor = tone === 'light' ? 'text-lavan-goldL' : 'text-lavan-goldD';
  const ruleColor = tone === 'light' ? 'bg-lavan-goldL' : 'bg-lavan-gold';
  const nameSize = size === 'lg' ? 'text-[30px]' : 'text-[24px] md:text-[28px]';

  return (
    <span className="inline-flex flex-col items-center gap-[3px]" dir="ltr">
      <span className={`font-latin font-medium leading-none tracking-[3px] ${nameSize} ${nameColor}`}>LAVAN</span>
      <span className={`flex items-center gap-2 text-[9px] leading-none tracking-[4.5px] ${labelColor}`}>
        <span className={`h-px w-[22px] ${ruleColor}`} aria-hidden="true" />
        {label}
        <span className={`h-px w-[22px] ${ruleColor}`} aria-hidden="true" />
      </span>
    </span>
  );
}
