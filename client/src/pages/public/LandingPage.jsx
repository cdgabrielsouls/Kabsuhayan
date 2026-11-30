import { Link } from "react-router-dom";
import { Brand } from "./PublicPages";
import "./LandingPage.css";

export default function LandingPage() {
  return (
    <div className="landing-page">
      <div className="landing-shell">
        <nav className="landing-nav" aria-label="Main navigation">
          <Brand />
          <div className="landing-nav-actions">
            <Link to="/login">Log in</Link>
            <Link to="/register" className="landing-signup">Create account</Link>
          </div>
        </nav>

        <main className="landing-hero">
          <section className="landing-copy" aria-labelledby="landing-title">
            <p className="landing-eyebrow">
              <span aria-hidden="true" />
              CvSU Indang Main Campus
            </p>
            <h1 id="landing-title">
              A marketplace for
              <span> campus life.</span>
            </h1>
            <p className="landing-description">
              Find books, uniforms, and school essentials from fellow CvSU Indang
              students. Buy, sell, or rent what you need.
            </p>
            <div className="landing-actions">
              <Link to="/app/marketplace" className="landing-primary">
                Browse items
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M4 10h11M10 5l5 5-5 5" />
                </svg>
              </Link>
              <Link to="/register" className="landing-secondary">Create an account</Link>
            </div>
            <p className="landing-note">For students at CvSU Indang.</p>
          </section>

          <aside className="landing-poster" aria-label="KabsuHayan campus marketplace">
            <div className="landing-poster-top">
              <span>KABSUHAYAN</span>
              <span>CVSU · INDANG</span>
            </div>
            <div className="landing-poster-center">
              <span className="landing-poster-mark" aria-hidden="true">K</span>
              <span className="landing-poster-index">01</span>
            </div>
            <div className="landing-poster-bottom">
              <span>INDANG MAIN CAMPUS</span>
              <strong>BUY <i /> SELL <i /> RENT</strong>
            </div>
          </aside>
        </main>

        <footer className="landing-footer">
          <span>© 2026 KabsuHayan · CvSU Indang Main Campus</span>
          <span>Campus marketplace</span>
        </footer>
      </div>
    </div>
  );
}
