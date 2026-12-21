// The icon of every move label, drawn for Vesper.
import { useId, type ReactNode } from "react";
import { colors, labels } from "./review";
const Bang = ({ x }: { x: number }) => (
  <>
    <path
      d={"M" + (x - 2.1) + " 7.6h4.2l-.8 10.2h-2.6z"}
      stroke="#fff"
      strokeWidth="1.5"
    />
    <circle cx={x} cy="23.3" r="2.35" />
  </>
);
const Ask = ({ x }: { x: number }) => (
  <>
    <path
      d={
        "M" +
        (x - 4) +
        " 11.9a4.05 4.05 0 1 1 6.3 3.4C" +
        (x + 0.7) +
        " 16.3 " +
        x +
        " 17 " +
        x +
        " 18.3"
      }
      fill="none"
      stroke="#fff"
      strokeWidth="3.3"
    />
    <circle cx={x} cy="23.4" r="2.2" />
  </>
);
const art: Record<string, ReactNode> = {
  Brilliant: (
    <>
      <Bang x={11.7} />
      <Bang x={20.3} />
    </>
  ),
  Great: <Bang x={16} />,
  Tricky: (
    <>
      <Bang x={9.6} />
      <Ask x={19.6} />
    </>
  ),
  Book: (
    <path
      d="M15.2 10.4C12.9 8.9 10 8.3 6.6 8.5v13.3c3.4-.2 6.3.4 8.6 1.9zM16.8 10.4c2.3-1.5 5.2-2.1 8.6-1.9v13.3c-3.4-.2-6.3.4-8.6 1.9z"
      stroke="#fff"
      strokeWidth="1"
    />
  ),
  Best: (
    <path
      d="M16 7.2l2.65 5.6 6.1.8-4.45 4.25 1.1 6.05L16 20.95 10.6 23.9l1.1-6.05L7.25 13.6l6.1-.8z"
      stroke="#fff"
      strokeWidth="1.6"
    />
  ),
  Excellent: (
    <g stroke="#fff" strokeWidth="1.1">
      <path d="M8 14.9h2.9v8.6H8z" />
      <path d="M12.9 14.6c1.9-1.7 2.8-3.6 3-6.4.1-1.5 3.1-1.2 3.1 1.5 0 1.4-.3 2.6-.8 3.7h4.5c1.6 0 2.1 1.6 1.2 2.5.8.7.7 2-.2 2.5.5.9.1 1.9-.8 2.3.2 1.2-.6 2-1.8 2h-4.4c-1.6 0-2.7-.5-3.8-1.1z" />
    </g>
  ),
  Good: (
    <path
      d="M8.9 16.6l4.7 4.7 9.6-10"
      fill="none"
      stroke="#fff"
      strokeWidth="4"
    />
  ),
  Inaccuracy: (
    <>
      <Ask x={12.2} />
      <Bang x={22} />
    </>
  ),
  Mistake: <Ask x={16} />,
  Miss: (
    <path
      d="M10.8 10.8l10.4 10.4M21.2 10.8L10.8 21.2"
      fill="none"
      stroke="#fff"
      strokeWidth="4"
    />
  ),
  Blunder: (
    <>
      <Ask x={10.6} />
      <Ask x={21} />
    </>
  ),
};
export const colorOf = (label: string) => colors[labels.indexOf(label)];
export function Badge({ name }: { name: string }) {
  const id = useId(),
    color = colorOf(name);
  return (
    <svg className="badge" viewBox="0 0 32 32" role="img" aria-label={name}>
      <title>{name}</title>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#fff" stopOpacity=".16" />
          <stop offset=".55" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".14" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="15.5" fill={color} />
      <circle cx="16" cy="16" r="15.5" fill={"url(#" + id + ")"} />
      <g fill="#fff" strokeLinecap="round" strokeLinejoin="round">
        {art[name]}
      </g>
    </svg>
  );
}
