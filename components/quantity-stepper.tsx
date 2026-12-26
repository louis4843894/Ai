interface QuantityStepperProps {
  id: string;
  label: string;
  quantity: number;
  onChange: (rawValue: string) => void;
}

// Phones show no arrows on number inputs, so members need visible buttons.
export function QuantityStepper({ id, label, quantity, onChange }: QuantityStepperProps) {
  return (
    <div className="flex items-center gap-1">
      <button type="button" className="icon-button step-button" aria-label={`減少 ${label}`} disabled={quantity <= 1} onClick={() => onChange(String(quantity - 1))}>−</button>
      <div className="w-16">
        <label className="sr-only" htmlFor={id}>數量</label>
        <input id={id} className="quantity-input" type="number" min={1} step={1} value={quantity || ""} onChange={(event) => onChange(event.target.value)} />
      </div>
      <button type="button" className="icon-button step-button" aria-label={`增加 ${label}`} onClick={() => onChange(String(quantity + 1))}>＋</button>
    </div>
  );
}
