import './site.css';

export const metadata = {
  title: { default: 'Series Viral Box', template: '%s | Series Viral Box' },
  description: 'Browse short series and episodes from the Series Viral Box catalog.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <header>
          <a className="skip-link" href="#main-content">Skip to content</a>
          <a href="/" aria-label="Series Viral Box home">Series Viral Box</a>
          <nav aria-label="Main navigation"><a href="/">Browse series</a><a href="/admin/catalog">Operations</a></nav>
        </header>
        <main id="main-content">{children}</main>
      </body>
    </html>
  );
}
