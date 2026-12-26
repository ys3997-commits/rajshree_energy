import "../hub.css";

export default function HubLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="hub-root">{children}</div>;
}
