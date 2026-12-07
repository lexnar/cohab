// The bank's logo next to its connection. Drawn in the theme's text color, so it reads in
// light and dark. Only Crew has one for now; others show their name.
export function BankMark({ name, height = 20 }: { name: string; height?: number }) {
  if (!/crew/i.test(name)) return <span style={{ fontWeight: 700 }}>{name}</span>;
  return (
    <span
      role="img"
      aria-label="Crew"
      style={{
        display: "inline-block",
        height,
        width: height * 4,
        verticalAlign: "middle",
        backgroundColor: "currentColor",
        WebkitMask: "url(/crew-logo.png) left center / contain no-repeat",
        mask: "url(/crew-logo.png) left center / contain no-repeat",
      }}
    />
  );
}
