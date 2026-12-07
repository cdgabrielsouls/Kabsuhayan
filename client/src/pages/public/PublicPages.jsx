import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { loginAccount, registerAccount, requestPasswordReset, resetPassword, resetPasswordWithCode } from "../../services/api";

export function Brand({ to = "/" }) {
  return <Link className="wordmark" to={to}><img className="wordmark-icon" src="/kabsuhayan-icon.png" alt="" /><span>Kabsu<b>Hayan</b><small>Indang Main Campus</small></span></Link>;
}

function accountFields(form) {
  return {
    name: form.get("name"),
    studentNumber: form.get("studentNumber"),
    email: form.get("email"),
    password: String(form.get("password") || ""),
  };
}

async function submitAccount(mode, form) {
  const account = accountFields(form);
  if (mode === "register" && !/^[^\s@]+@cvsu\.edu\.ph$/i.test(String(account.email || "").trim())) {
    throw new Error("Use a CvSU email address to register (for example, name@cvsu.edu.ph).");
  }
  if (mode === "register" && account.password !== form.get("confirmPassword")) {
    throw new Error("Your passwords do not match.");
  }
  return mode === "register"
    ? registerAccount(account)
    : loginAccount({ email: account.email, password: account.password, rememberMe: form.get("rememberMe") === "on" });
}

function AuthButtonContent({ submitting, label, loadingLabel }) {
  return submitting ? loadingLabel : label;
}

function AuthScreenLoader({ message }) {
  return <div className="auth-screen-loader" role="status" aria-live="polite">
    <div className="auth-screen-loader-content">
      <img src="/kabsuhayan-icon.png" alt="" />
      <span>{message}</span>
    </div>
  </div>;
}

function AuthArtworkPanel() {
  return <aside className="auth-campus-panel">
    <Brand />
    <div className="auth-campus-copy">
      <p className="auth-campus-kicker">CvSU Indang Main Campus</p>
      <h2>Need something for class?<br />Start here.</h2>
      <p>Buy, sell, or rent with fellow Kabsuhenyos.</p>
    </div>
    <div className="auth-campus-bottom">
      <span>CVSU · INDANG</span>
      <span>STUDENT MARKETPLACE</span>
    </div>
  </aside>;
}

function AuthPage({ mode, title, intro }) {
  const [notice, setNotice] = useState("");
  const [noticeType, setNoticeType] = useState("error");
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = searchParams.get("next") || "/app/marketplace";

  const submit = async (event) => {
    event.preventDefault();
    setNotice("");
    setNoticeType("error");
    const form = new FormData(event.currentTarget);
    if (mode === "verify") {
      setNotice("Email verification and password reset are not available yet.");
      return;
    }
    setSubmitting(true);
    try {
      const account = await submitAccount(mode, form);
      navigate(account.user?.role === "admin" ? "/admin" : next, { replace: true });
    } catch (error) {
      setNotice(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className={`auth-page auth-page-${mode}`}>
      <div className="auth-layout">
        <AuthArtworkPanel />

        <section className="auth-panel">
          <p className="eyebrow">YOUR CVSU ACCOUNT</p>
          <h1>{title}</h1>
          <p className="auth-intro">{intro}</p>
          <form className="app-form" onSubmit={submit}>
            {mode === "register" && <>
              <label>Full name<input name="name" required minLength="2" maxLength="100" placeholder="Your full name" /></label>
              <label>Student number<input name="studentNumber" required placeholder="e.g. 202412345" /></label>
            </>}
            {mode === "verify"
              ? <label>Verification code<input inputMode="numeric" required placeholder="Enter the code from your email" /></label>
              : <label>CvSU email<input name="email" type="email" required placeholder="name@cvsu.edu.ph" /></label>}
            {!["verify", "forgot"].includes(mode) && <label>Password<input name="password" type="password" required minLength="8" placeholder="At least 8 characters" /></label>}
            {mode === "register" && <label>Confirm password<input name="confirmPassword" type="password" required minLength="8" placeholder="Enter your password again" /></label>}
            {mode === "login" && <div className="form-inline"><label><input name="rememberMe" type="checkbox" /> Remember me</label><Link to="/forgot-password">Forgot password?</Link></div>}
            <button className="button button-primary form-button" disabled={submitting} aria-busy={submitting}><AuthButtonContent submitting={submitting} loadingLabel={mode === "login" ? "Signing in…" : "Creating account…"} label={mode === "login" ? "Log in" : mode === "register" ? "Create account" : "Verify email"} /></button>
          </form>
          {notice && <p className={`form-notice ${noticeType}`} role={noticeType === "success" ? "status" : "alert"}>{notice}</p>}
          <p className="auth-switch">
            {mode === "login" ? "New here?" : "Already have an account?"}{" "}
            <Link to={mode === "login" ? `/register?next=${encodeURIComponent(next)}` : `/login?next=${encodeURIComponent(next)}`}>
              {mode === "login" ? "Create an account" : "Log in"}
            </Link>
          </p>
          <p className="auth-footer">Buy, sell, and rent with other CvSU Indang students.</p>
        </section>
      </div>
      {submitting && <AuthScreenLoader message={mode === "login" ? "Signing you in…" : "Creating your account…"} />}
    </main>
  );
}

export function LoginPage() { return <AuthPage mode="login" title="Good to see you" intro="Sign in with your CvSU email to pick up where you left off." />; }
export function RegisterPage() { return <AuthPage mode="register" title="Join KabsuHayan" intro="Sign up with your CvSU email to buy, sell, or rent around campus." />; }
export function VerifyEmailPage() { return <AuthPage mode="verify" title="Check your email" intro="Email verification is not set up yet." />; }
export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [success, setSuccess] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeType, setNoticeType] = useState("error");
  const [submitting, setSubmitting] = useState(false);

  const sendCode = async (targetEmail) => {
    setSubmitting(true);
    setNotice("");
    setNoticeType("error");
    try {
      const response = await requestPasswordReset(targetEmail);
      setEmail(targetEmail);
      setCodeSent(true);
      setNotice(response.message);
      setNoticeType("success");
    } catch (error) {
      setNotice(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (!codeSent) {
      await sendCode(String(form.get("email") || "").trim());
      return;
    }

    const password = String(form.get("password") || "");
    if (password !== form.get("confirmPassword")) {
      setNotice("Your passwords do not match.");
      setNoticeType("error");
      return;
    }

    setSubmitting(true);
    setNotice("");
    setNoticeType("error");
    try {
      const response = await resetPasswordWithCode(email, String(form.get("code") || "").trim(), password);
      setNotice(response.message);
      setNoticeType("success");
      setSuccess(true);
    } catch (error) {
      setNotice(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  return <main className="auth-page auth-page-forgot">
    <div className="auth-layout">
      <AuthArtworkPanel />
      <section className="auth-panel">
        <p className="eyebrow">YOUR CVSU ACCOUNT</p>
        <h1>{success ? "Password changed" : codeSent ? "Check your inbox" : "Forgot your password?"}</h1>
        <p className="auth-intro">{success ? "You’re all set. Use your new password to log in." : codeSent ? "Enter the six-digit code from your email, then choose a new password." : "Enter your email and we’ll send you a six-digit code."}</p>
        {success ? <Link className="button button-primary form-button" to="/login">Go to login</Link> : <form className="app-form" onSubmit={submit}>
          {!codeSent
            ? <label>Email<input name="email" type="email" required maxLength="254" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@cvsu.edu.ph" /></label>
            : <>
              <label>Email<input type="email" value={email} readOnly /></label>
              <label>Verification code<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength="6" required placeholder="Enter your 6-digit code" /></label>
              <label>New password<input name="password" type="password" required minLength="8" maxLength="128" autoComplete="new-password" placeholder="At least 8 characters" /></label>
              <label>Confirm new password<input name="confirmPassword" type="password" required minLength="8" maxLength="128" autoComplete="new-password" placeholder="Enter your new password again" /></label>
            </>}
          <button className="button button-primary form-button" type="submit" disabled={submitting} aria-busy={submitting}>
            <AuthButtonContent submitting={submitting} loadingLabel={codeSent ? "Updating password…" : "Sending code…"} label={codeSent ? "Change password" : "Send verification code"} />
          </button>
          {codeSent && <div className="form-inline">
            <button type="button" className="auth-mode-link" disabled={submitting} onClick={() => sendCode(email)}>Resend code</button>
            <button type="button" className="auth-mode-link" disabled={submitting} onClick={() => { setCodeSent(false); setNotice(""); }}>Change email</button>
          </div>}
        </form>}
        {notice && <p className={`form-notice ${noticeType}`} role={noticeType === "success" ? "status" : "alert"}>{notice}</p>}
        {!success && <p className="auth-switch"><Link to="/login">Back to login</Link></p>}
      </section>
    </div>
    {submitting && <AuthScreenLoader message={codeSent ? "Updating your password…" : "Sending verification code…"} />}
  </main>;
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const [notice, setNotice] = useState("");
  const [noticeType, setNoticeType] = useState("error");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setNotice("");
    setNoticeType("error");
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") || "");
    if (password !== form.get("confirmPassword")) {
      setNotice("Your passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await resetPassword(token, password);
      setNotice(response.message);
      setNoticeType("success");
      setSuccess(true);
    } catch (error) {
      setNotice(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  return <main className="auth-page auth-page-reset">
    <div className="auth-layout">
      <AuthArtworkPanel />
      <section className="auth-panel">
        <p className="eyebrow">YOUR CVSU ACCOUNT</p>
        <h1>Set a new password</h1>
        <p className="auth-intro">Choose a password you haven’t used for this account before.</p>
        {success ? <><p className="form-notice success" role="status">{notice}</p><Link className="button button-primary form-button" to="/login">Go to login</Link></> : token ? <>
          <form className="app-form" onSubmit={submit}>
            <label>New password<input name="password" type="password" required minLength="8" maxLength="128" autoComplete="new-password" placeholder="At least 8 characters" /></label>
            <label>Confirm new password<input name="confirmPassword" type="password" required minLength="8" maxLength="128" autoComplete="new-password" placeholder="Enter your new password again" /></label>
            <button className="button button-primary form-button" type="submit" disabled={submitting} aria-busy={submitting}><AuthButtonContent submitting={submitting} loadingLabel="Updating password…" label="Reset password" /></button>
          </form>
          {notice && <p className={`form-notice ${noticeType}`} role={noticeType === "success" ? "status" : "alert"}>{notice}</p>}
        </> : <p className="form-notice error" role="alert">This reset link is invalid or expired. <Link to="/forgot-password">Request a new link</Link>.</p>}
        {!success && <p className="auth-switch"><Link to="/login">Back to login</Link></p>}
      </section>
    </div>
    {submitting && <AuthScreenLoader message="Updating your password…" />}
  </main>;
}

export function AuthDialog({ onClose, onSuccess }) {
  const [mode, setMode] = useState("login");
  const [notice, setNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setNotice("");
    setSubmitting(true);
    try {
      const account = await submitAccount(mode, new FormData(event.currentTarget));
      onSuccess(account);
    } catch (error) {
      setNotice(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  const title = mode === "login" ? "Good to see you" : "Join KabsuHayan";
  const intro = mode === "login" ? "Sign in to save a find, message a seller, or post your own listing." : "Use your CvSU email to get started with campus buying and selling.";

  return <div className="auth-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-dialog-title">
      <button className="auth-modal-close" type="button" aria-label="Close sign in dialog" onClick={onClose}>×</button>
      <p className="eyebrow">YOUR CVSU ACCOUNT</p><h1 id="auth-dialog-title">{title}</h1><p className="auth-intro">{intro}</p>
      <form className="app-form" onSubmit={submit}>
        {mode === "register" && <><label>Full name<input name="name" required minLength="2" maxLength="100" placeholder="Your full name" /></label><label>Student number<input name="studentNumber" required placeholder="e.g. 202412345" /></label></>}
        <label>CvSU email<input name="email" type="email" required placeholder="name@cvsu.edu.ph" /></label>
        <label>Password<input name="password" type="password" required minLength="8" placeholder="At least 8 characters" /></label>
        {mode === "login" && <div className="form-inline"><label><input name="rememberMe" type="checkbox" /> Remember me</label></div>}
        {mode === "register" && <label>Confirm password<input name="confirmPassword" type="password" required minLength="8" placeholder="Enter your password again" /></label>}
        <button className="button button-primary form-button" disabled={submitting} aria-busy={submitting}><AuthButtonContent submitting={submitting} loadingLabel={mode === "login" ? "Signing in…" : "Creating account…"} label={mode === "login" ? "Log in" : "Create account"} /></button>
      </form>
      {notice && <p className="form-notice" role="alert">{notice}</p>}
      <p className="auth-switch">{mode === "login" ? "New here?" : "Already have an account?"} <button type="button" className="auth-mode-link" onClick={() => { setNotice(""); setMode(mode === "login" ? "register" : "login"); }}>{mode === "login" ? "Create an account" : "Log in"}</button></p>
      <p className="auth-footer">Buy, sell, and rent with other CvSU Indang students.</p>
    </section>
    {submitting && <AuthScreenLoader message={mode === "login" ? "Signing you in…" : "Creating your account…"} />}
  </div>;
}

export function InlineLoginPage({ nextPath, onSuccess }) {
  const [mode, setMode] = useState("login");
  const [notice, setNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  const submit = async (event) => {
    event.preventDefault();
    setNotice("");
    setSubmitting(true);
    try {
      const account = await submitAccount(mode, new FormData(event.currentTarget));
      onSuccess(account);
      navigate(account.user?.role === "admin" ? "/admin" : nextPath, { replace: true });
    } catch (error) {
      setNotice(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  const title = mode === "login" ? "Sign in to your profile" : "Join KabsuHayan";
  const intro = mode === "login" ? "See your listings, saved items, and account details." : "Sign up with your CvSU email and start buying or selling around campus.";

  return <section className="auth-inline"><div className="auth-panel"><p className="eyebrow">YOUR CVSU ACCOUNT</p><h1>{title}</h1><p className="auth-intro">{intro}</p><form className="app-form" onSubmit={submit}>
    {mode === "register" && <><label>Full name<input name="name" required minLength="2" maxLength="100" placeholder="Your full name" /></label><label>Student number<input name="studentNumber" required placeholder="e.g. 202412345" /></label></>}
    <label>CvSU email<input name="email" type="email" required placeholder="name@cvsu.edu.ph" /></label>
    <label>Password<input name="password" type="password" required minLength="8" placeholder="At least 8 characters" /></label>
    {mode === "login" && <div className="form-inline"><label><input name="rememberMe" type="checkbox" /> Remember me</label></div>}
    {mode === "register" && <label>Confirm password<input name="confirmPassword" type="password" required minLength="8" placeholder="Enter your password again" /></label>}
    <button className="button button-primary form-button" disabled={submitting} aria-busy={submitting}><AuthButtonContent submitting={submitting} loadingLabel={mode === "login" ? "Signing in…" : "Creating account…"} label={mode === "login" ? "Log in" : "Create account"} /></button>
  </form>{notice && <p className="form-notice" role="alert">{notice}</p>}
  <p className="auth-switch">{mode === "login" ? "New here?" : "Already have an account?"} <button type="button" className="auth-mode-link" onClick={() => { setNotice(""); setMode(mode === "login" ? "register" : "login"); }}>{mode === "login" ? "Create an account" : "Log in"}</button></p>
  <p className="auth-footer">Made for the CvSU Indang community.</p></div>{submitting && <AuthScreenLoader message={mode === "login" ? "Signing you in…" : "Creating your account…"} />}</section>;
}
