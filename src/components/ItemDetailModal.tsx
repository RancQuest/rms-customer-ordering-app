import { useMemo, useState } from 'react';
import Dialog from '@mui/material/Dialog';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Radio from '@mui/material/Radio';
import Checkbox from '@mui/material/Checkbox';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import { DietaryBadges } from './DietaryBadges';
import {
  groupRuleText,
  initialSelection,
  isSingleChoice,
  selectedChoices,
  selectionProblem,
  unitPrice,
  type OptionGroup,
  type Selection,
} from '@/lib/menu';
import type { MenuItem, Modifier, Variant } from '@/types/api';

export interface AddToCartPayload {
  menuItem: MenuItem;
  quantity: number;
  selectedVariants: Variant[];
  selectedModifiers: Modifier[];
  specialInstructions?: string;
}

interface Props {
  item: MenuItem;
  groups: OptionGroup[];
  money: (amount: number) => string;
  onClose: () => void;
  onAdd: (payload: AddToCartPayload) => void;
  /** Set when the item can't be ordered right now (its menu isn't being served); shown instead of Add. */
  unavailableReason?: string;
}

/** Item details: choose options (following each group's rules), quantity and a note, then add to the order. */
export function ItemDetailModal({ item, groups, money, onClose, onAdd, unavailableReason }: Props) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const [selection, setSelection] = useState<Selection>(() => initialSelection(groups));
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');
  const [triedAdd, setTriedAdd] = useState(false);

  const problem = selectionProblem(groups, selection);
  const total = useMemo(() => unitPrice(item, groups, selection) * quantity, [item, groups, selection, quantity]);

  const toggle = (group: OptionGroup, choiceId: string) => {
    setSelection((prev) => {
      const current = prev[group.id] ?? [];
      if (isSingleChoice(group)) return { ...prev, [group.id]: [choiceId] };
      if (current.includes(choiceId)) return { ...prev, [group.id]: current.filter((id) => id !== choiceId) };
      if (group.max === 1) return { ...prev, [group.id]: [choiceId] };
      if (current.length >= group.max) return prev;
      return { ...prev, [group.id]: [...current, choiceId] };
    });
  };

  const handleAdd = () => {
    if (unavailableReason) return;
    if (problem) {
      setTriedAdd(true);
      return;
    }
    const variants = selectedChoices(groups, selection, 'variant');
    const modifiers = selectedChoices(groups, selection, 'modifier');
    onAdd({
      menuItem: item,
      quantity,
      selectedVariants: item.variants.filter((v) => variants.some((c) => c.id === v.id)),
      selectedModifiers: item.modifiers.filter((m) => modifiers.some((c) => c.id === m.id)),
      specialInstructions: note.trim() || undefined,
    });
  };

  return (
    <Dialog open onClose={onClose} fullScreen={fullScreen} fullWidth maxWidth="sm" scroll="paper">
      <div className="flex max-h-full flex-col">
        <div className="flex items-start gap-3 border-b border-gray-100 px-5 pb-4 pt-5">
          <div className="min-w-0 flex-1">
            <Typography variant="h6" fontWeight={700} lineHeight={1.25}>
              {item.name}
            </Typography>
            <Typography variant="subtitle1" fontWeight={600} sx={{ color: 'primary.main', mt: 0.25 }}>
              {money(item.basePrice)}
            </Typography>
          </div>
          <IconButton onClick={onClose} aria-label="Close" sx={{ mt: -0.5, mr: -1 }}>
            <CloseRoundedIcon />
          </IconButton>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {item.description && (
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
              {item.description}
            </Typography>
          )}
          <DietaryBadges info={item.dietaryInfo} size="medium" />

          {groups.map((group) => {
            const chosen = selection[group.id] ?? [];
            const single = isSingleChoice(group);
            const missing = triedAdd && chosen.length < group.min;
            const full = !single && chosen.length >= group.max;
            return (
              <fieldset key={group.id} className="mt-5 border-0 p-0">
                <div className="mb-1 flex items-baseline justify-between gap-2">
                  <legend className="p-0">
                    <Typography component="span" fontWeight={700}>
                      {group.name}
                    </Typography>
                  </legend>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                      missing ? 'bg-red-100 text-red-700' : group.min > 0 ? 'bg-orange-50 text-orange-700' : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {groupRuleText(group)}
                  </span>
                </div>
                <div className="divide-y divide-gray-100 rounded-xl border border-gray-200">
                  {group.choices.map((choice) => {
                    const checked = chosen.includes(choice.id);
                    const disabled = !checked && full && group.max > 1;
                    return (
                      <label
                        key={choice.id}
                        className={`flex cursor-pointer items-center gap-2 px-2 py-1 ${disabled ? 'cursor-not-allowed opacity-50' : 'hover:bg-orange-50/40'}`}
                      >
                        {single ? (
                          <Radio
                            size="small"
                            checked={checked}
                            onChange={() => toggle(group, choice.id)}
                            name={group.id}
                          />
                        ) : (
                          <Checkbox
                            size="small"
                            checked={checked}
                            disabled={disabled}
                            onChange={() => toggle(group, choice.id)}
                          />
                        )}
                        <span className="flex-1 text-sm">{choice.name}</span>
                        {choice.priceDelta !== 0 && (
                          <span className="pr-2 text-sm text-gray-600">
                            {choice.priceDelta > 0 ? '+' : '−'}
                            {money(Math.abs(choice.priceDelta))}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}

          <TextField
            label="Special instructions"
            placeholder="Allergies, no onions, extra sauce…"
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 200))}
            fullWidth
            multiline
            minRows={2}
            size="small"
            sx={{ mt: 3 }}
            helperText={note.length > 150 ? `${200 - note.length} characters left` : ' '}
          />
        </div>

        <div className="border-t border-gray-100 px-5 py-3">
          {triedAdd && problem && (
            <Typography variant="body2" color="error" sx={{ mb: 1 }} role="alert">
              {problem}
            </Typography>
          )}
          <div className="flex items-center gap-3">
            <div className="flex items-center rounded-full border border-gray-300">
              <IconButton size="small" aria-label="Fewer" disabled={quantity <= 1} onClick={() => setQuantity((q) => q - 1)}>
                <RemoveIcon fontSize="small" />
              </IconButton>
              <span className="min-w-[2rem] text-center font-semibold" aria-live="polite">
                {quantity}
              </span>
              <IconButton size="small" aria-label="More" disabled={quantity >= 50} onClick={() => setQuantity((q) => q + 1)}>
                <AddIcon fontSize="small" />
              </IconButton>
            </div>
            <Button
              variant="contained"
              size="large"
              fullWidth
              disableElevation
              onClick={handleAdd}
              disabled={!!unavailableReason}
              sx={{ borderRadius: 999, fontWeight: 700, textTransform: 'none', opacity: problem ? 0.7 : 1 }}
            >
              {unavailableReason ?? (problem && !triedAdd ? problem : `Add to order · ${money(total)}`)}
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
