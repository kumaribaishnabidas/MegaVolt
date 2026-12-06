export default function FeaturePager({ items, activeIndex, onNavigate, label = "Feature page navigation" }) {
  if (!items?.length) return null;
  const previous = activeIndex > 0 ? items[activeIndex - 1] : null;
  const next = activeIndex < items.length - 1 ? items[activeIndex + 1] : null;
  return (
    <nav className="feature-pager" aria-label={label}>
      <button type="button" className="feature-pager-button" onClick={() => previous && onNavigate(previous.id)} disabled={!previous}>
        <span aria-hidden="true">←</span><span><small>Previous</small><strong>{previous?.label || "First feature"}</strong></span>
      </button>
      <p aria-live="polite"><strong>{activeIndex + 1}</strong><span> of {items.length} features: {items[activeIndex]?.label}</span></p>
      <button type="button" className="feature-pager-button feature-pager-next" onClick={() => next && onNavigate(next.id)} disabled={!next}>
        <span><small>Next</small><strong>{next?.label || "Last feature"}</strong></span><span aria-hidden="true">→</span>
      </button>
    </nav>
  );
}
