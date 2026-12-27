function PhoneMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none">
        <rect x="6.2" y="2.8" width="11.6" height="18.4" rx="3" stroke="currentColor" strokeWidth="1.8" />
        <path d="M10 5.8h4M11 18.2h2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </span>
  )
}

export default function Navbar() {
  return (
    <header className="site-header">
      <a className="brand" href="#home" aria-label="Revalue home">
        <PhoneMark />
        <span>revalue<span className="brand-period">.</span></span>
      </a>
      <nav className="nav-links" aria-label="Main navigation">
        <a href="#predict">Price estimator</a>
        <a href="#insights">Model insights</a>
        <a href="#about">About project</a>
      </nav>
      <a className="nav-cta" href="#predict">Get an estimate <span aria-hidden="true">↗</span></a>
    </header>
  )
}
