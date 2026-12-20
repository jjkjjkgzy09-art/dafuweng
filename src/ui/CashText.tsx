import { splitCashTokens } from "../../shared/cashflow";

export function CashText({ text }: { text: string }) {
  return (
    <>
      {splitCashTokens(text).map((part, index) =>
        part.tone ? (
          <span key={`${part.text}-${index}`} className={part.tone === "in" ? "cash-in" : "cash-out"}>
            {part.text}
          </span>
        ) : (
          <span key={`${part.text}-${index}`}>{part.text}</span>
        ),
      )}
    </>
  );
}
