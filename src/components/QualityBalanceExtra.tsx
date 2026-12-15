export function QualityBalanceExtra({
  rows,
}: {
  rows: { label: string; balance: string }[];
}) {
  return (
    <section className="extra-information" aria-label="Extra information">
      <h2 className="extra-information-title">Extra information</h2>
      {rows.length === 0 ? (
        <p>No open balance.</p>
      ) : (
        <div className="detail-stat-row">
          {rows.map((row) => (
            <div key={row.label} className="detail-stat quality-balance-stat">
              <span className="detail-stat-label quality-balance-label">
                {row.label}
              </span>
              <span className="detail-stat-value">{row.balance}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
