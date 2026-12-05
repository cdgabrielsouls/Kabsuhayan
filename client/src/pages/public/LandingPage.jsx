import { Link } from "react-router-dom";
import { Brand } from "./PublicPages";
import { getAuthToken, getStoredUser } from "../../services/api";
import "./LandingPage.css";

export default function LandingPage() {
  const isLoggedIn = Boolean(getAuthToken());
  const account = getStoredUser();
  return (
    <div className="landing-page">
      <div className="landing-shell">
        <nav className="landing-nav" aria-label="Main navigation">
          <Brand />
          <div className="landing-nav-actions">
            {isLoggedIn ? <Link to="/app/profile" className="landing-avatar" aria-label={`Open ${account?.name || "your"} profile`} title={account?.name || "Profile"}>{account?.name?.[0]?.toUpperCase() || "A"}</Link> : <>
              <Link to="/login">Log in</Link>
              <Link to="/register" className="landing-signup">Create account</Link>
            </>}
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
              <span> Kabsuhenyos.</span>
            </h1>
            <p className="landing-description">
              Need a book, uniform, or school essential? Find one from a fellow
              Kabsuhenyo—or pass along something you no longer use.
            </p>
            <div className="landing-actions">
              <Link to="/app/marketplace" className="landing-primary">
                Browse items
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M4 10h11M10 5l5 5-5 5" />
                </svg>
              </Link>
              {!isLoggedIn && <Link to="/register" className="landing-secondary">Create an account</Link>}
            </div>
            <p className="landing-note">Made for CvSU Indang students.</p>
          </section>

          <aside className="landing-poster" aria-label="KabsuHayan campus marketplace">
            <div className="landing-poster-top">
              <span>KABSUHAYAN</span>
              <span>CVSU · INDANG</span>
            </div>
            <div className="landing-poster-center">
              <img className="landing-poster-mark" src="/kabsuhayan-icon.png" alt="" />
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
          <span>Buy · Sell · Rent around campus</span>
        </footer>
      </div>
    </div>
  );
}
