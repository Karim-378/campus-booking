export default function Pagination({ page, totalPages, onChange }) {
  if (!totalPages || totalPages <= 1) return null;
  return (
    <nav className="pagination" aria-label="Pagination">
      <button className="btn" onClick={() => onChange(page - 1)} disabled={page <= 1}>Previous</button>
      <span aria-live="polite">Page {page} of {totalPages}</span>
      <button className="btn" onClick={() => onChange(page + 1)} disabled={page >= totalPages}>Next</button>
    </nav>
  );
}
