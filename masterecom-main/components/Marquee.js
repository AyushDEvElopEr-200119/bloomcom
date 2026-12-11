// Two rows running in opposite directions: solid on top, outlined below.
export default function Marquee({ text }) {
  const row = Array.from({ length: 6 }, (_, i) => <span key={i}>{text}<i className="odot big" /></span>);
  return (
    <div className="marquee marquee-duo" aria-hidden>
      <div className="marquee-inner">{row}{row}</div>
      <div className="marquee-inner rev outline">{row}{row}</div>
    </div>
  );
}
