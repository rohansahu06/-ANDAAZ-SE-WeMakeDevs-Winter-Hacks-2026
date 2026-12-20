import { CheckCircle2, HelpCircle, Mic, Scale } from 'lucide-react';
import type { MeasurementProvenance } from '../types/recipe';

interface ProvenanceLabelProps {
  provenance: MeasurementProvenance;
}

const PROVENANCE_CONFIG: Record<
  MeasurementProvenance,
  {
    label: string;
    colorClass: string;
    Icon: typeof Mic;
  }
> = {
  explicit: {
    label: 'Explicitly spoken',
    colorClass: 'text-[#231C18]',
    Icon: Mic,
  },
  estimated: {
    label: 'Estimated (density)',
    colorClass: 'text-[#8A4810]',
    Icon: Scale,
  },
  user_confirmed: {
    label: 'User confirmed',
    colorClass: 'text-[#2D6A4F]',
    Icon: CheckCircle2,
  },
  unknown: {
    label: 'Unknown · Needs clarification',
    colorClass: 'text-[#8C2F2B]',
    Icon: HelpCircle,
  },
};

export function ProvenanceLabel({ provenance }: ProvenanceLabelProps) {
  const cfg = PROVENANCE_CONFIG[provenance] ?? PROVENANCE_CONFIG.unknown;
  const Icon = cfg.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${cfg.colorClass}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}
