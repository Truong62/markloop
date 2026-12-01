// A rich, fully self-contained landing page used by the onboarding wizard's
// "try a sample page" path. Created via project HTML mode so a brand-new user
// always has plenty of real elements to drop their first pin on — no site required.
//
// HARD CONSTRAINT — the prototype is served under a strict CSP
// (server: project.controller.ts getPrototype): default-src 'none', scripts only
// via nonce (so NO inline JS runs), img-src/font-src limited to the storage origin
// + data:, connect-src 'none'. Therefore this page is 100% self-contained: system
// font stack, every visual is inline SVG or pure CSS, no external images/fonts/
// scripts, no JS behaviour. The FAQ uses native <details>; all motion is CSS-only.
export const SAMPLE_PAGE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Nimbus — Analytics your team actually understands</title>
<style>
  :root {
    --ink: #18181b;
    --ink-2: #3f3f46;
    --muted: #6b7280;
    --line: #e5e7eb;
    --line-2: #f1f2f4;
    --bg: #ffffff;
    --bg-2: #fafafb;
    --accent: #4f46e5;
    --accent-ink: #4338ca;
    --accent-soft: #eef2ff;
    --green: #16a34a;
    --radius: 16px;
    --shadow-sm: 0 1px 2px rgba(24,24,27,.05), 0 1px 3px rgba(24,24,27,.06);
    --shadow-lg: 0 24px 60px -28px rgba(24,24,27,.30), 0 10px 24px -14px rgba(24,24,27,.14);
  }
  * { box-sizing: border-box; }
  html, body { overflow-x: hidden; }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, "Apple Color Emoji", sans-serif;
    color: var(--ink);
    background: var(--bg);
    line-height: 1.55;
    font-size: 16px;
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
  }
  svg { max-width: 100%; display: block; }
  a { color: inherit; }
  h1, h2, h3, h4 { margin: 0; letter-spacing: -0.02em; }
  p { margin: 0; }
  .wrap { max-width: 1120px; margin: 0 auto; padding: 0 24px; }
  .sec { padding: 96px 0; }
  .sec-tight { padding: 56px 0; }

  /* Pills / labels */
  .chip {
    display: inline-flex; align-items: center; gap: 7px;
    padding: 5px 12px; border-radius: 999px; font-size: 12.5px; font-weight: 600;
    background: var(--accent-soft); color: var(--accent-ink); letter-spacing: 0;
  }
  .chip .pip { width: 6px; height: 6px; border-radius: 50%; background: var(--accent); }

  /* Buttons */
  .btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    padding: 10px 18px; border-radius: 11px; font-size: 14.5px; font-weight: 560;
    text-decoration: none; border: 1px solid transparent; cursor: pointer;
    transition: background .15s ease, border-color .15s ease, transform .15s ease, box-shadow .15s ease;
    white-space: nowrap;
  }
  .btn svg { width: 16px; height: 16px; }
  .btn-primary { background: var(--ink); color: #fff; border-color: var(--ink); box-shadow: var(--shadow-sm); }
  .btn-primary:hover { background: #000; transform: translateY(-1px); }
  .btn-ghost { background: #fff; color: var(--ink); border-color: var(--line); }
  .btn-ghost:hover { border-color: #d4d4d8; background: var(--bg-2); }
  .btn-lg { padding: 13px 22px; font-size: 15.5px; border-radius: 12px; }
  .btn-block { width: 100%; }
  .btn-light { background: #fff; color: var(--ink); border-color: #fff; }
  .btn-light:hover { background: #f4f4f5; transform: translateY(-1px); }
  .btn-outline-light { background: transparent; color: #fff; border-color: rgba(255,255,255,.34); }
  .btn-outline-light:hover { border-color: rgba(255,255,255,.7); }

  /* Nav */
  .nav {
    position: sticky; top: 0; z-index: 50;
    background: rgba(255,255,255,.82); backdrop-filter: saturate(180%) blur(12px);
    border-bottom: 1px solid var(--line);
  }
  .nav-inner { display: flex; align-items: center; justify-content: space-between; height: 66px; }
  .brand { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 18px; letter-spacing: -0.02em; }
  .brand .mark { width: 30px; height: 30px; }
  .nav-links { display: flex; align-items: center; gap: 30px; }
  .nav-links a { color: var(--muted); text-decoration: none; font-size: 14.5px; font-weight: 480; }
  .nav-links a:hover { color: var(--ink); }
  .nav-right { display: flex; align-items: center; gap: 10px; }
  .nav-signin { color: var(--ink-2); text-decoration: none; font-size: 14.5px; font-weight: 520; padding: 8px 6px; }
  .nav-signin:hover { color: var(--ink); }

  /* Hero */
  .hero { position: relative; text-align: center; padding: 80px 0 40px; }
  .hero::before {
    content: ""; position: absolute; inset: -10% 0 auto 0; height: 620px; z-index: -1;
    background:
      radial-gradient(60% 60% at 50% 0%, rgba(79,70,229,.12), rgba(79,70,229,0) 70%),
      radial-gradient(40% 40% at 82% 8%, rgba(16,163,74,.07), rgba(16,163,74,0) 70%);
  }
  .hero h1 { font-size: clamp(2rem, 5.2vw, 3.4rem); line-height: 1.05; max-width: 800px; margin: 22px auto 0; letter-spacing: -0.035em; }
  .hero .lede { font-size: clamp(1rem, 1.6vw, 1.2rem); color: var(--muted); max-width: 640px; margin: 22px auto 0; }
  .hero-cta { margin-top: 34px; display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; }
  .hero-note { margin-top: 16px; font-size: 13px; color: var(--muted); }

  /* App window mockup */
  .hero-mock { margin: 60px auto 0; max-width: 980px; }
  .win { border: 1px solid var(--line); border-radius: 18px; overflow: hidden; background: #fff; box-shadow: var(--shadow-lg); }
  .win-bar { display: flex; align-items: center; gap: 8px; padding: 12px 16px; background: var(--bg-2); border-bottom: 1px solid var(--line-2); }
  .dot { width: 11px; height: 11px; border-radius: 50%; flex: none; }
  .win-url {
    margin-left: 14px; min-width: 0; flex: 1; max-width: 340px; height: 28px; border-radius: 8px;
    background: #fff; border: 1px solid var(--line); color: var(--muted); font-size: 12px;
    display: flex; align-items: center; gap: 7px; padding: 0 12px; overflow: hidden;
  }
  .win-url span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .win-body { display: flex; min-height: 372px; }
  .win-side { width: 208px; flex: none; padding: 18px 14px; border-right: 1px solid var(--line-2); display: flex; flex-direction: column; gap: 4px; }
  .side-item { display: flex; align-items: center; gap: 10px; padding: 9px 10px; border-radius: 9px; color: var(--muted); font-size: 13px; font-weight: 500; }
  .side-item .si { width: 16px; height: 16px; flex: none; color: currentColor; }
  .side-item.on { background: var(--accent-soft); color: var(--accent-ink); font-weight: 600; }
  .side-sep { height: 1px; background: var(--line-2); margin: 10px 4px; }
  .win-main { flex: 1; min-width: 0; padding: 22px; background: var(--bg-2); display: flex; flex-direction: column; gap: 18px; }
  .main-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .main-title { font-size: 16px; font-weight: 680; letter-spacing: -0.02em; }
  .main-title small { display: block; font-size: 11.5px; font-weight: 500; color: var(--muted); letter-spacing: 0; }
  .seg { display: flex; gap: 4px; background: #fff; border: 1px solid var(--line); border-radius: 9px; padding: 3px; }
  .seg span { font-size: 11px; font-weight: 560; color: var(--muted); padding: 4px 10px; border-radius: 6px; }
  .seg span.on { background: var(--ink); color: #fff; }
  .kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
  .kpi { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 14px; }
  .kpi .k-label { font-size: 11.5px; color: var(--muted); font-weight: 520; }
  .kpi .k-num { font-size: 22px; font-weight: 720; letter-spacing: -0.02em; margin-top: 4px; }
  .k-delta { display: inline-flex; align-items: center; gap: 3px; font-size: 11px; font-weight: 620; margin-top: 6px; color: var(--green); }
  .k-delta.down { color: #dc2626; }
  .panel { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 16px; }
  .panel-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
  .panel-head .ph-t { font-size: 12.5px; font-weight: 620; }
  .panel-head .ph-s { font-size: 11px; color: var(--muted); }
  .tbl { display: flex; flex-direction: column; gap: 2px; }
  .trow { display: grid; grid-template-columns: 1fr auto auto; align-items: center; gap: 12px; padding: 9px 6px; border-radius: 8px; }
  .trow + .trow { border-top: 1px solid var(--line-2); }
  .trow .cust { display: flex; align-items: center; gap: 9px; font-size: 12.5px; font-weight: 520; min-width: 0; }
  .av { width: 22px; height: 22px; border-radius: 50%; flex: none; display: flex; align-items: center; justify-content: center; font-size: 9.5px; font-weight: 680; color: var(--accent-ink); background: var(--accent-soft); }
  .pill { font-size: 10.5px; font-weight: 620; padding: 3px 9px; border-radius: 999px; }
  .pill.ok { color: var(--green); background: #dcfce7; }
  .pill.pend { color: #b45309; background: #fef3c7; }
  .trow .amt { font-size: 12.5px; font-weight: 620; font-variant-numeric: tabular-nums; }

  /* Logo strip */
  .strip { text-align: center; }
  .strip-label { font-size: 13px; color: var(--muted); font-weight: 520; }
  .logos { margin-top: 24px; display: flex; flex-wrap: wrap; gap: 20px 44px; justify-content: center; align-items: center; }
  .cust-logo { display: inline-flex; align-items: center; gap: 9px; color: #9ca3af; font-weight: 680; font-size: 17px; letter-spacing: -0.01em; }
  .cust-logo svg { width: 22px; height: 22px; }

  /* Section head */
  .sec-head { text-align: center; max-width: 660px; margin: 0 auto 52px; }
  .sec-head h2 { font-size: clamp(1.7rem, 3.8vw, 2.4rem); margin-top: 14px; }
  .sec-head p { color: var(--muted); font-size: 17px; margin-top: 14px; }

  /* Features */
  .features { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; }
  .feat { border: 1px solid var(--line); border-radius: var(--radius); padding: 24px; background: #fff; transition: border-color .15s ease, box-shadow .15s ease, transform .15s ease; }
  .feat:hover { border-color: #dcdce1; box-shadow: var(--shadow-sm); transform: translateY(-2px); }
  .feat-ic { width: 44px; height: 44px; border-radius: 12px; background: var(--accent-soft); color: var(--accent-ink); display: flex; align-items: center; justify-content: center; margin-bottom: 16px; }
  .feat-ic svg { width: 22px; height: 22px; }
  .feat h3 { font-size: 17px; margin-bottom: 7px; }
  .feat p { font-size: 14.5px; color: var(--muted); }

  /* Split / product highlight */
  .split { display: grid; grid-template-columns: 1fr 1fr; gap: 60px; align-items: center; }
  .split + .split { margin-top: 96px; }
  .split h2 { font-size: clamp(1.55rem, 3.2vw, 2.1rem); margin-top: 14px; }
  .split p { color: var(--muted); font-size: 16.5px; margin-top: 16px; }
  .checklist { list-style: none; padding: 0; margin: 22px 0 0; display: flex; flex-direction: column; gap: 12px; }
  .checklist li { display: flex; align-items: center; gap: 11px; font-size: 15px; font-weight: 500; }
  .check { width: 22px; height: 22px; border-radius: 50%; flex: none; background: var(--accent-soft); color: var(--accent-ink); display: flex; align-items: center; justify-content: center; }
  .check svg { width: 13px; height: 13px; }
  .split-mock { border: 1px solid var(--line); border-radius: var(--radius); background: #fff; box-shadow: var(--shadow-lg); overflow: hidden; }
  .split-mock .mock-cap { display: flex; align-items: center; gap: 8px; padding: 12px 16px; border-bottom: 1px solid var(--line-2); background: var(--bg-2); }
  .mock-pad { padding: 20px; }
  .swatches { display: flex; gap: 10px; }
  .swatch { flex: 1; height: 52px; border-radius: 10px; border: 1px solid rgba(0,0,0,.05); }
  .type-rows { margin-top: 18px; display: flex; flex-direction: column; gap: 12px; }
  .type-rows .tr { display: flex; align-items: baseline; justify-content: space-between; border-bottom: 1px dashed var(--line); padding-bottom: 10px; }
  .type-rows .tr b { letter-spacing: -0.02em; }
  .type-rows .tr span { font-size: 11.5px; color: var(--muted); font-variant-numeric: tabular-nums; }
  .legend { display: flex; gap: 18px; margin-top: 14px; }
  .legend .lg { display: inline-flex; align-items: center; gap: 7px; font-size: 12px; color: var(--muted); font-weight: 520; }
  .legend .sq { width: 10px; height: 10px; border-radius: 3px; }

  /* Testimonials */
  .quotes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; }
  .quote { border: 1px solid var(--line); border-radius: var(--radius); padding: 24px; background: #fff; display: flex; flex-direction: column; gap: 16px; }
  .stars { display: flex; gap: 2px; color: #f59e0b; }
  .stars svg { width: 16px; height: 16px; }
  .quote-body { font-size: 15px; color: var(--ink-2); line-height: 1.6; flex: 1; }
  .who { display: flex; align-items: center; gap: 12px; }
  .who .avatar { width: 42px; height: 42px; border-radius: 50%; flex: none; display: flex; align-items: center; justify-content: center; font-weight: 680; font-size: 14px; color: var(--accent-ink); background: var(--accent-soft); }
  .who .name { font-size: 14px; font-weight: 640; }
  .who .role { font-size: 12.5px; color: var(--muted); }

  /* Pricing */
  .tiers { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; align-items: start; }
  .tier { border: 1px solid var(--line); border-radius: 20px; padding: 28px; background: #fff; display: flex; flex-direction: column; gap: 18px; }
  .tier.pop { border: 1.5px solid var(--accent); box-shadow: 0 24px 60px -30px rgba(79,70,229,.45); position: relative; }
  .tier .badge { position: absolute; top: -12px; left: 50%; transform: translateX(-50%); background: var(--accent); color: #fff; font-size: 11.5px; font-weight: 640; padding: 5px 12px; border-radius: 999px; letter-spacing: 0.01em; }
  .tier .t-name { font-size: 15px; font-weight: 680; }
  .tier .t-desc { font-size: 13.5px; color: var(--muted); margin-top: 4px; }
  .tier .price { display: flex; align-items: baseline; gap: 4px; }
  .tier .price b { font-size: 42px; font-weight: 740; letter-spacing: -0.03em; }
  .tier .price span { font-size: 13.5px; color: var(--muted); font-weight: 520; }
  .tier ul { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 11px; }
  .tier li { display: flex; align-items: center; gap: 10px; font-size: 14px; color: var(--ink-2); }
  .tier li .check { width: 20px; height: 20px; }
  .tier li .check svg { width: 12px; height: 12px; }

  /* FAQ */
  .faq { max-width: 780px; margin: 0 auto; border-top: 1px solid var(--line); }
  .faq details { border-bottom: 1px solid var(--line); }
  .faq summary { list-style: none; cursor: pointer; padding: 22px 4px; font-size: 16.5px; font-weight: 580; display: flex; align-items: center; justify-content: space-between; gap: 18px; }
  .faq summary::-webkit-details-marker { display: none; }
  .faq summary .q-ic { flex: none; color: var(--muted); transition: transform .2s ease; }
  .faq details[open] summary .q-ic { transform: rotate(180deg); color: var(--ink); }
  .faq .ans { color: var(--muted); font-size: 15.5px; line-height: 1.6; padding: 0 4px 22px; max-width: 660px; }

  /* CTA band */
  .cta-band { position: relative; overflow: hidden; background: var(--ink); border-radius: 28px; padding: 64px 40px; text-align: center; color: #fff; }
  .cta-band::before { content: ""; position: absolute; inset: 0; z-index: 0; background: radial-gradient(50% 120% at 80% 0%, rgba(79,70,229,.5), rgba(79,70,229,0) 60%), radial-gradient(40% 100% at 12% 100%, rgba(16,163,74,.28), rgba(16,163,74,0) 60%); }
  .cta-band > * { position: relative; z-index: 1; }
  .cta-band h2 { font-size: clamp(1.8rem, 4vw, 2.6rem); }
  .cta-band p { color: #d1d5db; font-size: 17px; max-width: 520px; margin: 16px auto 0; }
  .cta-band .hero-cta { margin-top: 30px; }

  /* Footer */
  .foot { border-top: 1px solid var(--line); padding: 60px 0 40px; }
  .foot-grid { display: grid; grid-template-columns: 1.6fr 1fr 1fr 1fr 1fr; gap: 32px; }
  .foot-brand .brand { margin-bottom: 14px; }
  .foot-brand p { font-size: 13.5px; color: var(--muted); max-width: 260px; }
  .socials { display: flex; gap: 10px; margin-top: 18px; }
  .socials a { width: 34px; height: 34px; border: 1px solid var(--line); border-radius: 9px; display: flex; align-items: center; justify-content: center; color: var(--muted); }
  .socials a:hover { color: var(--ink); border-color: #d4d4d8; }
  .socials svg { width: 16px; height: 16px; }
  .foot-col h4 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; color: var(--ink); margin-bottom: 15px; }
  .foot-col a { display: block; color: var(--muted); text-decoration: none; font-size: 13.5px; margin-bottom: 11px; }
  .foot-col a:hover { color: var(--ink); }
  .foot-bottom { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; margin-top: 48px; padding-top: 24px; border-top: 1px solid var(--line); }
  .foot-bottom .copy { font-size: 13px; color: var(--muted); }
  .foot-bottom .legal { display: flex; gap: 20px; }
  .foot-bottom .legal a { font-size: 13px; color: var(--muted); text-decoration: none; }
  .foot-bottom .legal a:hover { color: var(--ink); }

  /* Responsive */
  @media (max-width: 900px) {
    .sec { padding: 72px 0; }
    .features { grid-template-columns: repeat(2, 1fr); }
    .quotes { grid-template-columns: 1fr; }
    .tiers { grid-template-columns: 1fr; max-width: 460px; margin: 0 auto; }
    .split, .split + .split { grid-template-columns: 1fr; gap: 32px; margin-top: 0; }
    .split + .split { margin-top: 72px; }
    .split-copy { order: 0; }
    .split-mock { order: 1; }
    .foot-grid { grid-template-columns: 1fr 1fr; gap: 32px 24px; }
    .foot-brand { grid-column: 1 / -1; }
    .nav-links { display: none; }
  }
  @media (max-width: 560px) {
    .wrap { padding: 0 18px; }
    .sec { padding: 60px 0; }
    .features { grid-template-columns: 1fr; }
    .win-side { display: none; }
    .win-main { padding: 16px; }
    .win-body { min-height: 0; }
    .kpis { gap: 8px; }
    .kpi { padding: 11px; }
    .kpi .k-num { font-size: 18px; }
    .nav-signin { display: none; }
    .cta-band { padding: 44px 22px; border-radius: 22px; }
    .foot-bottom { flex-direction: column; align-items: flex-start; gap: 14px; }
    .hero { padding: 56px 0 24px; }
    .hero-mock { margin-top: 40px; }
  }
</style>
</head>
<body>

  <!-- NAV -->
  <div class="nav">
    <div class="wrap nav-inner">
      <div class="brand">
        <svg class="mark" viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect width="32" height="32" rx="9" fill="#4f46e5"/>
          <path d="M9 20.5c-2 0-3.4-1.5-3.4-3.4 0-1.8 1.3-3.2 3-3.4.3-2.4 2.3-4.2 4.8-4.2 2 0 3.8 1.2 4.5 3 .4-.15.9-.24 1.4-.24 2.1 0 3.7 1.6 3.7 3.6s-1.6 3.6-3.7 3.6H9z" fill="#fff"/>
          <circle cx="21.5" cy="11.5" r="2.2" fill="#c7d2fe"/>
        </svg>
        Nimbus
      </div>
      <nav class="nav-links">
        <a href="#features">Product</a>
        <a href="#customers">Customers</a>
        <a href="#pricing">Pricing</a>
        <a href="#faq">Docs</a>
      </nav>
      <div class="nav-right">
        <a class="nav-signin" href="#">Sign in</a>
        <a class="btn btn-primary" href="#">Start free</a>
      </div>
    </div>
  </div>

  <!-- HERO -->
  <header class="hero">
    <div class="wrap">
      <span class="chip"><span class="pip"></span> New · Nimbus 2.0 is here</span>
      <h1>Analytics your whole team actually understands</h1>
      <p class="lede">Nimbus turns product data into clear dashboards, shared insights and decisions your team can act on — no SQL, no spreadsheets, no waiting on the data team.</p>
      <div class="hero-cta">
        <a class="btn btn-primary btn-lg" href="#">Start free</a>
        <a class="btn btn-ghost btn-lg" href="#">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.7"/><path d="M10 8.5l5 3.5-5 3.5V8.5z" fill="currentColor"/></svg>
          Watch demo
        </a>
      </div>
      <p class="hero-note">Free for individuals · No credit card required</p>

      <!-- App window mockup -->
      <div class="hero-mock">
        <div class="win">
          <div class="win-bar">
            <span class="dot" style="background:#ff5f57"></span>
            <span class="dot" style="background:#febc2e"></span>
            <span class="dot" style="background:#28c840"></span>
            <div class="win-url">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M8 11V8a4 4 0 018 0v3" stroke="currentColor" stroke-width="1.6"/></svg>
              <span>app.nimbus.io/dashboards/revenue</span>
            </div>
          </div>
          <div class="win-body">
            <aside class="win-side">
              <div class="side-item on">
                <svg class="si" viewBox="0 0 24 24" fill="none"><path d="M4 13h6V4H4v9zm10 7h6V11h-6v9zM4 20h6v-4H4v4zM14 8h6V4h-6v4z" fill="currentColor"/></svg>
                Overview
              </div>
              <div class="side-item">
                <svg class="si" viewBox="0 0 24 24" fill="none"><path d="M4 19V5M4 19h16M8 16l3-4 3 2 4-6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>
                Revenue
              </div>
              <div class="side-item">
                <svg class="si" viewBox="0 0 24 24" fill="none"><circle cx="9" cy="8" r="3" stroke="currentColor" stroke-width="1.7"/><path d="M3.5 19a5.5 5.5 0 0111 0M17 6a3 3 0 010 6M20.5 19a5.5 5.5 0 00-4-5.3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
                Customers
              </div>
              <div class="side-item">
                <svg class="si" viewBox="0 0 24 24" fill="none"><path d="M12 3v18M5 21V9M19 21V13" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
                Funnels
              </div>
              <div class="side-sep"></div>
              <div class="side-item">
                <svg class="si" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.7"/><path d="M19 12a7 7 0 00-.1-1l2-1.5-2-3.4-2.3 1a7 7 0 00-1.7-1l-.3-2.6h-4l-.3 2.6a7 7 0 00-1.7 1l-2.3-1-2 3.4 2 1.5a7 7 0 000 2l-2 1.5 2 3.4 2.3-1a7 7 0 001.7 1l.3 2.6h4l.3-2.6a7 7 0 001.7-1l2.3 1 2-3.4-2-1.5c.06-.3.1-.66.1-1z" stroke="currentColor" stroke-width="1.4"/></svg>
                Settings
              </div>
            </aside>
            <div class="win-main">
              <div class="main-head">
                <div class="main-title">Revenue overview <small>Last 30 days · updated 2m ago</small></div>
                <div class="seg"><span class="on">30d</span><span>QTD</span><span>YTD</span></div>
              </div>
              <div class="kpis">
                <div class="kpi">
                  <div class="k-label">MRR</div>
                  <div class="k-num">$48.2k</div>
                  <div class="k-delta"><svg viewBox="0 0 24 24" width="11" height="11" fill="none"><path d="M5 15l7-7 7 7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>12.4%</div>
                </div>
                <div class="kpi">
                  <div class="k-label">Active teams</div>
                  <div class="k-num">1,284</div>
                  <div class="k-delta"><svg viewBox="0 0 24 24" width="11" height="11" fill="none"><path d="M5 15l7-7 7 7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>4.1%</div>
                </div>
                <div class="kpi">
                  <div class="k-label">Churn</div>
                  <div class="k-num">1.9%</div>
                  <div class="k-delta down"><svg viewBox="0 0 24 24" width="11" height="11" fill="none"><path d="M5 9l7 7 7-7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>0.3%</div>
                </div>
              </div>
              <div class="panel">
                <div class="panel-head"><span class="ph-t">Monthly recurring revenue</span><span class="ph-s">$ thousands</span></div>
                <svg viewBox="0 0 360 132" width="100%" height="132" aria-hidden="true" preserveAspectRatio="none">
                  <line x1="0" y1="30" x2="360" y2="30" stroke="#f1f2f4" stroke-width="1"/>
                  <line x1="0" y1="70" x2="360" y2="70" stroke="#f1f2f4" stroke-width="1"/>
                  <line x1="0" y1="110" x2="360" y2="110" stroke="#f1f2f4" stroke-width="1"/>
                  <g>
                    <rect x="12" y="72" width="30" height="38" rx="5" fill="#c7d2fe"/>
                    <rect x="61" y="60" width="30" height="50" rx="5" fill="#c7d2fe"/>
                    <rect x="110" y="64" width="30" height="46" rx="5" fill="#c7d2fe"/>
                    <rect x="159" y="46" width="30" height="64" rx="5" fill="#a5b4fc"/>
                    <rect x="208" y="38" width="30" height="72" rx="5" fill="#818cf8"/>
                    <rect x="257" y="26" width="30" height="84" rx="5" fill="#6366f1"/>
                    <rect x="306" y="16" width="30" height="94" rx="5" fill="#4f46e5"/>
                  </g>
                </svg>
              </div>
              <div class="panel">
                <div class="panel-head"><span class="ph-t">Recent upgrades</span><span class="ph-s">This week</span></div>
                <div class="tbl">
                  <div class="trow">
                    <span class="cust"><span class="av">NW</span> Northwind Labs</span>
                    <span class="pill ok">Paid</span>
                    <span class="amt">$2,400</span>
                  </div>
                  <div class="trow">
                    <span class="cust"><span class="av">LM</span> Lumina Studio</span>
                    <span class="pill ok">Paid</span>
                    <span class="amt">$960</span>
                  </div>
                  <div class="trow">
                    <span class="cust"><span class="av">VX</span> Vertex Group</span>
                    <span class="pill pend">Trial</span>
                    <span class="amt">$0</span>
                  </div>
                  <div class="trow">
                    <span class="cust"><span class="av">QT</span> Quanta Inc</span>
                    <span class="pill ok">Paid</span>
                    <span class="amt">$1,150</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </header>

  <!-- LOGO STRIP -->
  <section class="sec-tight">
    <div class="wrap strip">
      <div class="strip-label">Trusted by data-driven teams at</div>
      <div class="logos">
        <span class="cust-logo"><svg viewBox="0 0 24 24" fill="none"><path d="M4 20V6l8 5 8-5v14" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>Northwind</span>
        <span class="cust-logo"><svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="1.8"/><path d="M12 4v16" stroke="currentColor" stroke-width="1.8"/></svg>Lumina</span>
        <span class="cust-logo"><svg viewBox="0 0 24 24" fill="none"><path d="M12 3l9 16H3l9-16z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>Vertex</span>
        <span class="cust-logo"><svg viewBox="0 0 24 24" fill="none"><rect x="4" y="4" width="16" height="16" rx="4" stroke="currentColor" stroke-width="1.8"/><path d="M9 15V9l6 6V9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>Quanta</span>
        <span class="cust-logo"><svg viewBox="0 0 24 24" fill="none"><path d="M4 16l4-8 4 8 4-11 4 11" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>Meridian</span>
      </div>
    </div>
  </section>

  <!-- FEATURES -->
  <section class="sec" id="features">
    <div class="wrap">
      <div class="sec-head">
        <span class="chip">Why Nimbus</span>
        <h2>Everything you need to make data useful</h2>
        <p>Powerful under the hood, effortless on the surface. Set it up once and let the whole team self-serve.</p>
      </div>
      <div class="features">
        <div class="feat">
          <div class="feat-ic"><svg viewBox="0 0 24 24" fill="none"><path d="M4 19V5M4 19h16M8 16l3-4 3 2 4-6" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
          <h3>Live dashboards</h3>
          <p>Build boards with drag-and-drop blocks. They refresh the moment new data lands — no exports, no stale numbers.</p>
        </div>
        <div class="feat">
          <div class="feat-ic"><svg viewBox="0 0 24 24" fill="none"><path d="M5 16l2.5-6L10 16M6 14h3M14 8v8M14 8c3 0 4 1.4 4 4s-1 4-4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
          <h3>No-code metrics</h3>
          <p>Define a metric once in plain language. Nimbus keeps every chart, report and alert perfectly in sync.</p>
        </div>
        <div class="feat">
          <div class="feat-ic"><svg viewBox="0 0 24 24" fill="none"><circle cx="9" cy="8" r="3" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 19a5.5 5.5 0 0111 0M17 6a3 3 0 010 6M20.5 19a5.5 5.5 0 00-4-5.3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></div>
          <h3>Real-time collaboration</h3>
          <p>Comment, share and decide together. Everyone sees the same numbers, at the same time, in one place.</p>
        </div>
        <div class="feat">
          <div class="feat-ic"><svg viewBox="0 0 24 24" fill="none"><path d="M18 8a6 6 0 10-12 0c0 5-2 6-2 6h16s-2-1-2-6zM10 20a2 2 0 004 0" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
          <h3>Alerts that matter</h3>
          <p>Get a nudge in Slack the moment a KPI moves — long before it turns into a Monday-morning fire drill.</p>
        </div>
        <div class="feat">
          <div class="feat-ic"><svg viewBox="0 0 24 24" fill="none"><path d="M12 3l7 3v5c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6l7-3z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 12l2 2 4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
          <h3>Governed &amp; secure</h3>
          <p>SSO, granular roles and SOC 2 Type II. Ship self-serve analytics without ever losing control of your data.</p>
        </div>
        <div class="feat">
          <div class="feat-ic"><svg viewBox="0 0 24 24" fill="none"><rect x="3" y="3" width="7" height="7" rx="2" stroke="currentColor" stroke-width="1.8"/><rect x="14" y="3" width="7" height="7" rx="2" stroke="currentColor" stroke-width="1.8"/><rect x="3" y="14" width="7" height="7" rx="2" stroke="currentColor" stroke-width="1.8"/><path d="M17.5 14v7M14 17.5h7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></div>
          <h3>Connects to everything</h3>
          <p>150+ native integrations. Your warehouse, product analytics and billing, together in a single source of truth.</p>
        </div>
      </div>
    </div>
  </section>

  <!-- PRODUCT HIGHLIGHTS -->
  <section class="sec" style="background:var(--bg-2); border-top:1px solid var(--line); border-bottom:1px solid var(--line);">
    <div class="wrap">
      <div class="split">
        <div class="split-copy">
          <span class="chip">Build</span>
          <h2>From raw data to a dashboard in one afternoon</h2>
          <p>Pick a template or start from a blank canvas. Snap together charts, tables and text, then bind them to a metric — Nimbus handles the queries so you never touch a line of SQL.</p>
          <ul class="checklist">
            <li><span class="check"><svg viewBox="0 0 24 24" fill="none"><path d="M5 12l4 4L19 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span> 50+ prebuilt chart types</li>
            <li><span class="check"><svg viewBox="0 0 24 24" fill="none"><path d="M5 12l4 4L19 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span> A reusable, governed metric library</li>
            <li><span class="check"><svg viewBox="0 0 24 24" fill="none"><path d="M5 12l4 4L19 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span> Version history on every board</li>
          </ul>
        </div>
        <div class="split-mock">
          <div class="mock-cap">
            <span class="dot" style="background:#ff5f57"></span><span class="dot" style="background:#febc2e"></span><span class="dot" style="background:#28c840"></span>
            <span style="font-size:12px;color:var(--muted);margin-left:8px;">Theme · Brand tokens</span>
          </div>
          <div class="mock-pad">
            <div class="swatches">
              <div class="swatch" style="background:#4f46e5"></div>
              <div class="swatch" style="background:#818cf8"></div>
              <div class="swatch" style="background:#16a34a"></div>
              <div class="swatch" style="background:#f59e0b"></div>
              <div class="swatch" style="background:#18181b"></div>
            </div>
            <div class="type-rows">
              <div class="tr"><b style="font-size:24px;">Display</b><span>32 / 700</span></div>
              <div class="tr"><b style="font-size:18px;">Heading</b><span>20 / 640</span></div>
              <div class="tr"><b style="font-size:15px;">Body copy</b><span>16 / 460</span></div>
            </div>
            <div style="margin-top:18px;display:flex;gap:10px;">
              <span class="btn btn-primary" style="pointer-events:none;">Primary</span>
              <span class="btn btn-ghost" style="pointer-events:none;">Secondary</span>
            </div>
          </div>
        </div>
      </div>

      <div class="split">
        <div class="split-mock">
          <div class="mock-cap">
            <span class="dot" style="background:#ff5f57"></span><span class="dot" style="background:#febc2e"></span><span class="dot" style="background:#28c840"></span>
            <span style="font-size:12px;color:var(--muted);margin-left:8px;">Weekly digest</span>
          </div>
          <div class="mock-pad">
            <div style="display:flex;justify-content:space-between;align-items:baseline;">
              <div style="font-size:13px;font-weight:640;">Signups vs. activations</div>
              <div style="font-size:11.5px;color:var(--muted);">Last 8 weeks</div>
            </div>
            <svg viewBox="0 0 340 170" width="100%" height="170" style="margin-top:12px;" aria-hidden="true">
              <line x1="0" y1="40" x2="340" y2="40" stroke="#eef0f2" stroke-width="1"/>
              <line x1="0" y1="85" x2="340" y2="85" stroke="#eef0f2" stroke-width="1"/>
              <line x1="0" y1="130" x2="340" y2="130" stroke="#eef0f2" stroke-width="1"/>
              <path d="M8 118 L54 104 L100 108 L146 78 L192 82 L238 54 L284 44 L330 30 L330 150 L8 150 Z" fill="#4f46e5" fill-opacity="0.10"/>
              <path d="M8 118 L54 104 L100 108 L146 78 L192 82 L238 54 L284 44 L330 30" fill="none" stroke="#4f46e5" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M8 132 L54 128 L100 120 L146 118 L192 100 L238 104 L284 86 L330 80" fill="none" stroke="#16a34a" stroke-width="2.4" stroke-dasharray="1 6" stroke-linecap="round" stroke-linejoin="round"/>
              <circle cx="330" cy="30" r="3.5" fill="#4f46e5"/>
              <circle cx="330" cy="80" r="3.5" fill="#16a34a"/>
            </svg>
            <div class="legend">
              <span class="lg"><span class="sq" style="background:#4f46e5"></span> Signups</span>
              <span class="lg"><span class="sq" style="background:#16a34a"></span> Activations</span>
            </div>
          </div>
        </div>
        <div class="split-copy">
          <span class="chip">Share</span>
          <h2>Insights that reach the whole team</h2>
          <p>Send a link, schedule a digest, or drop a live chart into Slack. Stakeholders get answers where they already work — and viewer seats never cost you a cent.</p>
          <ul class="checklist">
            <li><span class="check"><svg viewBox="0 0 24 24" fill="none"><path d="M5 12l4 4L19 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span> One-click share links &amp; embeds</li>
            <li><span class="check"><svg viewBox="0 0 24 24" fill="none"><path d="M5 12l4 4L19 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span> Scheduled email &amp; Slack digests</li>
            <li><span class="check"><svg viewBox="0 0 24 24" fill="none"><path d="M5 12l4 4L19 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span> Unlimited free read-only viewers</li>
          </ul>
        </div>
      </div>
    </div>
  </section>

  <!-- TESTIMONIALS -->
  <section class="sec" id="customers">
    <div class="wrap">
      <div class="sec-head">
        <span class="chip">Loved by teams</span>
        <h2>The workspace people actually open</h2>
        <p>From seed-stage startups to public companies, teams switch to Nimbus and stop arguing about the numbers.</p>
      </div>
      <div class="quotes">
        <div class="quote">
          <div class="stars">
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3 6.5 7 .8-5.2 4.7L18 21l-6-3.4L6 21l1.2-6.9L2 9.3l7-.8L12 2z"/></svg>
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3 6.5 7 .8-5.2 4.7L18 21l-6-3.4L6 21l1.2-6.9L2 9.3l7-.8L12 2z"/></svg>
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3 6.5 7 .8-5.2 4.7L18 21l-6-3.4L6 21l1.2-6.9L2 9.3l7-.8L12 2z"/></svg>
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3 6.5 7 .8-5.2 4.7L18 21l-6-3.4L6 21l1.2-6.9L2 9.3l7-.8L12 2z"/></svg>
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3 6.5 7 .8-5.2 4.7L18 21l-6-3.4L6 21l1.2-6.9L2 9.3l7-.8L12 2z"/></svg>
          </div>
          <p class="quote-body">"We replaced three tools and a weekly export ritual with Nimbus. For the first time, the whole team trusts the same numbers."</p>
          <div class="who">
            <span class="avatar">MC</span>
            <span><span class="name">Maya Chen</span><br><span class="role">Head of Product, Northwind</span></span>
          </div>
        </div>
        <div class="quote">
          <div class="stars">
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3 6.5 7 .8-5.2 4.7L18 21l-6-3.4L6 21l1.2-6.9L2 9.3l7-.8L12 2z"/></svg>
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3 6.5 7 .8-5.2 4.7L18 21l-6-3.4L6 21l1.2-6.9L2 9.3l7-.8L12 2z"/></svg>
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3 6.5 7 .8-5.2 4.7L18 21l-6-3.4L6 21l1.2-6.9L2 9.3l7-.8L12 2z"/></svg>
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3 6.5 7 .8-5.2 4.7L18 21l-6-3.4L6 21l1.2-6.9L2 9.3l7-.8L12 2z"/></svg>
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3 6.5 7 .8-5.2 4.7L18 21l-6-3.4L6 21l1.2-6.9L2 9.3l7-.8L12 2z"/></svg>
          </div>
          <p class="quote-body">"I shipped our exec dashboard in an afternoon. The version it replaced took a data engineer two full weeks to build."</p>
          <div class="who">
            <span class="avatar">DA</span>
            <span><span class="name">Diego Alvarez</span><br><span class="role">Growth Lead, Lumina</span></span>
          </div>
        </div>
        <div class="quote">
          <div class="stars">
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3 6.5 7 .8-5.2 4.7L18 21l-6-3.4L6 21l1.2-6.9L2 9.3l7-.8L12 2z"/></svg>
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3 6.5 7 .8-5.2 4.7L18 21l-6-3.4L6 21l1.2-6.9L2 9.3l7-.8L12 2z"/></svg>
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3 6.5 7 .8-5.2 4.7L18 21l-6-3.4L6 21l1.2-6.9L2 9.3l7-.8L12 2z"/></svg>
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3 6.5 7 .8-5.2 4.7L18 21l-6-3.4L6 21l1.2-6.9L2 9.3l7-.8L12 2z"/></svg>
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3 6.5 7 .8-5.2 4.7L18 21l-6-3.4L6 21l1.2-6.9L2 9.3l7-.8L12 2z"/></svg>
          </div>
          <p class="quote-body">"Nimbus is the first analytics tool our non-technical folks open on their own. Adoption went from a handful of people to the entire company."</p>
          <div class="who">
            <span class="avatar">PN</span>
            <span><span class="name">Priya Nair</span><br><span class="role">COO, Vertex Labs</span></span>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- PRICING -->
  <section class="sec" id="pricing" style="background:var(--bg-2); border-top:1px solid var(--line);">
    <div class="wrap">
      <div class="sec-head">
        <span class="chip">Pricing</span>
        <h2>Simple plans that scale with you</h2>
        <p>Start free forever. Upgrade when your team is ready — viewer seats are always included at no cost.</p>
      </div>
      <div class="tiers">
        <div class="tier">
          <div>
            <div class="t-name">Starter</div>
            <div class="t-desc">For individuals getting started.</div>
          </div>
          <div class="price"><b>$0</b><span>/ forever</span></div>
          <a class="btn btn-ghost btn-block" href="#">Start free</a>
          <ul>
            <li><span class="check"><svg viewBox="0 0 24 24" fill="none"><path d="M5 12l4 4L19 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span> Up to 3 dashboards</li>
            <li><span class="check"><svg viewBox="0 0 24 24" fill="none"><path d="M5 12l4 4L19 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span> 7-day data history</li>
            <li><span class="check"><svg viewBox="0 0 24 24" fill="none"><path d="M5 12l4 4L19 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span> 5 native integrations</li>
            <li><span class="check"><svg viewBox="0 0 24 24" fill="none"><path d="M5 12l4 4L19 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span> Community support</li>
          </ul>
        </div>
        <div class="tier pop">
          <span class="badge">Most popular</span>
          <div>
            <div class="t-name">Pro</div>
            <div class="t-desc">For growing teams that ship fast.</div>
          </div>
          <div class="price"><b>$24</b><span>/ seat / mo</span></div>
          <a class="btn btn-primary btn-block" href="#">Start 14-day trial</a>
          <ul>
            <li><span class="check"><svg viewBox="0 0 24 24" fill="none"><path d="M5 12l4 4L19 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span> Unlimited dashboards</li>
            <li><span class="check"><svg viewBox="0 0 24 24" fill="none"><path d="M5 12l4 4L19 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span> 1-year data history</li>
            <li><span class="check"><svg viewBox="0 0 24 24" fill="none"><path d="M5 12l4 4L19 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span> Slack &amp; email alerts</li>
            <li><span class="check"><svg viewBox="0 0 24 24" fill="none"><path d="M5 12l4 4L19 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span> Unlimited free viewers</li>
            <li><span class="check"><svg viewBox="0 0 24 24" fill="none"><path d="M5 12l4 4L19 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span> Priority support</li>
          </ul>
        </div>
        <div class="tier">
          <div>
            <div class="t-name">Enterprise</div>
            <div class="t-desc">For orgs with advanced needs.</div>
          </div>
          <div class="price"><b>Custom</b></div>
          <a class="btn btn-ghost btn-block" href="#">Contact sales</a>
          <ul>
            <li><span class="check"><svg viewBox="0 0 24 24" fill="none"><path d="M5 12l4 4L19 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span> SSO &amp; SAML</li>
            <li><span class="check"><svg viewBox="0 0 24 24" fill="none"><path d="M5 12l4 4L19 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span> Granular roles &amp; audit logs</li>
            <li><span class="check"><svg viewBox="0 0 24 24" fill="none"><path d="M5 12l4 4L19 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span> SOC 2 &amp; custom DPA</li>
            <li><span class="check"><svg viewBox="0 0 24 24" fill="none"><path d="M5 12l4 4L19 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span> Dedicated success manager</li>
            <li><span class="check"><svg viewBox="0 0 24 24" fill="none"><path d="M5 12l4 4L19 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span> 99.9% uptime SLA</li>
          </ul>
        </div>
      </div>
    </div>
  </section>

  <!-- FAQ -->
  <section class="sec" id="faq">
    <div class="wrap">
      <div class="sec-head">
        <span class="chip">FAQ</span>
        <h2>Questions, answered</h2>
      </div>
      <div class="faq">
        <details open>
          <summary>Do I need to know SQL to use Nimbus?
            <svg class="q-ic" viewBox="0 0 24 24" width="20" height="20" fill="none"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </summary>
          <p class="ans">Not at all. You build metrics and charts by picking fields and describing what you want in plain language. If you do know SQL, there's a full editor waiting for you — but most of our users never open it.</p>
        </details>
        <details>
          <summary>How does the free plan work?
            <svg class="q-ic" viewBox="0 0 24 24" width="20" height="20" fill="none"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </summary>
          <p class="ans">The Starter plan is free forever for individuals — no credit card, no trial clock. You get up to three dashboards and a week of history. Upgrade to Pro any time your team outgrows it.</p>
        </details>
        <details>
          <summary>Can I invite my whole team?
            <svg class="q-ic" viewBox="0 0 24 24" width="20" height="20" fill="none"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </summary>
          <p class="ans">Yes. Editor seats are billed per person on Pro, but read-only viewer seats are always free and unlimited — so the whole company can see the numbers without inflating your bill.</p>
        </details>
        <details>
          <summary>Which data sources can I connect?
            <svg class="q-ic" viewBox="0 0 24 24" width="20" height="20" fill="none"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </summary>
          <p class="ans">Over 150 native integrations, including major warehouses (BigQuery, Snowflake, Postgres), product analytics, CRMs and billing systems. Most connect in under two minutes with a guided setup.</p>
        </details>
        <details>
          <summary>Is my data secure?
            <svg class="q-ic" viewBox="0 0 24 24" width="20" height="20" fill="none"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </summary>
          <p class="ans">We're SOC 2 Type II certified, encrypt data in transit and at rest, and support SSO/SAML and granular roles on Enterprise. We never sell your data, and you can export or delete it at any time.</p>
        </details>
      </div>
    </div>
  </section>

  <!-- CTA BAND -->
  <section class="sec-tight">
    <div class="wrap">
      <div class="cta-band">
        <h2>Start understanding your data today</h2>
        <p>Join 4,000+ teams making faster, clearer decisions with Nimbus. Free to start — no credit card required.</p>
        <div class="hero-cta">
          <a class="btn btn-light btn-lg" href="#">Start free</a>
          <a class="btn btn-outline-light btn-lg" href="#">Book a demo</a>
        </div>
      </div>
    </div>
  </section>

  <!-- FOOTER -->
  <footer class="foot">
    <div class="wrap">
      <div class="foot-grid">
        <div class="foot-brand">
          <div class="brand">
            <svg class="mark" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <rect width="32" height="32" rx="9" fill="#4f46e5"/>
              <path d="M9 20.5c-2 0-3.4-1.5-3.4-3.4 0-1.8 1.3-3.2 3-3.4.3-2.4 2.3-4.2 4.8-4.2 2 0 3.8 1.2 4.5 3 .4-.15.9-.24 1.4-.24 2.1 0 3.7 1.6 3.7 3.6s-1.6 3.6-3.7 3.6H9z" fill="#fff"/>
              <circle cx="21.5" cy="11.5" r="2.2" fill="#c7d2fe"/>
            </svg>
            Nimbus
          </div>
          <p>The analytics workspace for modern product teams.</p>
          <div class="socials">
            <a href="#" aria-label="X"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M18.9 2H22l-7 8 8.2 12h-6.4l-5-6.6L6 22H2.9l7.4-8.5L2.5 2h6.6l4.5 6.1L18.9 2zm-1.1 18h1.7L8.3 4H6.5l11.3 16z"/></svg></a>
            <a href="#" aria-label="GitHub"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.5 2 2 6.6 2 12.2c0 4.5 2.9 8.3 6.8 9.6.5.1.7-.2.7-.5v-1.7c-2.8.6-3.4-1.4-3.4-1.4-.5-1.2-1.1-1.5-1.1-1.5-.9-.6.1-.6.1-.6 1 0 1.5 1 1.5 1 .9 1.6 2.4 1.1 3 .9.1-.7.4-1.1.6-1.4-2.2-.3-4.6-1.1-4.6-5 0-1.1.4-2 1-2.7-.1-.3-.4-1.3.1-2.7 0 0 .8-.3 2.7 1a9.3 9.3 0 015 0c1.9-1.3 2.7-1 2.7-1 .5 1.4.2 2.4.1 2.7.6.7 1 1.6 1 2.7 0 3.9-2.3 4.7-4.6 5 .4.3.7 1 .7 2v2.9c0 .3.2.6.7.5A10 10 0 0022 12.2C22 6.6 17.5 2 12 2z"/></svg></a>
            <a href="#" aria-label="LinkedIn"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.5 8.5v11H3v-11h3.5zM4.7 3a2 2 0 110 4 2 2 0 010-4zM21 19.5h-3.5v-5.8c0-1.5-.6-2.4-1.8-2.4-1 0-1.5.7-1.8 1.3-.1.3-.1.6-.1 1v5.9H10.3s.05-9.9 0-11h3.5v1.6c.5-.8 1.3-1.9 3.2-1.9 2.3 0 4 1.5 4 4.8v6.5z"/></svg></a>
          </div>
        </div>
        <div class="foot-col">
          <h4>Product</h4>
          <a href="#">Features</a>
          <a href="#">Integrations</a>
          <a href="#">Pricing</a>
          <a href="#">Changelog</a>
        </div>
        <div class="foot-col">
          <h4>Company</h4>
          <a href="#">About</a>
          <a href="#">Careers</a>
          <a href="#">Blog</a>
          <a href="#">Contact</a>
        </div>
        <div class="foot-col">
          <h4>Resources</h4>
          <a href="#">Docs</a>
          <a href="#">Guides</a>
          <a href="#">API reference</a>
          <a href="#">Status</a>
        </div>
        <div class="foot-col">
          <h4>Legal</h4>
          <a href="#">Privacy</a>
          <a href="#">Terms</a>
          <a href="#">Security</a>
          <a href="#">DPA</a>
        </div>
      </div>
      <div class="foot-bottom">
        <div class="copy">© 2026 Nimbus, Inc. · Sample page for Markloop onboarding.</div>
        <div class="legal">
          <a href="#">Privacy</a>
          <a href="#">Terms</a>
          <a href="#">Cookies</a>
        </div>
      </div>
    </div>
  </footer>

</body>
</html>`
