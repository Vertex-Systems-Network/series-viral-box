import AdminCatalogPanel from './panel.js';

export const metadata = { title: 'Catalog operations' };

export default function AdminCatalogPage() {
  return (
    <section className="admin-page" aria-labelledby="admin-title">
      <p className="eyebrow">OPERATIONS</p>
      <h1 id="admin-title">Catalog operations</h1>
      <p>Review source sync health and fixture media readiness. Requests require the media admin token.</p>
      <AdminCatalogPanel />
    </section>
  );
}
