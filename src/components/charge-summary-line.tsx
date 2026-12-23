import { chargeIncludedVatText, chargeSummaryText, type PaymentCharge } from "@/lib/payment-fee";

export function ChargeSummaryLine({ charge }: { charge: PaymentCharge }) {
  const lines = [chargeSummaryText(charge), chargeIncludedVatText(charge)].filter(Boolean);
  if (!lines.length) return null;
  return (
    <>
      {lines.map((text) => (
        <p key={text} className="text-xs tabular-nums text-muted-foreground">
          {text}
        </p>
      ))}
    </>
  );
}
