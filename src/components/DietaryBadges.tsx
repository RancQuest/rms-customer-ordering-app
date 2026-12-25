import type { ReactElement } from 'react';
import Chip from '@mui/material/Chip';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import LeafIcon from '@mui/icons-material/EnergySavingsLeafOutlined';
import WhatshotOutlinedIcon from '@mui/icons-material/WhatshotOutlined';
import { dietaryLabels, type DietaryTone } from '@/lib/menu';

const TONES: Record<DietaryTone, { bg: string; fg: string; border: string }> = {
  warning: { bg: '#fffbeb', fg: '#92400e', border: '#fcd34d' },
  veg: { bg: '#f0fdf4', fg: '#166534', border: '#bbf7d0' },
  spicy: { bg: '#fef2f2', fg: '#991b1b', border: '#fecaca' },
  neutral: { bg: '#f9fafb', fg: '#374151', border: '#e5e7eb' },
};

const ICONS: Partial<Record<DietaryTone, ReactElement>> = {
  warning: <WarningAmberRoundedIcon />,
  veg: <LeafIcon />,
  spicy: <WhatshotOutlinedIcon />,
};

/** The item's dietary labels as small chips; allergen warnings ("Contains nuts") stand out in amber. */
export function DietaryBadges({ info, size = 'small' }: { info?: string | null; size?: 'small' | 'medium' }) {
  const labels = dietaryLabels(info);
  if (!labels.length) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {labels.map(({ label, tone }) => {
        const c = TONES[tone];
        return (
          <Chip
            key={label}
            label={label}
            icon={ICONS[tone]}
            size="small"
            variant="outlined"
            sx={{
              height: size === 'small' ? 22 : 26,
              fontSize: size === 'small' ? 11.5 : 13,
              fontWeight: tone === 'warning' ? 700 : 500,
              bgcolor: c.bg,
              color: c.fg,
              borderColor: c.border,
              '& .MuiChip-icon': { color: c.fg, fontSize: size === 'small' ? 14 : 16, ml: '6px' },
            }}
          />
        );
      })}
    </div>
  );
}
